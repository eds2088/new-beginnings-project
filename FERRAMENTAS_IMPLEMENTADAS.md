# Ferramentas implementadas

Situação real de cada uma das **39 ferramentas** em 24/11/2026. Cada uma tem página própria (`/<id>`), módulo (`src/tools/impl/<id>.tsx`), conteúdo de SEO com limitações (`src/tools/content/<id>.ts`) e, quando aplicável, motor testável em `src/engine/`.

**Legenda:**
- ✅ **Implementado e validado:** testes unitários do motor mais testes E2E (Playwright) que **baixam e inspecionam o arquivo gerado**: texto, número de páginas, rotação, criptografia, entradas de ZIP e XML de DOCX/XLSX/PPTX. Inclui arquivo inválido, arquivo vazio, PDF protegido, documentos grandes e nomes acentuados.
- 🔌 **Dependente de serviço externo:** código completo, mas o funcionamento real depende de credenciais ou serviço ainda não ativados. Enquanto isso, a página mostra um aviso honesto, sem resultado simulado.

> A **revisão independente** por um segundo agente foi cortada pelo limite semanal de uso na maioria dos grupos. A validação vem dos testes de cada grupo e da suíte final (`TESTES_E_RESULTADOS.md`).

## Resumo

| Ferramenta | Categoria | Onde processa | Situação |
|---|---|---|---|
| [Juntar PDF](/juntar-pdf) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Dividir PDF](/dividir-pdf) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Extrair páginas](/extrair-paginas) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Remover páginas](/remover-paginas) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Organizar PDF](/organizar-pdf) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Girar PDF](/girar-pdf) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Numerar páginas](/numerar-paginas) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Marca d'água](/marca-dagua) | Organizar | Local (navegador) | ✅ Implementado e validado |
| [Comprimir PDF](/comprimir-pdf) | Otimizar | Local (navegador) | ✅ Implementado e validado |
| [Reparar PDF](/reparar-pdf) | Otimizar | Local (navegador) | ✅ Implementado e validado |
| [PDF para Word](/pdf-para-word) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [Word para PDF](/word-para-pdf) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [PDF para Excel](/pdf-para-excel) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [Excel para PDF](/excel-para-pdf) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [PDF para PowerPoint](/pdf-para-powerpoint) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [PowerPoint para PDF](/powerpoint-para-pdf) | Converter | Servidor | 🔌 Depende de serviço de conversão (Gotenberg, ConvertAPI ou CloudConvert). Sem ele, a página mostra o aviso de ativação (validado em E2E). |
| [PDF para JPG](/pdf-para-jpg) | Converter | Local (navegador) | ✅ Implementado e validado |
| [JPG para PDF](/jpg-para-pdf) | Converter | Local (navegador) | ✅ Implementado e validado |
| [HTML para PDF](/html-para-pdf) | Converter | Local + alta fidelidade opcional (servidor) | ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo. |
| [Texto para PDF](/texto-para-pdf) | Converter | Local (navegador) | ✅ Implementado e validado |
| [PDF para texto](/pdf-para-texto) | Converter | Local (navegador) | ✅ Implementado e validado |
| [Extrair imagens](/extrair-imagens) | Converter | Local (navegador) | ✅ Implementado e validado |
| [Editar PDF](/editar-pdf) | Editar e assinar | Local (navegador) | ✅ Implementado e validado |
| [Assinar PDF](/assinar-pdf) | Editar e assinar | Local (navegador) | ✅ Implementado e validado |
| [Preencher formulário](/preencher-formulario) | Editar e assinar | Local (navegador) | ✅ Implementado e validado |
| [Proteger PDF](/proteger-pdf) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [Desbloquear PDF](/desbloquear-pdf) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [Ocultar dados (tarjar)](/ocultar-dados) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [Remover metadados](/remover-metadados) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [Verificar PDF](/verificar-pdf) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [Comparar PDF](/comparar-pdf) | Segurança | Local (navegador) | ✅ Implementado e validado |
| [OCR em PDF](/ocr-pdf) | OCR | Local (navegador) | ✅ Implementado e validado |
| [OCR de imagem](/ocr-imagem) | OCR | Local (navegador) | ✅ Implementado e validado |
| [Resumir PDF com IA](/resumir-pdf) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |
| [Conversar com PDF](/conversar-com-pdf) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |
| [Extrair dados com IA](/extrair-dados-pdf) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |
| [Traduzir PDF](/traduzir-pdf) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |
| [Reescrever texto](/reescrever-texto) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |
| [Analisar documento](/analisar-documento) | Inteligência artificial | IA (servidor) | 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado. |

**Totais:** 32 ferramentas validadas, 6 de IA dependentes de provedor e 1 (PowerPoint para PDF) dependente de serviço de conversão.

## Organizar
### Juntar PDF (`/juntar-pdf`)

