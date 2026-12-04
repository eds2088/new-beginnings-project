import {
  PDFArray,
  PDFButton,
  PDFCheckBox,
  PDFDict,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFStream,
  PDFString,
  PDFTextField,
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
  type PDFDocument,
  type PDFField,
  type PDFForm,
  type PDFPage,
  type PDFWidgetAnnotation,
} from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { embedUnicodeFont, isWinAnsi } from "./fonts";
import { UserError, throwIfAborted } from "@/lib/errors";

/**
 * Leitura e preenchimento de formulários PDF (AcroForm) com pdf-lib.
 * Isomórfico (navegador e Node).
 */

export type FormFieldType = "text" | "checkbox" | "radio" | "dropdown" | "optionlist";

export interface FormFieldInfo {
  /** nome completo (identificador) */
  name: string;
  /** rótulo para a pessoa: dica (/TU) ou o nome humanizado */
  label: string;
  type: FormFieldType;
  /** página (0-based) do primeiro widget; -1 se desconhecida */
  page: number;
  readOnly: boolean;
  required: boolean;
  /** texto */
  value?: string;
  multiline?: boolean;
  maxLength?: number;
  /** caixa de seleção */
  checked?: boolean;
  /** botões de opção, lista suspensa e lista de opções */
  options?: string[];
  selected?: string[];
  multiSelect?: boolean;
  /** lista suspensa que aceita valor digitado */
  editable?: boolean;
}

export interface FormSummary {
  fields: FormFieldInfo[];
  /** campos de assinatura digital e botões (não preenchíveis aqui) */
  skipped: { signature: number; button: number };
  hasXfa: boolean;
}

export type FieldValue = string | boolean | string[];

// ───────────────────────── rótulos ─────────────────────────

/** "topmostSubform[0].Page1[0].nome_completo[0]" → "Nome completo"; "dataNascimento" → "Data nascimento". */
export function humanizeFieldName(name: string): string {
  const last =
    name
      .split(".")
      .map((s) => s.replace(/\[\d+\]$/g, ""))
      .filter(Boolean)
      .pop() ?? name;
  const words = last
    .replace(/([a-zà-ÿ0-9])([A-ZÀ-Ý])/g, "$1 $2")
    .replace(/([A-Za-zÀ-ÿ])(\d)/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!words) return name;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function decodeText(obj: unknown): string | undefined {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const t = obj.decodeText().replace(/\s+/g, " ").trim();
    return t || undefined;
  }
  return undefined;
}

function tooltip(field: PDFField): string | undefined {
  return decodeText(field.acroField.dict.lookup(PDFName.of("TU")));
}

/** Mapa widget → índice da página (pela entrada /P ou pelas /Annots das páginas). */
function widgetPageIndex(doc: PDFDocument): (w: PDFWidgetAnnotation) => number {
  const pages = doc.getPages();
  const byRef = new Map<string, number>();
  const byDict = new Map<PDFDict, number>();
  pages.forEach((p, i) => {
    byRef.set(p.ref.toString(), i);
    const annots = p.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (!annots) return;
    for (let k = 0; k < annots.size(); k++) {
      const d = annots.lookupMaybe(k, PDFDict);
      if (d) byDict.set(d, i);
    }
  });
  return (w) => {
    const viaAnnots = byDict.get(w.dict);
    if (viaAnnots !== undefined) return viaAnnots;
    const pref = w.P();
    if (pref) {
      const i = byRef.get(pref.toString());
      if (i !== undefined) return i;
    }
    return -1;
  };
}

function fieldType(f: PDFField): FormFieldType | "signature" | "button" | null {
  if (f instanceof PDFTextField) return "text";
  if (f instanceof PDFCheckBox) return "checkbox";
  if (f instanceof PDFRadioGroup) return "radio";
  if (f instanceof PDFDropdown) return "dropdown";
  if (f instanceof PDFOptionList) return "optionlist";
  if (f instanceof PDFSignature) return "signature";
  if (f instanceof PDFButton) return "button";
  return null;
}

