import { useEffect, useRef, useState } from "react";
import { getThumbnail } from "./pdf-preview";
import { cn } from "@/lib/utils";

/** Miniatura de página renderizada só quando entra na tela. */
export function PageThumb({
  fileKey,
  blob,
  page,
  rotation = 0,
  width = 200,
  className,
  alt,
}: {
  fileKey: string;
  blob: Blob;
  page: number;
  rotation?: number;
  width?: number;
  className?: string;
  alt?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    getThumbnail(fileKey, blob, page, width)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [visible, fileKey, blob, page, width]);

  return (
    <div
      ref={ref}
      className={cn(
        "relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-md bg-white",
        className,
      )}
    >
      {url ? (
        <img
          src={url}
          alt={alt ?? `Página ${page}`}
          draggable={false}
          className="max-h-full max-w-full object-contain shadow-sm transition-transform duration-200"
          style={{ transform: `rotate(${rotation}deg)` }}
        />
      ) : failed ? (
        <span className="text-xs text-muted-foreground">Sem prévia</span>
      ) : (
        <span className="h-full w-full animate-pulse bg-muted" />
      )}
    </div>
  );
}
