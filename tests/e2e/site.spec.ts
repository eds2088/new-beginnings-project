import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { makePdf, pdfPayload } from "./helpers";
import { TOOLS } from "../../src/tools/registry";

test.describe("Página inicial", () => {
  test("upload inteligente sugere operações compatíveis e leva os arquivos para a ferramenta @mobile", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByTestId("file-input")
      .first()
      .setInputFiles([
        pdfPayload("a.pdf", await makePdf(1, "A")),
        pdfPayload("b.pdf", await makePdf(2, "B")),
      ]);
    await expect(page.getByTestId("smart-drop")).toBeVisible();
    await page.getByTestId("smart-juntar-pdf").click();
    await expect(page).toHaveURL(/\/juntar-pdf$/);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
  });

  test("busca por intenção entende linguagem natural", async ({ page }) => {
    await page.goto("/");
    await page
      .getByTestId("intent-search")
      .fill("meu pdf está muito grande para mandar no whatsapp");
    await expect(page.locator('[data-testid^="intent-hit-"]').first()).toHaveAttribute(
      "data-testid",
      "intent-hit-comprimir-pdf",
    );
  });

  test("busca rápida (Ctrl+K) abre e navega", async ({ page }) => {
    await page.goto("/ferramentas");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Control+k");
    await page.getByPlaceholder(/WhatsApp/).fill("colocar senha");
    await page
      .getByRole("option", { name: /Proteger PDF/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/proteger-pdf$/);
  });

  test("tema escuro: botão alterna e a preferência salva é aplicada antes da hidratação (sem piscar)", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const btn = page.getByRole("button", { name: /Tema:/ });
    await expect(async () => {
      await btn.click();
      await expect(page.locator("html")).toHaveClass(/dark/, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    // preferência salva → aplicada já no HTML inicial, pelo script de inicialização
    await page.evaluate(() => localStorage.setItem("mz:tema", JSON.stringify("dark")));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});

test.describe("SEO", () => {
  test("cada página de ferramenta tem título, descrição, canonical e um único H1 (SSR)", async ({
    request,
  }) => {
    for (const t of TOOLS) {
      const res = await request.get(`/${t.id}`);
      expect(res.status(), t.id).toBe(200);
      const html = await res.text();
      expect(html, t.id).toMatch(/<title>[^<]{10,}<\/title>/);
      expect(html, t.id).toContain(`<link rel="canonical" href="https://borapdf.com.br/${t.id}"/>`);
      expect(html, t.id).toMatch(/<meta name="description" content="[^"]{40,}"/);
      expect(html.match(/<h1[\s>]/g)?.length, t.id).toBe(1);
      expect(html, t.id).toContain('"@type":"BreadcrumbList"');
      expect(html, t.id).not.toContain('hreflang="en"');
    }
  });

  test("sitemap lista todas as ferramentas e não lista páginas privadas; robots aponta o sitemap", async ({
    request,
  }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const t of TOOLS) expect(xml).toContain(`<loc>https://borapdf.com.br/${t.id}</loc>`);
    expect(xml).not.toContain("<loc>https://borapdf.com.br/conta</loc>");
    expect(xml).not.toContain("/api/");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Sitemap: https://borapdf.com.br/sitemap.xml");
  });

  test("404 real e 301 das URLs antigas do PDF Agora", async ({ request }) => {
    expect((await request.get("/pagina-que-nao-existe")).status()).toBe(404);
    for (const [from, to] of [
      ["converter-pdf", "pdf-para-word"],
      ["resumir-documento", "resumir-pdf"],
      ["png-para-pdf", "jpg-para-pdf"],
    ]) {
      const r = await request.get(`/${from}`, { maxRedirects: 0 });
      expect(r.status(), from).toBe(301);
      expect(r.headers()["location"], from).toContain(`/${to}`);
    }
  });
});

test.describe("Ativação transparente de recursos externos", () => {
  test("ferramentas de IA e de servidor mostram aviso honesto quando não configuradas", async ({
    page,
  }) => {
    for (const id of ["resumir-pdf", "powerpoint-para-pdf"]) {
      await page.goto(`/${id}`);
      await expect(page.getByTestId("activation-notice"), id).toBeVisible();
    }
  });
});

const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1366];
const PAGES = [
  "/",
  "/ferramentas",
  "/juntar-pdf",
  "/comprimir-pdf",
  "/precos",
  "/blog",
  "/blog/como-juntar-pdf-no-celular",
  "/conta",
  "/fluxos",
];

test.describe("Responsividade", () => {
  test("nenhuma página tem rolagem horizontal de 320 a 1366 px", async ({ page }) => {
    const problems: string[] = [];
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 800 });
      for (const p of PAGES) {
        await page.goto(p);
        await page.waitForLoadState("networkidle");
        const [sw, iw] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          window.innerWidth,
        ]);
        if (sw > iw) problems.push(`${p} @${w}px: ${sw} > ${iw}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

test.describe("Acessibilidade (axe, WCAG 2.2 AA)", () => {
  for (const p of [
    "/",
    "/ferramentas",
    "/juntar-pdf",
    "/precos",
    "/blog",
    "/conta",
    "/privacidade",
  ]) {
    test(`sem violações sérias em ${p}`, async ({ page }) => {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(
        serious.map(
          (v) =>
            `${v.id}: ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(" "))
              .join(" | ")}`,
        ),
      ).toEqual([]);
    });
  }
});
