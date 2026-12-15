import { OCR_LANGS, type OcrLang } from "@/lib/ocr";
import { OptionGroup, OptionSwitch } from "./opts";

/** Seleção de idiomas do OCR (um ou mais). Usado por OCR em PDF e OCR de imagem. */
export function OcrLanguagePicker({
  value,
  onChange,
}: {
  value: OcrLang[];
  onChange: (langs: OcrLang[]) => void;
}) {
  return (
    <OptionGroup
      title="Idioma do texto"
      description="Marque todos os idiomas que aparecem no documento. Cada idioma a mais deixa o reconhecimento um pouco mais lento."
    >
      {OCR_LANGS.map((l) => (
        <OptionSwitch
          key={l.value}
          label={l.label}
          checked={value.includes(l.value)}
          onChange={(on) =>
            onChange(
              on
                ? OCR_LANGS.map((x) => x.value).filter((v) => v === l.value || value.includes(v))
                : value.filter((v) => v !== l.value),
            )
          }
        />
      ))}
      {value.length === 0 && (
        <p role="alert" className="text-sm text-destructive">
          Escolha pelo menos um idioma.
        </p>
      )}
    </OptionGroup>
  );
}