function hasXfa(doc: PDFDocument): boolean {
  const acro = doc.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict);
  return !!acro?.has(PDFName.of("XFA"));
}

function getFormSafe(doc: PDFDocument): PDFForm | null {
  if (!doc.catalog.has(PDFName.of("AcroForm"))) return null;
  try {
    return doc.getForm();
  } catch {
    return null;
  }
}

// ───────────────────────── leitura ─────────────────────────

export async function readFormFields(
  bytes: Uint8Array,
  opts: { name?: string } = {},
): Promise<FormSummary> {
  const doc = await loadPdf(bytes, { name: opts.name });
  const xfa = hasXfa(doc);
  const form = getFormSafe(doc);
  const skipped = { signature: 0, button: 0 };
  if (!form) return { fields: [], skipped, hasXfa: xfa };
  const pageOf = widgetPageIndex(doc);
  const items: (FormFieldInfo & { _y: number; _x: number; _order: number })[] = [];
  form.getFields().forEach((f, order) => {
    const type = fieldType(f);
    if (!type) return;
    if (type === "signature" || type === "button") {
      skipped[type]++;
      return;
    }
    const widgets = f.acroField.getWidgets();
    if (widgets.length === 0) return;
    const name = f.getName();
    const w0 = widgets[0];
    let rect = { x: 0, y: 0 };
    try {
      rect = w0.getRectangle();
    } catch {
      /* sem /Rect */
    }
    const base = {
      name,
      label: tooltip(f) ?? humanizeFieldName(name),
      type,
      page: pageOf(w0),
      readOnly: f.isReadOnly(),
      required: f.isRequired(),
      _y: rect.y,
      _x: rect.x,
      _order: order,
    };
    if (f instanceof PDFTextField) {
      let value = "";
      try {
        value = f.getText() ?? "";
      } catch {
        value = "";
      }
      items.push({
        ...base,
        value,
        multiline: f.isMultiline(),
        maxLength: f.getMaxLength(),
      });
    } else if (f instanceof PDFCheckBox) {
      items.push({ ...base, checked: f.isChecked() });
    } else if (f instanceof PDFRadioGroup) {
      const sel = f.getSelected();
      items.push({ ...base, options: f.getOptions(), selected: sel ? [sel] : [] });
    } else if (f instanceof PDFDropdown) {
      items.push({
        ...base,
        options: f.getOptions(),
        selected: f.getSelected(),
        multiSelect: f.isMultiselect(),
        editable: f.isEditable(),
      });
    } else if (f instanceof PDFOptionList) {
      items.push({
        ...base,
        options: f.getOptions(),
        selected: f.getSelected(),
        multiSelect: f.isMultiselect(),
      });
    }
  });
  // ordem de leitura: página, de cima para baixo, da esquerda para a direita
  items.sort((a, b) => {
    const pa = a.page < 0 ? Number.MAX_SAFE_INTEGER : a.page;
    const pb = b.page < 0 ? Number.MAX_SAFE_INTEGER : b.page;
    if (pa !== pb) return pa - pb;
    if (Math.abs(a._y - b._y) > 4) return b._y - a._y;
    if (Math.abs(a._x - b._x) > 1) return a._x - b._x;
    return a._order - b._order;
  });
  const fields = items.map(({ _y, _x, _order, ...rest }) => {
    void _y;
    void _x;
    void _order;
    return rest;
  });
  return { fields, skipped, hasXfa: xfa };
}

// ───────────────────────── preenchimento ─────────────────────────

export interface FillOptions {
  name?: string;
  /** achata o formulário: respostas viram parte da página e não podem mais ser editadas */
  flatten?: boolean;
  signal?: AbortSignal;
}

export interface FillResult {
  bytes: Uint8Array;
  changed: number;
  flattened: boolean;
}

function labelOf(f: PDFField): string {
  return tooltip(f) ?? humanizeFieldName(f.getName());
}

function valuesText(values: Record<string, FieldValue>): string {
  return Object.values(values)
    .map((v) => (Array.isArray(v) ? v.join("") : typeof v === "string" ? v : ""))
    .join("");
}