Combine vários PDFs em um único arquivo, na ordem que você quiser.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Junta vários PDFs na ordem escolhida (arrastar ou setas), com marcadores opcionais por arquivo e página em branco para impressão frente e verso. 4 testes unitários e 3 E2E (ordem e texto conferidos no arquivo baixado; arquivo inválido rejeitado; encadeamento).
### Dividir PDF (`/dividir-pdf`)

Separe um PDF por intervalos, a cada N páginas ou página por página.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Uses OptionChoices with 4 modes: 'Por intervalos' ("1-3, 4-8, 9-" gives one file per group; also accepts '3 a 2' and '9-fim'), 'A cada N páginas', 'Cada página em um arquivo' and 'Ao meio'. Shows the page count (files[0].pageCount, or pdf.js if that is missing) and a live preview of the files that will be created. Validation covers an empty range, a page that does not exist, N >= total, a 1-page file and a password-protected file. Output names look like '<base>-paginas-1-3.pdf' or '<base>-pagina-5.pdf'; several outputs can be downloaded as a ZIP. Warns about overlapping groups and pages left out. E2E checks the ZIP entry names and the text of every page.
### Extrair páginas (`/extrair-paginas`)

Escolha páginas visualmente e salve só elas em um novo PDF.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Options component built on PagePicker: PageGrid thumbnails you can tap (Shift+click selects a range), a range box kept in sync with formatPageList, and buttons Selecionar todas / Ímpares / Pares / Limpar. Toggle 'Salvar cada página selecionada em um arquivo separado' gives one PDF per page (ZIP). The selection is tied to the file id and reset when the file changes. Page size and orientation are kept. Password-protected PDFs show a notice and are not processed. Validated by E2E on desktop and mobile.
### Remover páginas (`/remover-paginas`)

Apague páginas em branco, repetidas ou desnecessárias do PDF.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** PagePicker with selectionTone='remove' plus range text and Ímpares / Pares / Inverter seleção / Limpar. A live summary shows 'X para remover · Y ficam'; an alert appears and validation blocks the run when every page is marked (the engine also refuses). Result stats: Removidas, Restantes, Páginas removidas, Tamanho. Output named '<base>-sem-paginas-2_4.pdf'. In this run I added an E2E test for a password-protected PDF.
### Organizar PDF (`/organizar-pdf`)

Reordene, gire, duplique, exclua e insira páginas arrastando miniaturas.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Workspace with OrganizerGrid (dnd-kit; mouse drag and touch long-press of about 250 ms) showing every page of up to 10 PDFs, with a letter badge for each source file. Each page has visible move-left/right buttons (44 px) and a ⋮ menu: girar esquerda/direita, duplicar, inserir página em branco depois, excluir. Also: multi-select (Shift for a range), a bulk bar (girar/duplicar/excluir), Selecionar todas, Branco no início, removing a whole source file, 'Adicionar outro PDF' (toInputFile plus setFiles, password detection, max 10), and undo with a history of 50 steps (button, Ctrl+Z, and in this run a sticky undo button for phones). 'Salvar PDF' calls buildDocument and then complete() with stats (Páginas/Giradas/Excluídas/Duplicadas/Em branco inseridas) and a warning when nothing changed. Password-protected files are left out with a notice. In this run I also made the bulk bar fit on one line at 320 px and added an E2E test for 320 px layout (no horizontal scroll, touch targets ≥ 44 px).
### Girar PDF (`/girar-pdf`)

Gire todas as páginas ou só as que estão de lado ou de cabeça para baixo.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch tool via runEach. Angle choice: 90° horário, 180°, 90° anti-horário. Scope: todas, só retrato, só paisagem, or specific pages by range. The engine adds to the existing /Rotate (including /Rotate inherited from the Pages node) and normalizes to 0/90/180/270. With a single file there is a preview grid (PageThumb with the rotation applied): tapping a thumbnail adds 90° clockwise, a ↺ button turns it counter-clockwise, and 'Desfazer ajustes por página' clears these per-page changes. Clear error when no page matches the choice; per-file warning in a batch. It uses its own preview grid instead of PageGrid so that pages turned 90° get padding and are not cropped.
### Numerar páginas (`/numerar-paginas`)

Adicione números de página e cabeçalho/rodapé com posição e formato à sua escolha.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch tool via runEach. It has 6 positions (top or footer, each left, center or right) on a clickable PositionPad diagram that shows a live sample. Formats: 1, 1 de 12, 1/12, Página 1, Página 1 de 12, and a custom template with {n}/{total}. Also: startAt, skip first page, page range, font size, margin in cm and color. It uses Helvetica when the text fits WinAnsi and Roboto otherwise. Stamps sit upright and in the right place on pages with /Rotate 90/180/270 and offset MediaBox/CropBox (unit tests and E2E check this). Encrypted PDFs get a clear error. Output: <name>-numerado.pdf, or a ZIP for several files.
### Marca d'água (`/marca-dagua`)

