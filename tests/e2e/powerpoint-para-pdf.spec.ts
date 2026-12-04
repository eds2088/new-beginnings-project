import { expect, test } from "@playwright/test";
import { openTool } from "./helpers";

test.describe("PowerPoint para PDF", () => {
  test("sem conversão em servidor ativada mostra aviso honesto e nenhum envio de arquivo @mobile", async ({
    page,
  }) => {
    const caps = await (await page.request.get("/api/capabilities")).json();
    test.skip(caps.office === true, "conversão em servidor ativada neste ambiente");
    await openTool(page, "powerpoint-para-pdf");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("PowerPoint para PDF");
    const notice = page.getByTestId("activation-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("ainda não está ativa");
    await expect(notice).toContainText("serviço de conversão em servidor");
    // não há como enviar arquivo nem botão de processar
    await expect(page.getByTestId("file-input")).toHaveCount(0);
    await expect(page.getByTestId("run")).toHaveCount(0);
    // o conteúdo da página explica a dependência e as alternativas
    await expect(page.getByText("Por que esta conversão é feita em servidor")).toBeVisible();
    await expect(page.getByText(/Exportar como PDF/).first()).toBeVisible();
  });
});
