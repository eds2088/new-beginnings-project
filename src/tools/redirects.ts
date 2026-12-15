/**
 * Redirecionamentos 301 de URLs antigas (PDF Agora) e de sinônimos para a URL canônica.
 * Evita conteúdo duplicado (uma única página por intenção de busca).
 */
export const TOOL_REDIRECTS: Record<string, string> = {
  // URLs do site antigo (PDF Agora)
  "converter-pdf": "pdf-para-word",
  "resumir-documento": "resumir-pdf",
  "extrair-dados": "extrair-dados-pdf",
  // sinônimos
  "png-para-pdf": "jpg-para-pdf",
  "imagem-para-pdf": "jpg-para-pdf",
  "foto-para-pdf": "jpg-para-pdf",
  "pdf-para-png": "pdf-para-jpg",
  "pdf-para-imagem": "pdf-para-jpg",
  "unir-pdf": "juntar-pdf",
  "mesclar-pdf": "juntar-pdf",
  "separar-pdf": "dividir-pdf",
  "compactar-pdf": "comprimir-pdf",
  "reduzir-pdf": "comprimir-pdf",
  "rotacionar-pdf": "girar-pdf",
  "pdf-para-docx": "pdf-para-word",
  "docx-para-pdf": "word-para-pdf",
  "pdf-para-ppt": "pdf-para-powerpoint",
  "ppt-para-pdf": "powerpoint-para-pdf",
  "pdf-para-xlsx": "pdf-para-excel",
  "senha-pdf": "proteger-pdf",
  "remover-senha-pdf": "desbloquear-pdf",
  "tarjar-pdf": "ocultar-dados",
  "chat-pdf": "conversar-com-pdf",
};
