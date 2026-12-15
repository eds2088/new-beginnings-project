#!/usr/bin/env node
/**
 * Verifica a disponibilidade de NOME.com.br (Registro.br) e NOME.com (RDAP da Verisign)
 * para cada candidato de marca. Rode no SEU computador (o ambiente de desenvolvimento
 * usado na construção do projeto não tinha acesso de rede a esses serviços):
 *
 *   node scripts/check-domains.mjs                 # candidatos padrão
 *   node scripts/check-domains.mjs borapdf molezapdf
 *
 * Interpretação:
 *   .com    → RDAP HTTP 404 = não registrado; 200 = registrado.
 *   .com.br → API de disponibilidade do Registro.br: status 0 = disponível;
 *             qualquer outro status = indisponível/reservado (ver campo "reason").
 * Sempre confirme no site oficial antes de comprar: https://registro.br e um registrador .com.
 */
const DEFAULT = [
  "borapdf",
  "molezapdf",
  "ligeiropdf",
  "pdfzinho",
  "joinhapdf",
  "uaipdf",
  "oxepdf",
  "papumpdf",
  "sussapdf",
  "belezapdf",
  "pdfeito",
  "pdfnamao",
  "jeitopdf",
  "amopdf",
  "pdfarretado",
  "meupdf",
  "barbadapdf",
  "cafezinhopdf",
  "prontinhopdf",
  "tranquilopdf",
  "xodopdf",
  "tchepdf",
  "massapdf",
  "amomuitopdf",
];
const names = (process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT).map((n) =>
  n.toLowerCase(),
);
const now = new Date().toISOString();

async function checkCom(name) {
  const url = `https://rdap.verisign.com/com/v1/domain/${name}.com`;
  try {
    const r = await fetch(url, { headers: { accept: "application/rdap+json" } });
    if (r.status === 404) return { status: "disponível", source: url, http: 404 };
    if (r.ok) {
      const j = await r.json();
      const created = (j.events || []).find((e) => e.eventAction === "registration")?.eventDate;
      return { status: "registrado", source: url, http: r.status, created };
    }
    return { status: `indeterminado (HTTP ${r.status})`, source: url, http: r.status };
  } catch (e) {
    return { status: `erro: ${e.message}`, source: url };
  }
}

async function checkComBr(name) {
  const url = `https://registro.br/v2/ajax/avail/raw/${name}.com.br`;
  try {
    const r = await fetch(url, { headers: { accept: "application/json" } });
    if (!r.ok) return { status: `indeterminado (HTTP ${r.status})`, source: url, http: r.status };
    const j = await r.json();
    return { status: j.status === 0 ? "disponível" : "indisponível", source: url, raw: j };
  } catch (e) {
    return { status: `erro: ${e.message}`, source: url };
  }
}

const rows = [];
for (const n of names) {
  const [com, br] = await Promise.all([checkCom(n), checkComBr(n)]);
  rows.push({
    nome: n,
    ".com.br": br.status,
    ".com": com.status,
    ambos_livres: br.status === "disponível" && com.status === "disponível" ? "SIM" : "não",
  });
  process.stderr.write(`${n}: .com.br=${br.status} | .com=${com.status}\n`);
  await new Promise((r) => setTimeout(r, 400)); // gentileza com os serviços
}
console.log(`\nVerificação em ${now}`);
console.table(rows);
