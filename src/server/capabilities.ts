import { serverEnv } from "./env";

/** Quais integrações de servidor estão configuradas (apenas booleanos/nome do provedor). */
export function getCapabilities() {
  const aiProvider =
    serverEnv("AI_PROVIDER") ??
    (serverEnv("LOVABLE_API_KEY")
      ? "lovable"
      : serverEnv("ANTHROPIC_API_KEY")
        ? "anthropic"
        : serverEnv("OPENAI_API_KEY")
          ? "openai"
          : null);
  const aiKey =
    aiProvider === "lovable"
      ? serverEnv("LOVABLE_API_KEY")
      : aiProvider === "anthropic"
        ? serverEnv("ANTHROPIC_API_KEY")
        : aiProvider === "openai"
          ? serverEnv("OPENAI_API_KEY")
          : undefined;
  const officeProvider = serverEnv("OFFICE_PROVIDER") ?? null;
  const officeReady =
    officeProvider === "gotenberg"
      ? Boolean(serverEnv("GOTENBERG_URL"))
      : officeProvider === "cloudconvert"
        ? Boolean(serverEnv("CLOUDCONVERT_API_KEY"))
        : officeProvider === "convertapi"
          ? Boolean(serverEnv("CONVERTAPI_SECRET"))
          : false;
  const accounts = Boolean(serverEnv("SUPABASE_URL") && serverEnv("SUPABASE_PUBLISHABLE_KEY"));
  return {
    ai: Boolean(aiProvider && aiKey && accounts && serverEnv("SUPABASE_SERVICE_ROLE_KEY")),
    aiProvider: aiProvider && aiKey ? aiProvider : null,
    office: officeReady,
    officeProvider: officeReady ? officeProvider : null,
    htmlUrl: officeProvider === "gotenberg" && officeReady,
    accounts,
    payments: Boolean(
      accounts && serverEnv("MERCADOPAGO_ACCESS_TOKEN") && serverEnv("MERCADOPAGO_WEBHOOK_SECRET"),
    ),
  };
}