Carimbe texto ou imagem em todas as páginas, com transparência e rotação.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch tool. Text or image (labelled input accept=image/png,image/jpeg inside Options; other formats are turned into PNG on canvas). Options: text presets, font size, bold, color, opacity (one ExtGState per page), tilt 0/45/-45/90, center/tiled/4 corners, image width as % of the page, page range. Live A4 preview. EXIF orientation of JPG logos is respected without recompressing. Rotated pages and offset boxes are tested. It warns when the text is clipped at the page edges.

## Otimizar
### Comprimir PDF (`/comprimir-pdf`)

Reduza o tamanho do PDF para enviar por WhatsApp, e-mail ou portais com limite de tamanho.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** I kept the engine from the interrupted run (src/engine/compress.ts) and fixed it. It uses an injectable ImageCodec and PageRasterizer. It recompresses DCT and Flate 8-bpc Gray/RGB/ICCBased(N=1|3) images and skips images with SMask/Mask, Indexed, CMYK, JPX, JBIG2, CCITT, tiny images and oversized images. A stream is replaced only when the new one is at least 5% smaller. After that it applies object streams and qpdf optimizeStructure. Levels are Leve, Recomendado, Forte and Extremo (pages rasterized at 100 DPI, with a clear warning). The size-target mode offers 1, 2, 5, 10 and 25 MB and reports honestly when the target is not reached. If the result is not smaller, the original is returned with the 'já estava otimizado' warning. Integrity is checked by reloading the result and comparing the page count. Fixes this session: (1) Extremo was broken in the browser because pdf.js v6 has no doc.destroy(); I changed it to doc.loadingTask.destroy(). (2) An error from a whole step is now reported as 'não foi possível comprimir' instead of 'arquivo inconsistente'. (3) Finished the incomplete 'meta impossível' E2E. (4) Added an E2E for Leve. (5) Made the accented-filename assertions depend on the locale. Measured results: an image-heavy PDF shrinks by more than 30% at Recomendado, Extremo output is under 30% of the original, and a text-only PDF comes back byte-identical.
### Reparar PDF (`/reparar-pdf`)

Tente recuperar PDFs corrompidos ou que não abrem, reconstruindo a estrutura interna.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** New impl and content on top of the existing engine/repair.ts (repairDocument). Batch output is <nome>-reparado.pdf with a note on page count and method. Stats show recovered pages and the method. If the file had no problem, it says so honestly. Every result carries a warning that lost content cannot be recreated. Errors are friendly: unrecoverable files suggest using another copy, and encrypted files point to Desbloquear PDF. The E2E tests cover shifted xref offsets plus a bad startxref, a file with no xref and truncated, an intact file, an unrecoverable file with no fake result, and a batch ZIP. Each check reads the text of the repaired pages with pdf.js.

## Converter
### PDF para Word (`/pdf-para-word`)

Transforme PDF em documento Word (DOCX) editável.

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** Local conversion via src/engine/pdf2docx.ts (kept from the interrupted run, fixed): pdf.js layout with real font names (fontExtraProperties + getOperatorList + commonObjs) -> lines -> paragraphs (vertical gaps/indent), Heading1/2/3 by font size vs body median, bold/italic runs, real Word bullet lists, alignment, page size/orientation/margins, page breaks. Fixed a hardcoded brand string (now BRAND.name) and added a 'pageBreaks' option (switch 'Começar cada página do PDF numa nova página do Word'). PDFs with no text throw a friendly scanned-PDF error that suggests 'OCR em PDF'; PDFs with very little text get a warning. Batch output goes into a ZIP. The server option 'Alta fidelidade (servidor)' only appears when caps.office is true. E2E confirmed it is hidden in dev. Unit tests and E2E check word/document.xml (Heading styles, bold/italic runs, numPr bullets, pageBreakBefore, accented text) and mammoth parsing.
### Word para PDF (`/word-para-pdf`)

Converta documentos DOCX em PDF prontos para enviar ou imprimir.

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** Local .docx path: mammoth (style map for Title/Heading 1-6 in English and Portuguese names, Quote, underline/strike, page breaks via br[type='page'], paragraph alignment encoded through transformDocument) -> DOMPurify -> html-to-pdfmake -> pdfmake 0.3, using Roboto loaded from absolute URLs under /vendor/fonts. URL access is restricted to that folder and fonts are cached. Options: A4/Carta; margins Normais/Estreitas/ABNT (3 cm top/left, 2 cm bottom/right); base font size 9-16; page numbers off, in the footer, or top-right (ABNT position). Output text is real and selectable; the output name is <input base>.pdf. Embedded PNG/JPEG images are kept; GIF/BMP/WEBP are converted to PNG on a canvas; EMF/WMF are dropped with a warning. .doc and .odt are blocked by validate() with a 'save as .docx' explanation unless caps.office is on, in which case they go through serverConvert. When caps.office is on, an extra 'Alta fidelidade (servidor)' choice appears for .docx. The server path is not exercised, because caps.office is false in dev. Covered by E2E (5 tests) and unit tests.
### PDF para Excel (`/pdf-para-excel`)

