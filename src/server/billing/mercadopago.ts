/**
 * Integração Mercado Pago (assinaturas / preapproval) — reescrita do código original.
 * Correções: verificação de assinatura do webhook (x-signature), idempotência,
 * referência externa gerada e validada no servidor, consulta autoritativa ao MP,
 * cancelamento real da assinatura no MP (o original só alterava o perfil).
 */
import type { Period, PlanId } from "@/config/plans";

const API = "https://api.mercadopago.com";

export interface MpDeps {
  accessToken: string;
  fetch?: typeof fetch;
}

export interface PreapprovalInput {
  reason: string;
  externalReference: string;
  payerEmail: string;
  amountCents: number;
  period: Period;
  backUrl: string;
}

export interface Preapproval {
  id: string;
  status: "pending" | "authorized" | "paused" | "cancelled" | string;
  init_point?: string;
  external_reference?: string;
  payer_email?: string;
  next_payment_date?: string;
  reason?: string;
  auto_recurring?: {
    transaction_amount?: number;
    frequency?: number;
    frequency_type?: string;
    currency_id?: string;
  };
}

export interface AuthorizedPayment {
  id: number | string;
  preapproval_id: string;
  status: string;
  payment?: { id?: number; status?: string; status_detail?: string };
}

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "MercadoPagoError";
  }
}

async function mpFetch<T>(deps: MpDeps, path: string, init: RequestInit = {}): Promise<T> {
  const f = deps.fetch ?? fetch;
  const res = await f(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${deps.accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new MercadoPagoError(`Mercado Pago ${res.status}: ${body.slice(0, 300)}`, res.status);
  }
  return (await res.json()) as T;
}

/** Cria a assinatura (preapproval) pendente; o usuário conclui o pagamento no init_point. */
export function createPreapproval(
  deps: MpDeps,
  input: PreapprovalInput,
  idempotencyKey: string,
): Promise<Preapproval> {
  return mpFetch<Preapproval>(deps, "/preapproval", {
    method: "POST",
    headers: { "X-Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      reason: input.reason,
      external_reference: input.externalReference,
      payer_email: input.payerEmail,
      back_url: input.backUrl,
      status: "pending",
      auto_recurring: {
        frequency: input.period === "anual" ? 12 : 1,
        frequency_type: "months",
        transaction_amount: Math.round(input.amountCents) / 100,
        currency_id: "BRL",
      },
    }),
  });
}

export function getPreapproval(deps: MpDeps, id: string): Promise<Preapproval> {
  return mpFetch<Preapproval>(deps, `/preapproval/${encodeURIComponent(id)}`);
}

export function cancelPreapproval(deps: MpDeps, id: string): Promise<Preapproval> {
  return mpFetch<Preapproval>(deps, `/preapproval/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ status: "cancelled" }),
  });
}

export function getAuthorizedPayment(deps: MpDeps, id: string): Promise<AuthorizedPayment> {
  return mpFetch<AuthorizedPayment>(deps, `/authorized_payments/${encodeURIComponent(id)}`);
}

// ───────────────────────── Passes (Checkout Pro: Pix ou cartão, pagamento único) ─────────────────────────

export interface PreferenceInput {
  title: string;
  amountCents: number;
  externalReference: string;
  payerEmail: string;
  successUrl: string;
  notificationUrl: string;
}

export interface Preference {
  id: string;
  init_point?: string;
}

export interface Payment {
  id: number | string;
  status: string;
  external_reference?: string | null;
  transaction_amount?: number;
  date_approved?: string | null;
}

/** Cria uma preferência do Checkout Pro (o comprador escolhe Pix ou cartão no Mercado Pago). */
export function createPreference(
  deps: MpDeps,
  input: PreferenceInput,
  idempotencyKey: string,
): Promise<Preference> {
  return mpFetch<Preference>(deps, "/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      items: [
        {
          id: input.externalReference,
          title: input.title,
          quantity: 1,
          unit_price: Math.round(input.amountCents) / 100,
          currency_id: "BRL",
        },
      ],
      external_reference: input.externalReference,
      payer: { email: input.payerEmail },
      back_urls: {
        success: input.successUrl,
        pending: input.successUrl,
        failure: input.successUrl,
      },
      auto_return: "approved",
      notification_url: input.notificationUrl,
      payment_methods: { installments: 1 },
      statement_descriptor: "PDF",
    }),
  });
}

export function getPayment(deps: MpDeps, id: string): Promise<Payment> {
  return mpFetch<Payment>(deps, `/v1/payments/${encodeURIComponent(id)}`);
}

// ───────────────────────── Webhook ─────────────────────────

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verifica o cabeçalho x-signature ("ts=...,v1=...") conforme a documentação do Mercado Pago:
 * manifest = "id:{data.id};request-id:{x-request-id};ts:{ts};" (partes ausentes são omitidas),
 * assinado com HMAC-SHA256 usando a chave secreta do webhook.
 * Também rejeita eventos com ts muito antigo (proteção contra replay).
 */
export async function verifyWebhookSignature(opts: {
  secret: string;
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  nowMs?: number;
  toleranceSec?: number;
}): Promise<boolean> {
  if (!opts.signatureHeader || !opts.secret) return false;
  const parts = Object.fromEntries(
    opts.signatureHeader.split(",").map((kv) => {
      const [k, ...v] = kv.split("=");
      return [k.trim(), v.join("=").trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) return false;
  const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
  const tolerance = (opts.toleranceSec ?? 600) * 1000;
  if (Math.abs((opts.nowMs ?? Date.now()) - tsMs) > tolerance) return false;
  const dataId =
    opts.dataId && /^[a-z0-9]+$/i.test(opts.dataId) ? opts.dataId.toLowerCase() : opts.dataId;
  let manifest = "";
  if (dataId) manifest += `id:${dataId};`;
  if (opts.requestId) manifest += `request-id:${opts.requestId};`;
  manifest += `ts:${ts};`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(opts.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest)));
  return timingSafeEqualHex(sig, v1.toLowerCase());
}

export type SubscriptionStatus = "pending" | "active" | "past_due" | "paused" | "canceled";

export function mapPreapprovalStatus(s: string): SubscriptionStatus {
  switch (s) {
    case "authorized":
      return "active";
    case "paused":
      return "paused";
    case "cancelled":
      return "canceled";
    default:
      return "pending";
  }
}

export interface PlanRef {
  plan: PlanId;
  period: Period;
}
