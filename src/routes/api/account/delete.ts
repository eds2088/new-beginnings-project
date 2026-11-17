import { createFileRoute } from "@tanstack/react-router";
import { getUserFromRequest } from "@/server/auth";
import { errorJson, json, sameOrigin } from "@/server/http";
import { getSupabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Exclusão da conta (LGPD, art. 18): apaga o usuário do Auth; perfil, histórico,
 * uso e assinaturas são removidos em cascata. Assinaturas ativas devem ser canceladas antes.
 */
export const Route = createFileRoute("/api/account/delete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return errorJson(403, "FORBIDDEN", "Origem não permitida.");
        const user = await getUserFromRequest(request);
        if (!user) return errorJson(401, "UNAUTHENTICATED", "Entre na sua conta.");
        const admin = getSupabaseAdmin()!;
        const { data: active } = await admin
          .from("subscriptions")
          .select("id")
          .eq("user_id", user.id)
          .in("status", ["active", "past_due", "pending"]);
        if (active?.length)
          return errorJson(
            409,
            "ACTIVE_SUBSCRIPTION",
            "Cancele sua assinatura antes de excluir a conta.",
          );
        const { error } = await admin.auth.admin.deleteUser(user.id);
        if (error)
          return errorJson(500, "DELETE_FAILED", "Não foi possível excluir a conta agora.");
        return json({ ok: true });
      },
    },
  },
});