export async function fillForm(
  bytes: Uint8Array,
  values: Record<string, FieldValue>,
  opts: FillOptions = {},
): Promise<FillResult> {
  const doc = await loadPdf(bytes, { name: opts.name });
  const form = getFormSafe(doc);
  if (!form || form.getFields().length === 0)
    throw new UserError(
      "Este PDF não tem campos de formulário preenchíveis. Use a ferramenta Editar PDF para escrever sobre ele.",
      "NO_FORM",
    );
  let changed = 0;
  for (const [name, value] of Object.entries(values)) {
    throwIfAborted(opts.signal);
    const f = form.getFieldMaybe(name);
    if (!f || f.isReadOnly()) continue;
    if (f instanceof PDFTextField) {
      const text = typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
      const finalText = f.isMultiline() ? text : text.replace(/\n/g, " ");
      const max = f.getMaxLength();
      if (max !== undefined && finalText.length > max)
        throw new UserError(
          `O campo "${labelOf(f)}" aceita no máximo ${max} caractere${max === 1 ? "" : "s"}.`,
          "MAX_LENGTH",
        );
      if ((f.getText() ?? "") === finalText) continue;
      f.setText(finalText || undefined);
      changed++;
    } else if (f instanceof PDFCheckBox) {
      const on = value === true || value === "true";
      if (on === f.isChecked()) continue;
      if (on) f.check();
      else f.uncheck();
      changed++;
    } else if (f instanceof PDFRadioGroup) {
      const v = Array.isArray(value) ? value[0] : typeof value === "string" ? value : "";
      if ((f.getSelected() ?? "") === (v ?? "")) continue;
      if (!v) f.clear();
      else if (f.getOptions().includes(v)) f.select(v);
      else continue;
      changed++;
    } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
      const list = (
        Array.isArray(value) ? value : typeof value === "string" && value ? [value] : []
      )
        .map((s) => s.trim())
        .filter(Boolean);
      const allowed = f.getOptions();
      const editable = f instanceof PDFDropdown && f.isEditable();
      const valid = list.filter((v) => editable || allowed.includes(v));
      const multi = f.isMultiselect();
      const next = multi ? valid : valid.slice(0, 1);
      const cur = f.getSelected();
      if (cur.length === next.length && cur.every((c, i) => c === next[i])) continue;
      if (next.length === 0) f.clear();
      else f.select(next, false);
      changed++;
    }
  }

  // aparências com fonte Unicode se houver texto fora do WinAnsi (Helvetica padrão)
  const text = valuesText(values);
  let unicode = !isWinAnsi(text);
  if (!unicode) {
    try {
      form.updateFieldAppearances();
    } catch {
      // algum valor já existente no arquivo não cabe na Helvetica
      unicode = true;
    }
  }
  if (unicode) form.updateFieldAppearances(await embedUnicodeFont(doc, "regular"));

  if (opts.flatten) flattenForm(doc, form);
  return { bytes: await savePdf(doc), changed, flattened: !!opts.flatten };
}

// ───────────────────────── achatar ─────────────────────────

type Matrix = [number, number, number, number, number, number];

function numArray(obj: unknown): number[] | null {
  if (!(obj instanceof PDFArray)) return null;
  const out: number[] = [];
  for (let i = 0; i < obj.size(); i++) {
    const n = obj.lookup(i);
    if (!(n instanceof PDFNumber)) return null;
    out.push(n.asNumber());
  }
  return out;
}

