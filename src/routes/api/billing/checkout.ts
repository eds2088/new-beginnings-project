import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { PLAN_BY_ID } from "@/config/plans";
import { BRAND } from "@/config/brand";
import { SITE_URL } from "@/config/site";
import { getUserFromRequest } from "@/server/auth";
import { errorJson, json, readJsonLimited, sameOrigin } from "@/server/http";
import { getSupabaseAdmin } from "@/integrations/supabase/client.server";
import { createPreapproval, MercadoPagoError } from "@/server/billing/mercadopago";
import { serverEnv } from "@/server/env";
import { getCapabilities } from "@/server/capabilities";

const Body = z.object({ plan: z.enum(["pro", "empresas"]), period: z.enum(["mensal", "anual"]) });

export const Route = createFileRoute("/api/billing/checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return errorJson(403, "FORBIDDEN", "Origem não permitida.");
        if (!getCapabilities().payments)
          return errorJson(503, "PAYMENTS_NOT_CONFIGURED", "Pagamentos ainda não foram ativados.");
        const user = await getUserFromRequest(request);
        if (!user || !user.email)
          return errorJson(401, "UNAUTHENTICATED", "Entre na sua conta para assinar.");
        const parsed = Body.safeParse(await readJsonLimited(request, 4096).catch(() => null));
        if (!parsed.success) return errorJson(400, "BAD_REQUEST", "Plano inválido.");
        const plan = PLAN_BY_ID[parsed.data.plan];
        const amountCents = plan.priceCents[parsed.data.period];
        const admin = getSupabaseAdmin()!;
        // a referência externa é o id desta sessão (gerado no servidor)
        const { data: session, error } = await admin
          .from("checkout_sessions")
          .insert({
            user_id: user.id,
            plan: plan.id,
            period: parsed.data.period,
            amount_cents: amountCents,
          })
          .select("id")
          .single();
        if (error || !session)
          return errorJson(500, "DB_ERROR", "Não foi possível iniciar o pagamento.");
        try {
          const pre = await createPreapproval(
            { accessToken: serverEnv("MERCADOPAGO_ACCESS_TOKEN")! },
            {
              reason: `${BRAND.name} — Plano ${plan.name} (${parsed.data.period === "anual" ? "anual" : "mensal"})`,
              externalReference: session.id,
              payerEmail: user.email,
              amountCents,
              period: parsed.data.period,
              backUrl: `${SITE_URL}/conta?pagamento=retorno`,
            },
            session.id,
          );
          await admin
            .from("checkout_sessions")
            .update({ provider_preapproval_id: pre.id })
            .eq("id", session.id);
          return json({ initPoint: pre.init_point, checkoutId: session.id });
        } catch (e) {
          console.error("[billing/checkout]", e);
          return errorJson(
            502,
            "MP_ERROR",
            e instanceof MercadoPagoError
              ? "O Mercado Pago recusou a criação da assinatura."
              : "Falha ao contatar o Mercado Pago.",
          );
        }
      },
    },
  },
});
