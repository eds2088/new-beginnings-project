import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { PASS_BY_ID, PLAN_BY_ID } from "@/config/plans";
import { BRAND } from "@/config/brand";
import { SITE_URL } from "@/config/site";
import { getUserFromRequest } from "@/server/auth";
import { errorJson, json, readJsonLimited, sameOrigin } from "@/server/http";
import { getSupabaseAdmin } from "@/integrations/supabase/client.server";
import {
  createPreapproval,
  createPreference,
  MercadoPagoError,
} from "@/server/billing/mercadopago";
import { serverEnv } from "@/server/env";
import { getCapabilities } from "@/server/capabilities";

const Body = z.union([
  z.object({ plan: z.enum(["pro", "empresas"]), period: z.enum(["mensal", "anual"]) }),
  z.object({ pass: z.enum(["passe-dia", "passe-semana"]) }),
]);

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
        const admin = getSupabaseAdmin()!;
        const token = serverEnv("MERCADOPAGO_ACCESS_TOKEN")!;

        // Passe avulso (Pix ou cartão, pagamento único, sem renovação automática)
        if ("pass" in parsed.data) {
          const pass = PASS_BY_ID[parsed.data.pass];
          const { data: session, error } = await admin
            .from("checkout_sessions")
            .insert({
              user_id: user.id,
              plan: pass.plan,
              period: pass.id,
              amount_cents: pass.priceCents,
            })
            .select("id")
            .single();
          if (error || !session)
            return errorJson(500, "DB_ERROR", "Não foi possível iniciar o pagamento.");
          try {
            const pref = await createPreference(
              { accessToken: token },
              {
                title: `${BRAND.name} — ${pass.name} (Pro)`,
                amountCents: pass.priceCents,
                externalReference: session.id,
                payerEmail: user.email,
                successUrl: `${SITE_URL}/conta?pagamento=retorno`,
                notificationUrl: `${SITE_URL}/api/webhooks/mercadopago`,
              },
              session.id,
            );
            await admin
              .from("checkout_sessions")
              .update({ provider_preapproval_id: `pref_${pref.id}` })
              .eq("id", session.id);
            return json({ initPoint: pref.init_point, checkoutId: session.id });
          } catch (e) {
            console.error("[billing/checkout pass]", e);
            return errorJson(
              502,
              "MP_ERROR",
              e instanceof MercadoPagoError
                ? "O Mercado Pago recusou a criação do pagamento."
                : "Falha ao contatar o Mercado Pago.",
            );
          }
        }

        const plan = PLAN_BY_ID[parsed.data.plan];
        const amountCents = plan.priceCents[parsed.data.period];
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
            { accessToken: token },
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
