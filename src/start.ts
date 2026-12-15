import { createMiddleware, createStart } from "@tanstack/react-start";
import { canonicalRedirect, securityHeaders } from "@/server/middleware";

const edge = createMiddleware({ type: "request" }).server(async ({ request, next }) => {
  const env =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const redirect = canonicalRedirect(request, { disabled: env.CANONICAL_REDIRECT === "false" });
  if (redirect) return redirect;
  const result = await next();
  try {
    securityHeaders(result.response.headers, new URL(request.url).protocol === "https:");
  } catch {
    // respostas com cabeçalhos imutáveis (ex.: redirecionamentos internos) seguem sem alteração
  }
  return result;
});

export const startInstance = createStart(() => ({
  requestMiddleware: [edge],
}));