Extraia tabelas do PDF para uma planilha Excel (XLSX).

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** New engine src/engine/pdf2xlsx.ts. Each line is split into segments at gaps of about 1 em. Columns come from x ranges left empty in every line that has 2+ segments (with a tolerance for stray lines), which handles both left- and right-aligned columns. Wrapped descriptions are merged into one cell when the line spacing is tighter than the row pitch. The header row is detected and made bold, and PDF bold is kept. Column widths are auto-sized and the header row is frozen. Options, all real and tested: 'Converter números' (Brazilian 1.234,56 / R$ / US$ / -R$ / R$ - / trailing minus / (x) / %, with Excel numFmt; CPF, CEP, phone, leading-zero codes and long codes stay text), 'Converter datas' (dd/mm/aaaa and dd/mm/aa become real UTC dates with dd/mm/yyyy format), 'Todas as páginas em uma só planilha' (joint column detection; repeated headers kept bold). Otherwise there is one sheet per page with valid unique sheet names. The xlsx is written with exceljs, and tests read it back with exceljs to check values and types. Server option hidden unless caps.office.
### Excel para PDF (`/excel-para-pdf`)

Converta planilhas XLSX em PDF, uma aba por seção.

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** exceljs reads every sheet. There is a per-file sheet picker with switches; hidden sheets start unchecked. Values are formatted from numFmt in Brazilian style: R$ / [$R$-416] currency, percentages, thousands separators, scientific notation, literal-only sections such as zero shown as '-', dates as dd/mm/aaaa (with time, month name, or time-only variants), booleans as VERDADEIRO/FALSO, cached formula results, rich text, hyperlinks and errors. Hidden rows and columns are skipped and empty edge rows/columns are trimmed. A print area set in the sheet is respected. Merged cells become colSpan/rowSpan, recomputed when a hidden row or column falls inside them. Bold, italic, text colour, solid fill and alignment are kept. Options: orientation Automática (landscape per sheet only when the table is too wide), Retrato or Paisagem; A4/Carta; Normais/Estreitas margins (the Excel values); font size 6-12; 'Ajustar à largura da página' (on: shrinks the font down to 4 pt; off: splits columns into blocks on following pages labelled 'colunas G–L (continuação)'); header row (bold, filled, repeated on each page); grid lines; sheet name as heading; a page break between sheets; 'x de y' footer. The limit is 60,000 cells across the chosen sheets. .xls/.ods go through the server only, and the server high-fidelity choice appears when caps.office is on. Covered by E2E (4 tests) and unit tests (31).
### PDF para PowerPoint (`/pdf-para-powerpoint`)

Transforme cada página do PDF em um slide de PowerPoint (PPTX).

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** New engine src/engine/pdf2pptx.ts (pptxgenjs, isomorphic) plus browser rendering in src/lib/pdf-office.ts. Each page is rendered as a JPEG (150 or 200 DPI, maxPixels 9M, canvas released after each page). Slide size = the most common page size in inches, clamped to PowerPoint's 1-56 in limits. Pages of other sizes are fitted and centered without distortion. Page text goes into the slide notes (optional switch) and the image gets alt text. The UI says clearly that slide text is not editable. Scanned PDFs still convert, with a warning that the notes are empty. E2E unzips the pptx and checks the slide XML count, media count, sldSz, JPEG pixel size (1240x1754 at 150 DPI, 2245 wide at 200 DPI) and notes text. Server option hidden unless caps.office.
### PowerPoint para PDF (`/powerpoint-para-pdf`)

Converta apresentações PPTX em PDF preservando o layout dos slides.

- **Situação:** 🔌 Depende de serviço de conversão (Gotenberg, ConvertAPI ou CloudConvert). Sem ele, a página mostra o aviso de ativação (validado em E2E).
- **Detalhes:** Server-mode module: run() calls serverConvert(file,'pdf') through convertOnServer with runEach. With caps.office false (as in dev), ToolWorkspace shows the ActivationNotice. The E2E test checks the activation-notice testid and text, that there is no file input and no run button, and that the content explains the server dependency and alternatives (PowerPoint 'Salvar como PDF', Google Apresentações, LibreOffice 'Exportar como PDF'). The real server conversion is not exercised because no converter is configured.
### PDF para JPG (`/pdf-para-jpg`)

Converta páginas do PDF em imagens JPG ou PNG de alta qualidade.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch up to 10 PDFs. Output format is JPG or PNG; ?formato=png preselects PNG through a defaultOptions getter. Resolution can be 72, 150 or 300 DPI. A JPG quality slider (50-100) is shown. You can convert all pages or a range (parsePageList), with inline errors and errors from validate. Pages are rendered one at a time with renderPage, encoded with canvasToBlob, then releaseCanvas is called. The real DPI is written to the image metadata (PNG pHYs, JPEG JFIF). Output names are <base>-pagina-01.jpg. Canvas size is capped (16.7 MP on touch devices, 40 MP otherwise); if a page is reduced you get an honest warning showing the DPI actually used. E2E checks: the number of images in the ZIP, pixel size against DPI x page size by parsing PNG IHDR / JPEG SOF, DPI metadata, the PNG preset from the URL, page ranges, batch naming, a real JPG quality effect (DQT table and file size), an invalid range, and a password-protected PDF.
### JPG para PDF (`/jpg-para-pdf`)

