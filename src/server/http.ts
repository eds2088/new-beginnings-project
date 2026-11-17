/** Respostas JSON padronizadas e verificações comuns das rotas /api. */
export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function errorJson(
  status: number,
  code: string,
  error: string,
  extra: Record<string, unknown> = {},
): Response {
  return json({ code, error, ...extra }, status);
}

/** Bloqueia requisições de outras origens (CSRF) em rotas que alteram estado. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // clientes não-navegador (ex.: testes, apps) — exigem token de qualquer forma
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function readJsonLimited(request: Request, maxBytes: number): Promise<unknown> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new RangeError("payload grande demais");
  const text = await request.text();
  if (text.length > maxBytes) throw new RangeError("payload grande demais");
  return JSON.parse(text);
}
