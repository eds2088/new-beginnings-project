import { PASS_BY_ID, type PassId } from "@/config/plans";
import {
  getPayment,
  getAuthorizedPayment,
  getPreapproval,
  cancelPreapproval,
  mapPreapprovalStatus,
  verifyWebhookSignature,
  type MpDeps,
} from "./mercadopago";

/**
 * Processamento do webhook do Mercado Pago, independente do banco (injetado) para teste.
 * Fluxo: assinatura → idempotência → consulta autoritativa → atualização da assinatura.
 */
export interface BillingStore {
  /** Registra o evento; retorna false se já foi recebido (idempotência). */
  recordEvent(e: {
    eventKey: string;
    topic: string;
    resourceId: string;
    payload: unknown;
  }): Promise<boolean>;
  markEventProcessed(eventKey: string, error?: string): Promise<void>;
  findCheckout(externalReference: string): Promise<{
    id: string;
    userId: string;
    plan: string;
    period: string;
    amountCents: number;
    preapprovalId: string | null;
  } | null>;
  completeCheckout(id: string, preapprovalId: string): Promise<void>;
  upsertSubscription(s: {
    userId: string;
    plan: string;
    period: string;
    status: string;
    providerSubscriptionId: string;
    currentPeriodEnd: string | null;
  }): Promise<void>;
  setSubscriptionStatus(
    providerSubscriptionId: string,
    status: string,
    currentPeriodEnd?: string | null,
  ): Promise<void>;
  /** Outras assinaturas ativas do usuário (para cancelar após troca de plano). */
  otherActiveSubscriptions(userId: string, exceptProviderId: string): Promise<string[]>;
}

export interface WebhookInput {
  url: URL;
  headers: Headers;
  body: unknown;
}

export type WebhookOutcome = { status: number; body: Record<string, unknown> };

