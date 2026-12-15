import type { SupabaseClient } from "@supabase/supabase-js";
import type { BillingStore } from "./webhook";

/** Implementação do BillingStore com o Supabase (service role). */
export function supabaseBillingStore(admin: SupabaseClient): BillingStore {
  return {
    async recordEvent(e) {
      const { error } = await admin.from("payment_events").insert({
        provider: "mercadopago",
        event_key: e.eventKey,
        topic: e.topic,
        resource_id: e.resourceId,
        payload: e.payload,
      });
      if (!error) return true;
      if (error.code === "23505") return false; // violação de unicidade → duplicado
      throw new Error(error.message);
    },
    async markEventProcessed(eventKey, err) {
      await admin
        .from("payment_events")
        .update({ processed_at: new Date().toISOString(), error: err ?? null })
        .eq("provider", "mercadopago")
        .eq("event_key", eventKey);
    },
    async findCheckout(ref) {
      if (!/^[0-9a-f-]{36}$/i.test(ref)) return null;
      const { data } = await admin
        .from("checkout_sessions")
        .select("*")
        .eq("id", ref)
        .maybeSingle();
      if (!data) return null;
      return {
        id: data.id,
        userId: data.user_id,
        plan: data.plan,
        period: data.period,
        amountCents: data.amount_cents,
        preapprovalId: data.provider_preapproval_id,
      };
    },
    async completeCheckout(id, preapprovalId) {
      await admin
        .from("checkout_sessions")
        .update({ status: "completed", provider_preapproval_id: preapprovalId })
        .eq("id", id);
    },
    async upsertSubscription(s) {
      const { error } = await admin.from("subscriptions").upsert(
        {
          user_id: s.userId,
          plan: s.plan,
          period: s.period,
          status: s.status,
          provider: "mercadopago",
          provider_subscription_id: s.providerSubscriptionId,
          current_period_end: s.currentPeriodEnd,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "provider_subscription_id" },
      );
      if (error) throw new Error(error.message);
    },
    async setSubscriptionStatus(id, status, end) {
      const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
      if (end !== undefined) patch.current_period_end = end;
      await admin.from("subscriptions").update(patch).eq("provider_subscription_id", id);
    },
    async otherActiveSubscriptions(userId, except) {
      const { data } = await admin
        .from("subscriptions")
        .select("provider_subscription_id")
        .eq("user_id", userId)
        .in("status", ["active", "past_due", "pending"])
        .neq("provider_subscription_id", except);
      return (data ?? [])
        .map((r: { provider_subscription_id: string | null }) => r.provider_subscription_id)
        .filter((x): x is string => !!x);
    },
  };
}
