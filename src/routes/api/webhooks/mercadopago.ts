import { createFileRoute } from "@tanstack/react-router";
import { handleMercadoPagoWebhook } from "@/server/billing/webhook";
import { supabaseBillingStore } from "@/server/billing/store";
import { getSupabaseAdmin } from "@/integrations/supabase/client.server";
import { serverEnv } from "@/server/env";
import { json } from "@/server/http";

export const Route = createFileRoute("/api/webhooks/mercadopago")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = serverEnv("MERCADOPAGO_ACCESS_TOKEN");
        const secret = serverEnv("MERCADOPAGO_WEBHOOK_SECRET");
        const admin = getSupabaseAdmin();
        if (!token || !secret || !admin) return json({ error: "não configurado" }, 503);
        let body: unknown = {};
        try {
          body = JSON.parse(await request.text());
        } catch {
          body = {};
        }
        const out = await handleMercadoPagoWebhook(
          { url: new URL(request.url), headers: request.headers, body },
          { mp: { accessToken: token }, secret, store: supabaseBillingStore(admin) },
        );
        return json(out.body, out.status);
      },
    },
  },
});
