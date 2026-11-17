import { describe, expect, it } from "vitest";
import { handleMercadoPagoWebhook, type BillingStore } from "./webhook";
import { verifyWebhookSignature, mapPreapprovalStatus } from "./mercadopago";

const SECRET = "segredo-de-teste";
const NOW = 1_763_380_000_000;

async function sign(dataId: string, requestId: string, ts = Math.floor(NOW / 1000)) {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = Buffer.from(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest)),
  ).toString("hex");
  return `ts=${ts},v1=${sig}`;
}

/** Armazenamento em memória (dublê de teste do banco). */
function memoryStore() {
  const events = new Map<string, { processed?: boolean; error?: string }>();
  const subs = new Map<
    string,
    {
      userId: string;
      plan: string;
      period: string;
      status: string;
      currentPeriodEnd: string | null;
    }
  >();
  const checkouts = new Map([
    [
      "chk-1",
      {
        id: "chk-1",
        userId: "user-1",
        plan: "pro",
        period: "mensal",
        amountCents: 1990,
        preapprovalId: null as string | null,
      },
    ],
    [
      "chk-pass",
      {
        id: "chk-pass",
        userId: "user-2",
        plan: "pro",
        period: "passe-semana",
        amountCents: 1290,
        preapprovalId: null as string | null,
      },
    ],
  ]);
  const store: BillingStore = {
    async recordEvent(e) {
      if (events.has(e.eventKey)) return false;
      events.set(e.eventKey, {});
      return true;
    },
    async markEventProcessed(k, error) {
      events.set(k, { processed: true, error });
    },
    async findCheckout(ref) {
      return checkouts.get(ref) ?? null;
    },
    async completeCheckout(id, pre) {
      checkouts.get(id)!.preapprovalId = pre;
    },
    async upsertSubscription(s) {
      subs.set(s.providerSubscriptionId, {
        userId: s.userId,
        plan: s.plan,
        period: s.period,
        status: s.status,
        currentPeriodEnd: s.currentPeriodEnd,
      });
    },
    async setSubscriptionStatus(id, status, end) {
      const s = subs.get(id);
      if (s) subs.set(id, { ...s, status, currentPeriodEnd: end ?? s.currentPeriodEnd });
    },
    async otherActiveSubscriptions(userId, except) {
      return Array.from(subs.entries())
        .filter(([id, s]) => s.userId === userId && id !== except && s.status === "active")
        .map(([id]) => id);
    },
  };
  return { store, events, subs, checkouts };
}

function mpFetch(routes: Record<string, unknown>, calls: string[] = []): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${String(url).replace("https://api.mercadopago.com", "")}`;
    calls.push(key);
    const body = routes[key];
    if (body === undefined) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

const req = async (
  dataId: string,
  type = "subscription_preapproval",
  requestId = "req-1",
  signature?: string,
) => ({
  url: new URL(`https://site/api/webhooks/mercadopago?data.id=${dataId}&type=${type}`),
  headers: new Headers({
    "x-signature": signature ?? (await sign(dataId, requestId)),
    "x-request-id": requestId,
  }),
  body: { type, action: "updated", data: { id: dataId } },
});

describe("assinatura do webhook", () => {
  it("aceita assinatura correta e rejeita adulterada, antiga ou ausente", async () => {
    const good = await sign("ABC123", "r1");
    expect(
      await verifyWebhookSignature({
        secret: SECRET,
        signatureHeader: good,
        requestId: "r1",
        dataId: "ABC123",
        nowMs: NOW,
      }),
    ).toBe(true);
    expect(
      await verifyWebhookSignature({
        secret: SECRET,
        signatureHeader: good,
        requestId: "r2",
        dataId: "ABC123",
        nowMs: NOW,
      }),
    ).toBe(false);
    expect(
      await verifyWebhookSignature({
        secret: "outra",
        signatureHeader: good,
        requestId: "r1",
        dataId: "ABC123",
        nowMs: NOW,
      }),
    ).toBe(false);
    expect(
      await verifyWebhookSignature({
        secret: SECRET,
        signatureHeader: good,
        requestId: "r1",
        dataId: "ABC123",
        nowMs: NOW + 3_600_000,
      }),
    ).toBe(false);
    expect(
      await verifyWebhookSignature({
        secret: SECRET,
        signatureHeader: null,
        requestId: "r1",
        dataId: "ABC123",
        nowMs: NOW,
      }),
    ).toBe(false);
  });
  it("mapeia status", () => {
    expect(mapPreapprovalStatus("authorized")).toBe("active");
    expect(mapPreapprovalStatus("cancelled")).toBe("canceled");
    expect(mapPreapprovalStatus("paused")).toBe("paused");
    expect(mapPreapprovalStatus("pending")).toBe("pending");
  });
});

