import { createFileRoute } from "@tanstack/react-router";
import { AiRunRequestSchema, PLAN_MAX_CHARS, creditCost, totalChars } from "@/lib/ai/contract";
import { getAiProvider } from "@/server/ai/provider";
import { AiTaskError, runAiTask } from "@/server/ai/run";
import { getUserFromRequest } from "@/server/auth";
import {
  commitCredits,
  planOf,
  recordHistory,
  refundCredits,
  reserveCredits,
} from "@/server/credits";
import { errorJson, json, readJsonLimited, sameOrigin } from "@/server/http";
import { getCapabilities } from "@/server/capabilities";

const MAX_BODY = 8 * 1024 * 1024;

export const Route = createFileRoute("/api/ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return errorJson(403, "FORBIDDEN", "Origem não permitida.");
        const caps = getCapabilities();
        const provider = await getAiProvider();
        if (!caps.ai || !provider)
          return errorJson(
            503,
            "AI_NOT_CONFIGURED",
            "Os recursos de IA ainda não foram ativados neste site.",
          );

        const user = await getUserFromRequest(request);
        if (!user) return errorJson(401, "UNAUTHENTICATED", "Entre na sua conta para usar a IA.");

        let raw: unknown;
        try {
          raw = await readJsonLimited(request, MAX_BODY);
        } catch {
          return errorJson(413, "TOO_LARGE", "O texto enviado é grande demais.");
        }
        const parsed = AiRunRequestSchema.safeParse(raw);
        if (!parsed.success) return errorJson(400, "BAD_REQUEST", "Requisição inválida.");
        const req = parsed.data;

        const chars = totalChars(req.pages, req.question ?? "");
        const plan = await planOf(user.id);
        const maxChars = PLAN_MAX_CHARS[plan] ?? PLAN_MAX_CHARS.free;
        if (chars > maxChars) {
          return errorJson(
            413,
            "PLAN_LIMIT",
            `Seu plano aceita até ${maxChars.toLocaleString("pt-BR")} caracteres por documento (este tem ${chars.toLocaleString("pt-BR")}).`,
            { maxChars, chars },
          );
        }
        if (
          (req.task === "extract" || req.task === "translate" || req.task === "analyze") &&
          plan === "free"
        ) {
          return errorJson(402, "PLAN_REQUIRED", "Este recurso faz parte do plano Pro.");
        }

        const cost = creditCost(req.task, chars);
        const reservation = await reserveCredits(user.id, req.requestId, req.task, cost);
        if (!reservation.ok) {
          return errorJson(
            402,
            "NO_CREDITS",
            "Seus créditos de IA de hoje acabaram. Eles renovam à meia-noite (horário de Brasília).",
            { remaining: reservation.remaining, limit: reservation.limit },
          );
        }
        try {
          const { result, model } = await runAiTask(provider, {
            task: req.task,
            pages: req.pages,
            question: req.question,
            history: req.history,
            options: req.options,
          });
          await commitCredits(req.requestId);
          await recordHistory(user.id, {
            name: req.fileName ?? "documento",
            operation: `ia:${req.task}`,
            bytes: chars,
          });
          return json({
            task: req.task,
            result,
            model,
            credits: { used: cost, remaining: reservation.remaining, limit: reservation.limit },
          });
        } catch (e) {
          await refundCredits(req.requestId);
          if (e instanceof AiTaskError) {
            const status = e.code === "EMPTY_INPUT" ? 400 : e.code === "REFUSED" ? 422 : 502;
            return errorJson(status, e.code, e.message);
          }
          console.error("[api/ai]", e);
          return errorJson(
            502,
            "AI_FAILED",
            "A IA não conseguiu concluir. Nenhum crédito foi cobrado.",
          );
        }
      },
    },
  },
});
