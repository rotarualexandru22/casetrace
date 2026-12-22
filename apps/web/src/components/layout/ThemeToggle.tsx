"use client";

import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { useBrowserValue } from "@/hooks/use-client-value";
import { applyTheme, currentTheme, THEME_EVENT, type Theme } from "@/lib/theme";

// Switches between the light and dark theme and remembers the choice.
export function ThemeToggle({ variant = "ghost" }: { variant?: ButtonProps["variant"] }) {
  const theme = useBrowserValue<Theme | null>(THEME_EVENT, currentTheme, null);
  const next: Theme = theme === "dark" ? "light" : "dark";

  return (
    <Button
      variant={variant}
      onClick={() => applyTheme(next)}
      aria-label={`Use ${next} theme`}
      title={`Use ${next} theme`}
      size="iconSm"
      className="rounded-full"
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