Junte fotos e imagens (JPG, PNG, WEBP) em um PDF, com tamanho de página e margens.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Takes JPG/PNG/WEBP/GIF/BMP, up to 100, in the order of the sortable FileList. Options: A4/Carta/Ajustar à imagem, automatic/portrait/landscape, no/small/large margin, one PDF or one PDF per image (ZIP), and reduce phone photos (longest side 2000 px, JPEG q0.85, PNG stays PNG). JPEG bytes are embedded without recompression, with EXIF removed. The EXIF Orientation tag is read by our own parser (src/engine/exif.ts, unit tested) and applied as a draw transform. PNG goes in via embedPng and keeps transparency. WEBP/GIF/BMP go through canvas. Corrupt images give an error that names the file.
### HTML para PDF (`/html-para-pdf`)

Converta arquivos ou código HTML em PDF com texto selecionável.

- **Situação:** ✅ Implementado e validado (modo local). Alta fidelidade: 🔌 depende de serviço externo.
- **Detalhes:** Input is .html files and/or HTML pasted into OptionTextarea; each source becomes its own PDF and several come back as a ZIP. DOMPurify uses the html profile and removes script, style, link, iframe, object, embed, form fields, on* attributes and javascript: links. Removed items are counted and reported as honest warnings ('Nada foi executado'). Images are kept only as embedded data: PNG/JPEG; GIF/WEBP/BMP are converted to PNG; remote and relative images are removed without any network request, with a warning that explains privacy and CORS. Relative links are stripped. CSS page-break-before/after and break-before/after create page breaks. The PDF title comes from <title>. Options: A4/Carta, portrait/landscape, Normais/Estreitas/ABNT margins, font size, page numbering. 'Converter URL de site' is always shown as a disabled, labelled input with an explanation, because no URL-conversion endpoint exists (see sharedChangeRequests). The XSS E2E test confirms that <script>, onerror, onclick and javascript: payloads do not run in the page (window.__xss stays undefined, the title is unchanged), do not appear in the PDF text, and that no request reaches the remote image host. Covered by E2E (4 tests) and unit tests.
### Texto para PDF (`/texto-para-pdf`)

Transforme arquivos .txt ou texto colado em um PDF formatado.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** minFiles 0: takes .txt files (one PDF each, ZIP when there are several) and/or pasted text (OptionTextarea, saved as texto.pdf). .txt decoding: UTF-8 (fatal), with UTF-16 by BOM and a windows-1252 fallback for invalid UTF-8; the encoding used is shown on the file. Options: A4/Carta, normal/monospace font, size, line height, margins (narrow, normal, ABNT). Word wrap breaks very long words, expands tabs, keeps blank lines and \f, and adds pages automatically. Roboto is used for Unicode; if monospace was chosen but the text needs Roboto, the user gets a warning. Validation: text or a file is required.
### PDF para texto (`/pdf-para-texto`)

Extraia todo o texto do PDF em um arquivo .txt para copiar e editar.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch up to 20. Options: 'Juntar linhas em parágrafos' or 'Manter as linhas como no PDF', and 'Marcar início de cada página (--- Página N ---)'. Output is a UTF-8 .txt named <base>.txt, and result.text is shown inline (capped at 300k characters on screen, with a warning; the file is always complete). analyzeText detects scanned PDFs or pages and shows an OcrHint card linking to the 'OCR em PDF' tool, and lists pages that have no text. E2E checks: the exact joined-paragraph output with accents, strict UTF-8 decoding, line mode with page markers, a batch ZIP with accented names, and a scanned PDF showing the OCR link that navigates to /ocr-pdf.
### Extrair imagens (`/extrair-imagens`)

Salve todas as imagens incorporadas no PDF em um arquivo ZIP.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Uses the isomorphic engine src/engine/pdf-images.ts, written in the earlier run and now unit-tested. JPEG (DCTDecode) images are copied byte for byte. These are decoded and saved as PNG: Flate or unfiltered images in gray, RGB, CMYK, ICC, Indexed; 1/2/4/8/16 bits; PNG and TIFF predictors; SMask, Mask and Decode arrays. Images inside Form XObjects are found. Duplicates are removed by hash, including across files. Images smaller than 32 px are skipped (you can switch this off). Other encodings (JPX, JBIG2, CCITT, LZW, RunLength...) are decoded through pdf.js (getOperatorList, then paintImageXObject, then page.objs/commonObjs) and exported as PNG. PDFs with only an owner password are opened through qpdf. If no images are found you get a clear message, not an error. Results are individual files, downloadable as a ZIP through the ResultPanel, plus a preview gallery. E2E checks: the original JPG bytes match exactly, a PNG with alpha matches pixel for pixel, a RunLength image decoded through pdf.js has the right pixels, duplicate and tiny counts, the switch to include small images, a text-only PDF, and a single image downloading directly.