export async function handleMercadoPagoWebhook(
  input: WebhookInput,
  deps: { mp: MpDeps; secret: string; store: BillingStore; nowMs?: number },
): Promise<WebhookOutcome> {
  const body = (input.body ?? {}) as {
    type?: string;
    topic?: string;
    action?: string;
    data?: { id?: string | number };
    id?: string | number;
  };
  const topic =
    body.type ??
    body.topic ??
    input.url.searchParams.get("type") ??
    input.url.searchParams.get("topic") ??
    "";
  const dataId = String(input.url.searchParams.get("data.id") ?? body.data?.id ?? "");
  if (!dataId) return { status: 400, body: { error: "sem data.id" } };

  const valid = await verifyWebhookSignature({
    secret: deps.secret,
    signatureHeader: input.headers.get("x-signature"),
    requestId: input.headers.get("x-request-id"),
    dataId,
    nowMs: deps.nowMs,
  });
  if (!valid) return { status: 401, body: { error: "assinatura inválida" } };

  const eventKey = `${topic}:${dataId}:${body.action ?? ""}:${input.headers.get("x-request-id") ?? ""}`;
  const fresh = await deps.store.recordEvent({
    eventKey,
    topic,
    resourceId: dataId,
    payload: body,
  });
  if (!fresh) return { status: 200, body: { status: "duplicado" } };

  try {
    if (topic === "subscription_preapproval" || topic === "preapproval") {
      const pre = await getPreapproval(deps.mp, dataId);
      const ref = pre.external_reference ?? "";
      const checkout = ref ? await deps.store.findCheckout(ref) : null;
      if (!checkout) {
        await deps.store.markEventProcessed(eventKey, "referência desconhecida");
        return { status: 200, body: { status: "ignorado", motivo: "referência desconhecida" } };
      }
      if (checkout.preapprovalId && checkout.preapprovalId !== pre.id) {
        await deps.store.markEventProcessed(eventKey, "preapproval não corresponde ao checkout");
        return { status: 200, body: { status: "ignorado", motivo: "preapproval divergente" } };
      }
      // confere valor cobrado com o preço registrado no checkout (evita assinatura adulterada)
      const amount = pre.auto_recurring?.transaction_amount;
      if (typeof amount === "number" && Math.round(amount * 100) !== checkout.amountCents) {
        await deps.store.markEventProcessed(eventKey, "valor divergente");
        return { status: 200, body: { status: "ignorado", motivo: "valor divergente" } };
      }
      const status = mapPreapprovalStatus(pre.status);
      await deps.store.upsertSubscription({
        userId: checkout.userId,
        plan: checkout.plan,
        period: checkout.period,
        status,
        providerSubscriptionId: pre.id,
        currentPeriodEnd: pre.next_payment_date ?? null,
      });
      if (status === "active") {
        await deps.store.completeCheckout(checkout.id, pre.id);
        // troca de plano: cancela assinaturas antigas para não cobrar em dobro
        for (const old of await deps.store.otherActiveSubscriptions(checkout.userId, pre.id)) {
          try {
            await cancelPreapproval(deps.mp, old);
            await deps.store.setSubscriptionStatus(old, "canceled");
          } catch {
            // será tentado de novo no próximo evento; registrado abaixo
          }
        }
      }
      await deps.store.markEventProcessed(eventKey);
      return { status: 200, body: { status: "ok", assinatura: status } };
    }

    if (topic === "subscription_authorized_payment") {
      const pay = await getAuthorizedPayment(deps.mp, dataId);
      const paymentStatus = pay.payment?.status ?? pay.status;
      if (paymentStatus === "approved" || pay.status === "processed") {
        const pre = await getPreapproval(deps.mp, pay.preapproval_id);
        await deps.store.setSubscriptionStatus(
          pay.preapproval_id,
          "active",
          pre.next_payment_date ?? null,
        );
      } else if (paymentStatus === "rejected" || pay.status === "recycling") {
        await deps.store.setSubscriptionStatus(pay.preapproval_id, "past_due");
      }
      await deps.store.markEventProcessed(eventKey);
      return { status: 200, body: { status: "ok" } };
    }

    if (topic === "payment") {
      const pay = await getPayment(deps.mp, dataId);
      const ref = pay.external_reference ?? "";
      const checkout = ref ? await deps.store.findCheckout(ref) : null;
      const pass =
        checkout && checkout.period.startsWith("passe-")
          ? PASS_BY_ID[checkout.period as PassId]
          : undefined;
      if (!checkout || !pass) {
        // pagamentos de assinatura recorrente também geram "payment"; são tratados pelos tópicos de assinatura
        await deps.store.markEventProcessed(eventKey, "pagamento sem passe associado");
        return { status: 200, body: { status: "ignorado" } };
      }
      if (
        typeof pay.transaction_amount === "number" &&
        Math.round(pay.transaction_amount * 100) !== checkout.amountCents
      ) {
        await deps.store.markEventProcessed(eventKey, "valor divergente");
        return { status: 200, body: { status: "ignorado", motivo: "valor divergente" } };
      }
      const providerId = `pay_${pay.id}`;
      if (pay.status === "approved") {
        const start = pay.date_approved
          ? new Date(pay.date_approved).getTime()
          : (deps.nowMs ?? Date.now());
        const end = new Date(start + pass.days * 86_400_000).toISOString();
        await deps.store.upsertSubscription({
          userId: checkout.userId,
          plan: pass.plan,
          period: pass.id,
          status: "active",
          providerSubscriptionId: providerId,
          currentPeriodEnd: end,
        });
        await deps.store.completeCheckout(checkout.id, providerId);
      } else if (["refunded", "charged_back", "cancelled"].includes(pay.status)) {
        await deps.store.setSubscriptionStatus(
          providerId,
          "canceled",
          new Date(deps.nowMs ?? Date.now()).toISOString(),
        );
      }
      await deps.store.markEventProcessed(eventKey);
      return { status: 200, body: { status: "ok", pagamento: pay.status } };
    }

    await deps.store.markEventProcessed(eventKey, "tópico ignorado");
    return { status: 200, body: { status: "ignorado", topic } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await deps.store.markEventProcessed(eventKey, msg.slice(0, 500));
    // 500 faz o Mercado Pago reenviar mais tarde; o evento ficou registrado com o erro
    return { status: 500, body: { error: "falha ao processar" } };
  }
}