function resolveAppearance(doc: PDFDocument, widget: PDFWidgetAnnotation): PDFRef | null {
  const AP = widget.dict.lookupMaybe(PDFName.of("AP"), PDFDict);
  if (!AP) return null;
  let N = AP.get(PDFName.of("N"));
  let resolved = N instanceof PDFRef ? doc.context.lookup(N) : N;
  if (resolved instanceof PDFDict && !(resolved instanceof PDFStream)) {
    // dicionário de estados (caixas de seleção / botões de opção): usa o estado atual /AS
    const as = widget.dict.lookupMaybe(PDFName.of("AS"), PDFName);
    const state = as ?? PDFName.of("Off");
    N = resolved.get(state) ?? resolved.get(PDFName.of("Off"));
    resolved = N instanceof PDFRef ? doc.context.lookup(N) : N;
  }
  if (!(resolved instanceof PDFStream)) return null;
  if (N instanceof PDFRef) return N;
  return doc.context.register(resolved);
}

/** Matriz que encaixa a aparência (BBox × Matrix) no /Rect do widget (PDF 32000, 12.5.5). */
function appearanceMatrix(
  stream: PDFStream,
  rect: { x: number; y: number; width: number; height: number },
): Matrix | null {
  const bbox = numArray(stream.dict.lookup(PDFName.of("BBox")));
  if (!bbox || bbox.length !== 4) return null;
  const m = (numArray(stream.dict.lookup(PDFName.of("Matrix"))) ?? [1, 0, 0, 1, 0, 0]) as Matrix;
  const corners = [
    [bbox[0], bbox[1]],
    [bbox[2], bbox[1]],
    [bbox[0], bbox[3]],
    [bbox[2], bbox[3]],
  ].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const bw = Math.max(...xs) - minX;
  const bh = Math.max(...ys) - minY;
  if (bw <= 0 || bh <= 0 || rect.width <= 0 || rect.height <= 0) return null;
  const sx = rect.width / bw;
  const sy = rect.height / bh;
  return [sx, 0, 0, sy, rect.x - minX * sx, rect.y - minY * sy];
}

function removeAnnot(page: PDFPage, ref: PDFRef): void {
  const annots = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
  if (!annots) return;
  for (let i = annots.size() - 1; i >= 0; i--) {
    const it = annots.get(i);
    if (it instanceof PDFRef && it === ref) annots.remove(i);
  }
}

/**
 * Achata o formulário: desenha a aparência de cada campo no conteúdo da página e remove
 * os campos. Mais tolerante que form.flatten() do pdf-lib (aparências diretas, estados,
 * BBox/Matrix e widgets sem aparência).
 */
export function flattenForm(doc: PDFDocument, form: PDFForm): void {
  const pages = doc.getPages();
  const pageOf = widgetPageIndex(doc);
  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const pi = pageOf(widget);
      const page = pi >= 0 ? pages[pi] : undefined;
      const flags = widget.getFlags();
      const hidden = (flags & 2) !== 0 || (flags & 32) !== 0;
      if (page && !hidden) {
        const apRef = resolveAppearance(doc, widget);
        const stream = apRef ? doc.context.lookup(apRef) : null;
        let rect: { x: number; y: number; width: number; height: number } | null = null;
        try {
          rect = widget.getRectangle();
        } catch {
          rect = null;
        }
        if (apRef && stream instanceof PDFStream && rect) {
          const r = {
            x: Math.min(rect.x, rect.x + rect.width),
            y: Math.min(rect.y, rect.y + rect.height),
            width: Math.abs(rect.width),
            height: Math.abs(rect.height),
          };
          const m = appearanceMatrix(stream, r);
          if (m) {
            const key = page.node.newXObject("FlatWidget", apRef);
            page.pushOperators(
              pushGraphicsState(),
              concatTransformationMatrix(...m),
              drawObject(key),
              popGraphicsState(),
            );
          }
        }
      }
      const wref = doc.context.getObjectRef(widget.dict);
      if (wref) for (const p of pages) removeAnnot(p, wref);
    }
    for (const p of pages) removeAnnot(p, field.ref);
    try {
      form.acroForm.removeField(field.acroField);
    } catch {
      /* campo fora da árvore: já não aparece no formulário */
    }
  }
  const acro = doc.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict);
  const remaining = acro?.lookupMaybe(PDFName.of("Fields"), PDFArray);
  if (!remaining || remaining.size() === 0) doc.catalog.delete(PDFName.of("AcroForm"));
}