## Editar e assinar
### Editar PDF (`/editar-pdf`)

Adicione textos, desenhos, formas, destaques, imagens e datas sobre o PDF.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** New Workspace built on the existing OverlayStage component and the applyOverlay engine. Toolbar: Selecionar, Texto (size, color, bold), Caneta (smoothed freehand, color, width), Marca-texto (freehand or rectangle, translucent with multiply blend), Retângulo, Elipse, Linha, Seta, Corretivo (labeled honestly as covering only), Imagem (PNG/JPG/WEBP; very large images are downscaled), Data (dd/mm/aaaa) and the ✓ and ✗ marks. Before saving you can select, move, resize, recolor, change width or font size, delete, edit text again and undo or redo (buttons plus Ctrl+Z/Y and Delete). Also has zoom (fit width up to 300%), prev/next page buttons and a thumbnail strip with a per-page item count. Objects are stored in visual PDF coordinates, so /Rotate and CropBox are handled on save. touch-action:none is on only while a drawing tool is active. The toolbar is large and scrolls sideways. If the PDF has a password, a notice is shown. When the corretivo is used, the result shows an honest warning. 6 E2E tests inspect the downloaded PDF (text via pdfTexts, pdf.js operator counts for strokes, fills and images, an image with SMask, text position and orientation on a page with /Rotate 90, font size and fill color after editing a text).
### Assinar PDF (`/assinar-pdf`)

Desenhe, digite ou envie sua assinatura e rubrique o documento.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** New SignatureCreator with three modes. Draw: pointer-event pad with smoothing, undo, clear, and blue or black ink. Type: the name in Dancing Script, Great Vibes or Caveat via @fontsource CSS, waiting on document.fonts.load before drawing to canvas. Photo: 'remover fundo branco' with a sensitivity slider and a live preview on a checkerboard. Output is always a trimmed transparent PNG. Workspace: place by tapping or with 'Colocar nesta página', then drag or resize (aspect ratio locked); several signatures allowed. 'Rubricar todas as páginas' uses a smaller copy of the signature or cursive initials at the same relative position on every page; dragging the rubrica on any page moves it on all pages; pages with a full signature can be skipped (default on). Optional date and name centered under each signature. A legal notice in the UI and in the content says this is an assinatura eletrônica simples and points to ICP-Brasil (qualified) or the free Assinatura Eletrônica gov.br service, with no URLs. 3 E2E tests check per-page image XObject counts, SMask transparency, trimmed image size, aspect ratio of the typed signature, and the date and name text found via pdfTexts.
### Preencher formulário (`/preencher-formulario`)

Preencha campos de formulários PDF (AcroForm) e, se quiser, trave as respostas.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Workspace and content already existed from the interrupted run; I reviewed them, kept them and shortened the metaDescription to 159 characters. Reads every AcroForm field type (text, multiline, checkbox, radio, dropdown including editable, option list with multi-select). Label comes from /TU, otherwise the humanized field name. Fields are grouped by page in reading order and prefilled with current values. Read-only and required fields are marked, and a character counter with validation is shown for maxLength. 'Travar respostas (achatar formulário)' uses a more tolerant custom flattener in engine/forms.ts. A PDF without fields shows a friendly message and a handoff button to Editar PDF. XFA and signature fields get honest warnings. 3 new E2E tests check field values in the downloaded PDF with pdf-lib, check that flattening removes the fields and leaves the text in pdfTexts, and check the no-fields path that opens the editor.

## Segurança
### Proteger PDF (`/proteger-pdf`)

Adicione senha com criptografia AES-256 e restrinja impressão e cópia.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Carried over from the interrupted run, reviewed and re-validated. AES-256 through qpdf with literal --user-password=/--owner-password= syntax. Password and confirmation fields use PasswordField (show/hide toggle with aria-pressed, simple strength hint). Optional owner password sits in an 'Avançado' section. Five permission switches each map to a qpdf flag ('comentar' also turns on form filling, as the PDF spec requires). Validation: passwords must match, at least 4 characters, no control characters, owner password must differ. Already-encrypted input is refused with a friendly message, including AES-256 files the first pdf-lib check misses. If permissions are restricted and no owner password is given, a random one is generated so the restrictions actually apply. E2E checks that the output fails in pdf.js with PasswordException without a password, opens with the right password with the same text, applies permission bits, and works for a batch ZIP.
### Desbloquear PDF (`/desbloquear-pdf`)

