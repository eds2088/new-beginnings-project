/** Declarações mínimas de bibliotecas sem tipos publicados (usadas nas conversões Office/HTML → PDF). */
declare module "pdfmake/build/pdfmake" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- API dinâmica do pdfmake
  const pdfMake: any;
  export default pdfMake;
}

declare module "html-to-pdfmake" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- árvore de conteúdo do pdfmake
  function htmlToPdfmake(html: string, options?: Record<string, unknown>): any;
  export default htmlToPdfmake;
}

/** jsdom (só nos testes em Node, para o html-to-pdfmake e o DOMPurify). */
declare module "jsdom" {
  export class JSDOM {
    constructor(html?: string, options?: Record<string, unknown>);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- window do JSDOM
    readonly window: any;
  }
}
