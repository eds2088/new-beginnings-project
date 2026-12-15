import { describe, expect, it } from "vitest";
import { canonicalRedirect, securityHeaders } from "./middleware";
import { BRAND } from "@/config/brand";

const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });

describe("domínio canônico", () => {
  it("redireciona .com e www para o .com.br com 301 preservando caminho e query", () => {
    for (const host of [
      BRAND.secondaryDomain,
      `www.${BRAND.secondaryDomain}`,
      `www.${BRAND.primaryDomain}`,
    ]) {
      const r = canonicalRedirect(req(`https://${host}/comprimir-pdf?x=1`));
      expect(r?.status).toBe(301);
      expect(r?.headers.get("location")).toBe(`https://${BRAND.primaryDomain}/comprimir-pdf?x=1`);
    }
  });
  it("não redireciona o domínio principal, localhost nem quando desativado", () => {
    expect(canonicalRedirect(req(`https://${BRAND.primaryDomain}/`))).toBeNull();
    expect(canonicalRedirect(req("http://localhost:8080/"))).toBeNull();
    expect(canonicalRedirect(req("http://127.0.0.1:8080/"))).toBeNull();
    expect(
      canonicalRedirect(req(`https://${BRAND.secondaryDomain}/`), { disabled: true }),
    ).toBeNull();
  });
  it("respeita x-forwarded-host", () => {
    const r = canonicalRedirect(
      req("http://interno/", { "x-forwarded-host": BRAND.secondaryDomain }),
    );
    expect(r?.status).toBe(301);
  });
});

describe("cabeçalhos de segurança", () => {
  it("define proteções básicas e CSP report-only com wasm-unsafe-eval", () => {
    const h = new Headers();
    securityHeaders(h, true);
    expect(h.get("X-Content-Type-Options")).toBe("nosniff");
    expect(h.get("Strict-Transport-Security")).toContain("max-age");
    expect(h.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(h.get("Content-Security-Policy-Report-Only")).toContain("'wasm-unsafe-eval'");
  });
});