Remova a senha de um PDF seu, informando a senha correta.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Carried over from the interrupted run and re-validated. Each file is checked with qpdf and shown as 'needs password', 'restrictions only' or 'no protection'. The password is optional: restrictions-only PDFs are unlocked without one, even if a wrong one is typed. A wrong password gives a friendly 'Senha incorreta' error and no file. A missing password on a file that needs one asks for it. Ownership/authorization notice is shown in the UI and the content. E2E covers correct password (text kept, encrypted=false), wrong password, missing password, restrictions-only (empty user password + owner password), and a mixed batch ZIP.
### Ocultar dados (tarjar) (`/ocultar-dados`)

Tarje definitivamente CPF, CNPJ, e-mails, telefones e áreas sensíveis — o conteúdo é removido, não só coberto.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Engine src/engine/redact.ts (pure). The detection, box math, verification and applyRedaction code already existed from the interrupted run. Added this run: fixed e-mail detection for accented local parts and phone false positives inside long digit groups, plus toTextItems (baseline direction from the pdf.js matrix), rectToView (user space to viewport, handles /Rotate and CropBox), clampBox and boxToPixels. Validators: CPF/CNPJ check digits (alphanumeric CNPJ too) and Luhn. Detection covers CPF (option 'apenas CPFs válidos'), CNPJ, e-mail, BR phone (landline/mobile, with or without DDD and +55), CEP, RG (best effort) and card, plus accent-insensitive custom terms. Boxes come from item positions, proportional within the item, with padding, and a match spanning several items gets one box per item. Browser part src/lib/redact-browser.ts: reads text per page, renders boxed pages at 150/200/300 DPI with opaque black boxes (lower pixel cap on touch devices, canvases released), and extracts the output text for verification. Workspace src/tools/impl/ocultar-dados.tsx: pdf.js page viewer with a page strip and per-page badges; draw rectangles with pointer events (mouse always; touch when 'Desenhar tarja' is on, which sets touch-action none); select or remove boxes; auto-detect panel with switches; match list grouped by type with counts, a checkbox per match and a link to its page; clicking a detected box on the page includes or excludes it. Apply: every page with boxes is replaced by an image-only page of the same size; other pages keep their vector content; Info and XMP metadata, attachments, JavaScript, outline and AcroForm are removed, and annotations on redacted pages are dropped; links between kept pages are re-pointed to the new pages. Verification then re-reads the output with pdf.js; if any redacted value remains or a redacted page still has text, it fails loudly with no download. On success the result shows 'Verificado: ...'. Encrypted input (including AES-256 the pdf-lib check misses) shows an unlock notice with a link.
### Remover metadados (`/remover-metadados`)

Veja e apague autor, software, datas e outras informações ocultas do PDF.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** New engine src/engine/metadata.ts with readMetadata, describeInfo, stripMetadata and remainingMetadata. It always removes the trailer Info (and deletes its object), every /Metadata (XMP) stream in any object, PieceInfo and LastModified. Loading uses updateMetadata:false, so pdf-lib does not write a new Producer or ModDate. The file is rewritten by qpdf so orphan objects from older incremental revisions are dropped, and the result is checked by page count. Optional switches remove attachments (EmbeddedFiles, AF, FileAttachment annotations), JavaScript (Names/JavaScript, AA, JS actions in A/OpenAction/Next), comments (markup annotations, keeping Link and Widget) and bookmarks. Photo EXIF removal is on by default and strips APP1 from DCT streams with no recompression. The Options panel shows the current metadata of the first file. Unit and E2E tests scan every object, including orphans and object streams, after decompression, so the absence checks are real.
### Verificar PDF (`/verificar-pdf`)

Inspecione propriedades, fontes, formulários, senha e a integridade estrutural do PDF.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** New engine src/engine/inspect.ts with inspectPdf(bytes, {password}). It reports Info fields plus custom keys, PDF dates parsed and shown in pt-BR with their own time zone, the header and catalog version, and pages grouped by size (A4, A3, A5, Carta, Ofício 216×330, Legal, or custom in mm, with 3 mm tolerance) with portrait, landscape, square and rotated counts. It also reports encryption (status, method such as AES-256, permissions via qpdf), AcroForm fields by type and signature fields (signed or not), XFA, JavaScript locations (Names/JavaScript, OpenAction, catalog/page AA, link and field actions), attachments (EmbeddedFiles and FileAttachment annotations), annotations by subtype, fonts (embedded or subset, Type0 descendants handled), image XObjects, bookmarks, XMP with the PDF/A and PDF/UA claims, tagged status, language, linearization, and the qpdf --check verdict with messages. A password-protected file opened without the password gives a minimal report, and the Options panel shows a password field when qpdf detects that the file needs one. The UI is a new PdfReport component, plus a downloadable <nome>-relatorio.txt built by formatReport.
### Comparar PDF (`/comparar-pdf`)

