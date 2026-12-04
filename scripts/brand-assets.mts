/**
 * Gera os arquivos visuais da marca a partir de src/config/brand.ts:
 *   public/brand/favicon.svg, icon-192.png, logo-512.png, icon-maskable-512.png,
 *   apple-touch-icon.png, og-default.png (1200x630), logo-horizontal.svg, public/favicon.ico
 * Uso: node --experimental-strip-types scripts/brand-assets.mts
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { BRAND } from "../src/config/brand.ts";
import { chromium } from "playwright";

const C = BRAND.colors;
const OUT = new URL("../public/brand/", import.meta.url);
mkdirSync(OUT, { recursive: true });

export function markSvg(size = 64, rounded = true): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
  <rect x="${rounded ? 2 : 0}" y="${rounded ? 2 : 0}" width="${rounded ? 60 : 64}" height="${rounded ? 60 : 64}" rx="${rounded ? 17 : 0}" fill="${C.primary}"/>
  <path d="M21 12h16.5L48 22.5V48a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" fill="#FFFFFF"/>
  <path d="M37.5 12v6.5a4 4 0 0 0 4 4H48z" fill="${C.accent}"/>
  <g fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 36h16"/><path d="M34 29.5l6.5 6.5-6.5 6.5"/>
  </g>
</svg>`;
}

const fontCss = (() => {
  const b64 = readFileSync(
    new URL(
      "../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
      import.meta.url,
    ),
  ).toString("base64");
  const inter = readFileSync(
    new URL(
      "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
      import.meta.url,
    ),
  ).toString("base64");
  return `@font-face{font-family:B;src:url(data:font/woff2;base64,${b64}) format('woff2');font-weight:200 800}
@font-face{font-family:I;src:url(data:font/woff2;base64,${inter}) format('woff2');font-weight:100 900}`;
})();

const wordmark = (px: number) =>
  `<span style="font-family:B;font-weight:800;font-size:${px}px;letter-spacing:-0.02em;color:${C.ink}">${BRAND.wordmark.lead}<span style="color:${C.primary}">${BRAND.wordmark.tail}</span></span>`;

const pages: { file: string; w: number; h: number; html: string }[] = [
  { file: "icon-192.png", w: 192, h: 192, html: markSvg(192) },
  { file: "logo-512.png", w: 512, h: 512, html: markSvg(512) },
  { file: "apple-touch-icon.png", w: 180, h: 180, html: markSvg(180, false) },
  { file: "favicon-32.png", w: 32, h: 32, html: markSvg(32) },
  {
    file: "icon-maskable-512.png",
    w: 512,
    h: 512,
    html: `<div style="width:512px;height:512px;background:${C.primary};display:flex;align-items:center;justify-content:center">${markSvg(360, false).replace(`fill="${C.primary}"`, `fill="${C.primary}"`)}</div>`,
  },
  {
    file: "og-default.png",
    w: 1200,
    h: 630,
    html: `<div style="width:1200px;height:630px;box-sizing:border-box;padding:72px 80px;background:linear-gradient(135deg,#EEF7F2 0%,${C.paper} 55%,#FFF4D6 100%);display:flex;flex-direction:column;justify-content:space-between;font-family:I">
      <div style="display:flex;align-items:center;gap:20px">${markSvg(84)}${wordmark(64)}</div>
      <div>
        <div style="font-family:B;font-weight:800;font-size:84px;line-height:1.02;color:${C.ink};letter-spacing:-0.03em"><span style="color:${C.primary}">Bora</span> resolver seu PDF.</div>
        <div style="margin-top:22px;font-size:34px;color:#4A5568">Juntar, comprimir, converter, assinar e OCR — grátis, em português e no seu aparelho.</div>
      </div>
      <div style="display:flex;gap:14px;font-size:24px;color:${C.ink}">
        ${["Sem cadastro", "Maioria das ferramentas sem upload", `${BRAND.primaryDomain}`].map((t) => `<span style="background:#fff;border:2px solid #E3E8E0;border-radius:999px;padding:10px 22px">${t}</span>`).join("")}
      </div>
    </div>`,
  },
];

writeFileSync(new URL("favicon.svg", OUT), markSvg(64));
writeFileSync(
  new URL("logo-horizontal.svg", OUT),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 64" width="330" height="64">${markSvg(64).replace(/^<svg[^>]*>|<\/svg>$/g, "")}<text x="76" y="44" font-family="Bricolage Grotesque, Inter, sans-serif" font-weight="800" font-size="38" letter-spacing="-0.5" fill="${C.ink}">${BRAND.wordmark.lead}<tspan fill="${C.primary}">${BRAND.wordmark.tail}</tspan></text></svg>`,
);

const browser = await chromium.launch();
for (const p of pages) {
  const page = await browser.newPage({
    viewport: { width: p.w, height: p.h },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<!doctype html><html><head><style>${fontCss}html,body{margin:0;background:transparent}</style></head><body>${p.html}</body></html>`,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: new URL(p.file, OUT).pathname,
    omitBackground: !p.file.startsWith("og"),
  });
  await page.close();
}
await browser.close();

// favicon.ico com PNG 32x32 embutido (formato ICO aceita PNG)
const png = readFileSync(new URL("favicon-32.png", OUT));
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6);
header.writeUInt8(32, 7);
header.writeUInt8(0, 8);
header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
writeFileSync(new URL("../favicon.ico", OUT), Buffer.concat([header, png]));
console.log("brand assets ok");