describe("processamento do webhook", () => {
  const pre = {
    id: "pre-1",
    status: "authorized",
    external_reference: "chk-1",
    next_payment_date: "2026-12-17T00:00:00Z",
    auto_recurring: { transaction_amount: 19.9 },
  };

  it("ativa a assinatura a partir da consulta ao Mercado Pago e é idempotente", async () => {
    const { store, subs, checkouts } = memoryStore();
    const deps = {
      mp: { accessToken: "t", fetch: mpFetch({ "GET /preapproval/pre-1": pre }) },
      secret: SECRET,
      store,
      nowMs: NOW,
    };
    const r = await handleMercadoPagoWebhook(await req("pre-1"), deps);
    expect(r).toMatchObject({ status: 200, body: { assinatura: "active" } });
    expect(subs.get("pre-1")).toMatchObject({ userId: "user-1", plan: "pro", status: "active" });
    expect(checkouts.get("chk-1")!.preapprovalId).toBe("pre-1");
    const again = await handleMercadoPagoWebhook(await req("pre-1"), deps);
    expect(again.body.status).toBe("duplicado");
  });

  it("rejeita assinatura inválida sem consultar o Mercado Pago", async () => {
    const { store } = memoryStore();
    const calls: string[] = [];
    const r = await handleMercadoPagoWebhook(
      await req("pre-1", "subscription_preapproval", "req-1", "ts=1,v1=00"),
      {
        mp: { accessToken: "t", fetch: mpFetch({}, calls) },
        secret: SECRET,
        store,
        nowMs: NOW,
      },
    );
    expect(r.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it("ignora referência externa desconhecida e valor divergente", async () => {
    const { store, subs } = memoryStore();
    const fake = { ...pre, external_reference: "inventada" };
    const r1 = await handleMercadoPagoWebhook(await req("pre-1"), {
      mp: { accessToken: "t", fetch: mpFetch({ "GET /preapproval/pre-1": fake }) },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(r1.body.motivo).toBe("referência desconhecida");
    const cheap = { ...pre, auto_recurring: { transaction_amount: 0.01 } };
    const r2 = await handleMercadoPagoWebhook(
      await req("pre-1", "subscription_preapproval", "req-2"),
      {
        mp: { accessToken: "t", fetch: mpFetch({ "GET /preapproval/pre-1": cheap }) },
        secret: SECRET,
        store,
        nowMs: NOW,
      },
    );
    expect(r2.body.motivo).toBe("valor divergente");
    expect(subs.size).toBe(0);
  });

  it("pagamento recusado marca em atraso; aprovado reativa", async () => {
    const { store, subs } = memoryStore();
    subs.set("pre-1", {
      userId: "user-1",
      plan: "pro",
      period: "mensal",
      status: "active",
      currentPeriodEnd: null,
    });
    const fetchImpl = mpFetch({
      "GET /authorized_payments/77": {
        id: 77,
        preapproval_id: "pre-1",
        status: "recycling",
        payment: { status: "rejected" },
      },
      "GET /authorized_payments/78": {
        id: 78,
        preapproval_id: "pre-1",
        status: "processed",
        payment: { status: "approved" },
      },
      "GET /preapproval/pre-1": pre,
    });
    await handleMercadoPagoWebhook(await req("77", "subscription_authorized_payment"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(subs.get("pre-1")!.status).toBe("past_due");
    await handleMercadoPagoWebhook(await req("78", "subscription_authorized_payment"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(subs.get("pre-1")).toMatchObject({
      status: "active",
      currentPeriodEnd: "2026-12-17T00:00:00Z",
    });
  });

  it("na troca de plano cancela a assinatura antiga no Mercado Pago", async () => {
    const { store, subs } = memoryStore();
    subs.set("pre-old", {
      userId: "user-1",
      plan: "empresas",
      period: "mensal",
      status: "active",
      currentPeriodEnd: null,
    });
    const calls: string[] = [];
    const fetchImpl = mpFetch(
      {
        "GET /preapproval/pre-1": pre,
        "PUT /preapproval/pre-old": { id: "pre-old", status: "cancelled" },
      },
      calls,
    );
    await handleMercadoPagoWebhook(await req("pre-1"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(calls).toContain("PUT /preapproval/pre-old");
    expect(subs.get("pre-old")!.status).toBe("canceled");
  });

  it("erro na API do Mercado Pago devolve 500 para reenvio", async () => {
    const { store } = memoryStore();
    const r = await handleMercadoPagoWebhook(await req("pre-x"), {
      mp: { accessToken: "t", fetch: mpFetch({}) },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(r.status).toBe(500);
  });

  it("passe via Pix: pagamento aprovado libera o Pro por 7 dias; estorno cancela", async () => {
    const { store, subs } = memoryStore();
    const fetchImpl = mpFetch({
      "GET /v1/payments/555": {
        id: 555,
        status: "approved",
        external_reference: "chk-pass",
        transaction_amount: 12.9,
        date_approved: "2026-11-17T12:00:00.000Z",
      },
      "GET /v1/payments/556": {
        id: 555,
        status: "refunded",
        external_reference: "chk-pass",
        transaction_amount: 12.9,
      },
      "GET /v1/payments/557": {
        id: 557,
        status: "approved",
        external_reference: "chk-pass",
        transaction_amount: 0.5,
      },
    });
    const r = await handleMercadoPagoWebhook(await req("555", "payment"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(r.body, JSON.stringify(r)).toMatchObject({ pagamento: "approved" });
    expect(subs.get("pay_555")).toMatchObject({
      userId: "user-2",
      plan: "pro",
      period: "passe-semana",
      status: "active",
      currentPeriodEnd: "2026-11-24T12:00:00.000Z",
    });
    await handleMercadoPagoWebhook(await req("556", "payment", "req-9"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(subs.get("pay_555")!.status).toBe("canceled");
    const cheap = await handleMercadoPagoWebhook(await req("557", "payment", "req-10"), {
      mp: { accessToken: "t", fetch: fetchImpl },
      secret: SECRET,
      store,
      nowMs: NOW,
    });
    expect(cheap.body.motivo).toBe("valor divergente");
  });
});