Compare duas versões de um documento e veja o que foi adicionado ou removido.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Takes exactly 2 PDFs. Options show which file is Original and which is Nova versão, with an 'Inverter' button (reordering in the FileList also works). Options also include 'Ignorar números de página' (on by default) and 'Ignorar maiúsculas e minúsculas'. src/engine/diff.ts does a Myers diff with middle-snake bisection, a line-level pre-pass, a time limit, and semantic cleanup. In this run I improved it: punctuation is now its own token glued to the word, numbers like 1.500,00 stay whole, word counts exclude punctuation, and changes are split at page boundaries of the new version. The new src/engine/diff-report.ts builds a self-contained HTML report (everything escaped, CSP default-src 'none', no scripts) and a .txt summary. DiffViewer shows additions in green and removals in red with strike-through, collapsible unchanged gaps, per-page navigation chips, previous/next buttons, counts, and lazy rendering in chunks of 300. Fully scanned inputs are rejected with an OCR hint; a partly scanned input produces a warning. E2E checks: the exact changes, the footer page number being ignored or shown depending on the option, swapping, identical documents, ignoring case, 100 pages, page navigation, no horizontal scroll at 320 px, and HTML (no live script/img tags) and .txt content.

## OCR
### OCR em PDF (`/ocr-pdf`)

Torne PDFs escaneados pesquisáveis e copiáveis, com reconhecimento em português.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Batch tool for up to 5 files. Options that are verified to work: languages (por by default, plus eng and spa, any combination), quality (300 DPI Alta / 200 DPI Rápida), pages (all or a range parsed by parsePageList and validated before the run), and 'Pular páginas que já têm texto' (detected with extractText + hasMeaningfulText). The original PDF is loaded and an invisible text layer (Tr 3, Tz horizontal scaling, font size from the bbox height) is added on top, so page images are never re-encoded. The E2E checks the image stream is byte-identical. Outputs per file: <base>-pesquisavel.pdf and <base>-texto.txt, plus result.text inline. Stats: pages processed, pages that already had text, mean confidence, words, size. Warnings for empty pages, low confidence and the case where no page needed OCR. Encrypted PDFs are refused with a 'Desbloquear PDF' message. The worker is terminated at the end and on cancel. The h1 is now 'Fazer OCR em PDF' because ToolPage lowercases the first letter in 'Como …'; it used to read 'Como oCR em PDF'.
### OCR de imagem (`/ocr-imagem`)

Extraia o texto de fotos e prints (JPG, PNG) e gere PDF pesquisável.

- **Situação:** ✅ Implementado e validado
- **Detalhes:** Up to 20 images. Shows the text inline and offers a .txt download (<base>-texto.txt, or texto-reconhecido.txt for several images). The 'Gerar também PDF pesquisável' option builds one page per image with invisible text (<base>-pesquisavel.pdf / imagens-pesquisaveis.pdf). EXIF orientation is applied with createImageBitmap({imageOrientation:'from-image'}). The E2E checks this with a JPEG carrying Orientation=8. Images are downscaled to at most 3500 px on the longest side for OCR. Cancelling works (worker.terminate) and the next run creates a new worker; both are tested. The h1 is now 'Copiar texto de imagem com OCR' so the 'Como …' heading reads naturally.

## Inteligência artificial
### Resumir PDF com IA (`/resumir-pdf`)

Resumos curtos, executivos, detalhados ou em tópicos do seu documento.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** Resumo curto, executivo, detalhado, em tópicos ou por seção, em pt/en/es. Documentos longos usam map-reduce. Exporta MD e TXT.
### Conversar com PDF (`/conversar-com-pdf`)

Faça perguntas ao documento e receba respostas com a página de referência.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** Chat com busca BM25 local dos trechos e página de referência validada no servidor (páginas não enviadas são descartadas). Custa 1 crédito por pergunta. Exporta a conversa.
### Extrair dados com IA (`/extrair-dados-pdf`)

Extraia campos de notas fiscais, contratos, extratos e currículos para CSV, JSON ou Excel.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** NF-e/DANFE, boleto, extrato, contrato, currículo ou campos personalizados. Exporta XLSX, CSV (; com BOM) e JSON.
### Traduzir PDF (`/traduzir-pdf`)

Traduza o texto do documento entre português, inglês e espanhol.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** pt/en/es, página por página, em DOCX e TXT. Não preserva o layout visual.
### Reescrever texto (`/reescrever-texto`)

Corrija, simplifique, formalize ou adapte textos para e-mail com IA.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** Melhorar, corrigir, simplificar, formalizar, informal, resumir ou virar e-mail, com lista de alterações. Aceita texto colado.
### Analisar documento (`/analisar-documento`)

Identifique cláusulas, informações faltantes, tópicos e gere perguntas e respostas.

- **Situação:** 🔌 Implementado; depende de provedor de IA + Supabase. Orquestração testada com provedor dublê; fluxo real não validado.
- **Detalhes:** Cláusulas, informações faltantes, tópicos ou perguntas e respostas, com páginas de referência.

