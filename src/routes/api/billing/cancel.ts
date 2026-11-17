import { createFileRoute } from "@tanstack/react-router";
import { getUserFromRequest } from "@/server/auth";
import { errorJson, json, sameOrigin } from "@/server/http";
import { getSupabaseAdmin } from "@/integrations/supabase/client.server";
import { cancelPreapproval } from "@/server/billing/mercadopago";
import { serverEnv } from "@/server/env";
import { getCapabilities } from "@/server/capabilities";

/** Cancela de verdade no Mercado Pago (o original só mudava o perfil local). */
export const Route = createFileRoute("/api/billing/cancel")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return errorJson(403, "FORBIDDEN", "Origem não permitida.");
        if (!getCapabilities().payments)
          return errorJson(503, "PAYMENTS_NOT_CONFIGURED", "Pagamentos ainda não foram ativados.");
        const user = await getUserFromRequest(request);
        if (!user) return errorJson(401, "UNAUTHENTICATED", "Entre na sua conta.");
        const admin = getSupabaseAdmin()!;
        const { data: subs } = await admin
          .from("subscriptions")
          .select("provider_subscription_id, status, current_period_end")
          .eq("user_id", user.id)
          .in("status", ["active", "past_due", "pending", "paused"]);
        if (!subs?.length)
          return errorJson(404, "NO_SUBSCRIPTION", "Você não tem assinatura ativa.");
        const token = serverEnv("MERCADOPAGO_ACCESS_TOKEN")!;
        for (const s of subs as { provider_subscription_id: string | null }[]) {
          if (!s.provider_subscription_id) continue;
          try {
            await cancelPreapproval({ accessToken: token }, s.provider_subscription_id);
            // o acesso continua até o fim do período já pago (current_period_end)
            await admin
              .from("subscriptions")
              .update({ status: "canceled", updated_at: new Date().toISOString() })
              .eq("provider_subscription_id", s.provider_subscription_id);
          } catch (e) {
            console.error("[billing/cancel]", e);
            return errorJson(
              502,
              "MP_ERROR",
              "Não foi possível cancelar no Mercado Pago agora. Tente de novo em instantes.",
            );
          }
        }
        return json({ ok: true });
      },
    },
  },
});
