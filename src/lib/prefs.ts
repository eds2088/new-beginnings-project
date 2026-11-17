/**
 * Preferências locais (só neste navegador): favoritos, ferramentas recentes, tema.
 * Todo acesso a localStorage é protegido (modo privado, bloqueio de cookies etc.).
 */
const KEYS = {
  favorites: "mz:favoritos",
  recents: "mz:recentes",
  theme: "mz:tema",
  consent: "mz:consentimento",
} as const;

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("mz:prefs", { detail: key }));
  } catch {
    // armazenamento indisponível: ignora silenciosamente
  }
}

export function getFavorites(): string[] {
  return read<string[]>(KEYS.favorites, []);
}

export function toggleFavorite(id: string): boolean {
  const favs = getFavorites();
  const has = favs.includes(id);
  write(KEYS.favorites, has ? favs.filter((f) => f !== id) : [id, ...favs].slice(0, 24));
  return !has;
}

export interface RecentEntry {
  id: string;
  at: number;
}

export function getRecents(): RecentEntry[] {
  return read<RecentEntry[]>(KEYS.recents, []);
}

export function addRecent(id: string): void {
  const list = getRecents().filter((r) => r.id !== id);
  write(KEYS.recents, [{ id, at: Date.now() }, ...list].slice(0, 12));
}

export function clearRecents(): void {
  write(KEYS.recents, []);
}

export type ThemePref = "light" | "dark" | "system";
export function getTheme(): ThemePref {
  return read<ThemePref>(KEYS.theme, "system");
}
export function setTheme(t: ThemePref): void {
  write(KEYS.theme, t);
  applyTheme(t);
}
export function applyTheme(t: ThemePref): void {
  if (typeof document === "undefined") return;
  const dark =
    t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export interface ConsentState {
  analytics: boolean;
  ads: boolean;
  decidedAt: number;
}
export function getConsent(): ConsentState | null {
  return read<ConsentState | null>(KEYS.consent, null);
}
export function setConsent(c: Omit<ConsentState, "decidedAt">): void {
  write(KEYS.consent, { ...c, decidedAt: Date.now() });
}

/** Script inline (antes da hidratação) que aplica o tema sem "piscar". */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem("${KEYS.theme}")||'"system"');var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})();`;

export const PREF_KEYS = KEYS;
