import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { getTheme, setTheme, type ThemePref } from "@/lib/prefs";
import { Button } from "@/components/ui/button";

const NEXT: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemePref, string> = {
  system: "Tema: automático",
  light: "Tema: claro",
  dark: "Tema: escuro",
};

export function ThemeToggle() {
  const [theme, setThemeState] = useState<ThemePref>("system");
  useEffect(() => setThemeState(getTheme()), []);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`${LABEL[theme]} (clique para mudar)`}
      title={LABEL[theme]}
      onClick={() => {
        const next = NEXT[theme];
        setTheme(next);
        setThemeState(next);
      }}
    >
      <Icon className="h-5 w-5" />
    </Button>
  );
}
