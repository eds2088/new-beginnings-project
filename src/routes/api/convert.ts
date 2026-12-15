import { createFileRoute } from "@tanstack/react-router";
import { getConverter, ConvertError, type Target } from "@/server/convert";
import { detectKindFromBytes, MIME_BY_EXT } from "@/lib/files";
import { getUserFromRequest } from "@/server/auth";
import { commitCredits, refundCredits, reserveCredits } from "@/server/credits";
import { errorJson, sameOrigin } from "@/server/http";
import { serverEnv } from "@/server/env";

const MAX_BYTES = 50 * 1024 * 1024;
const TARGETS: Target[] = ["pdf", "docx", "xlsx", "pptx"];

export const Route = createFileRoute("/api/convert")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return errorJson(403, "FORBIDDEN", "Origem não permitida.");
        const converter = getConverter();
        if (!converter)
          return errorJson(
            503,
            "OFFICE_NOT_CONFIGURED",
            "A conversão em servidor ainda não foi ativada.",
          );
        const requireAccount = (serverEnv("OFFICE_REQUIRE_ACCOUNT") ?? "true") !== "false";
        const user = await getUserFromRequest(request);
        if (requireAccount && !user)
          return errorJson(
            401,
            "UNAUTHENTICATED",
            "Entre na sua conta para usar a conversão de alta fidelidade.",
          );
        if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024)
          return errorJson(413, "TOO_LARGE", "Arquivo acima de 50 MB.");
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        const to = String(form?.get("to") ?? "") as Target;
        if (!(file instanceof File) || !TARGETS.includes(to))
          return errorJson(400, "BAD_REQUEST", "Envie o arquivo e o formato de destino.");
        if (file.size === 0) return errorJson(400, "EMPTY", "O arquivo está vazio.");
        if (file.size > MAX_BYTES) return errorJson(413, "TOO_LARGE", "Arquivo acima de 50 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        // tipo real pelo conteúdo (não confia na extensão nem no MIME enviado)
        const kind = detectKindFromBytes(bytes.subarray(0, 4096), file.name);
        if (!converter.supports(kind, to))
          return errorJson(
            415,
            "UNSUPPORTED",
            "Esta combinação de formatos não é suportada pelo serviço configurado.",
          );
        const requestId = crypto.randomUUID();
        if (user) {
          const r = await reserveCredits(user.id, requestId, `convert:${kind}-${to}`, 1);
          if (!r.ok) return errorJson(402, "NO_CREDITS", "Seus créditos de hoje acabaram.");
        }
        try {
          const out = await converter.convert({
            bytes,
            name: file.name,
            kind,
            to,
            signal: request.signal,
          });
          if (user) await commitCredits(requestId);
          return new Response(out.slice().buffer as ArrayBuffer, {
            headers: {
              "content-type": MIME_BY_EXT[to],
              "cache-control": "no-store",
              "x-converter": converter.name,
            },
          });
        } catch (e) {
          if (user) await refundCredits(requestId);
          console.error("[api/convert]", e);
          return errorJson(
            e instanceof ConvertError ? e.status : 502,
            "CONVERT_FAILED",
            "A conversão falhou no serviço externo. Nenhum crédito foi cobrado.",
          );
        }
      },
    },
  },
});
