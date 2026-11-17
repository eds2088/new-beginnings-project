/**
 * Fonte única da identidade da marca.
 *
 * Trocar o nome/domínio da marca deve exigir alterar APENAS este arquivo
 * (e os arquivos de logotipo em public/brand, gerados por scripts/brand-assets.mjs).
 *
 * IMPORTANTE: a disponibilidade dos domínios abaixo NÃO pôde ser verificada
 * a partir do ambiente de desenvolvimento (registro.br e RDAP bloqueados pela rede).
 * Veja MARCA_E_DOMINIOS.md e rode `node scripts/check-domains.mjs` antes de registrar.
 */
export const BRAND = {
  /** Nome exibido. */
  name: "MolezaPDF",
  /** Partes do wordmark (para colorir separadamente no logotipo). */
  wordmark: { lead: "moleza", tail: "pdf" },
  /** Nome curto (PWA, ícone). */
  shortName: "Moleza",
  /** Slogan principal. */
  tagline: "PDF é moleza.",
  /** Proposta de valor curta usada em metadados. */
  pitch:
    "Ferramentas de PDF grátis e em português: junte, divida, comprima, converta, assine e faça OCR — a maioria direto no seu navegador, sem enviar seus arquivos.",
  /** Domínio principal (Brasil) e complementar. Sem protocolo. */
  primaryDomain: "molezapdf.com.br",
  secondaryDomain: "molezapdf.com",
  /** E-mails de contato (precisam ser criados no provedor de e-mail antes do lançamento). */
  emails: {
    contact: "contato@molezapdf.com.br",
    privacy: "privacidade@molezapdf.com.br",
    billing: "financeiro@molezapdf.com.br",
  },
  /** Perfis sociais — deixe vazio até que existam de fato. */
  social: {
    instagram: "",
    x: "",
    tiktok: "",
    youtube: "",
    linkedin: "",
  } as Record<string, string>,
  /** Razão social/CNPJ — preencher antes de cobrar (exigido no rodapé e nos termos). */
  legal: {
    companyName: "",
    cnpj: "",
    city: "",
  },
  colors: {
    /** Verde-mata: cor primária (botões, links). */
    primary: "#0B7A55",
    /** Amarelo-ipê: destaque. */
    accent: "#FFC23A",
    /** Azul-noite: textos/fundos escuros. */
    ink: "#0F1B2D",
    /** Coral: alertas e o "PDF" no símbolo. */
    coral: "#F2545B",
    paper: "#FFFDF7",
  },
} as const;

export type Brand = typeof BRAND;
