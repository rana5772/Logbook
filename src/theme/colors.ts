// src/theme/colors.ts
const ACCENT_COLOR = "#F5B83D";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean;

  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }: { r: number; g: number; b: number }): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Mixes `hex` toward `targetHex` by `weight` (0 = original, 1 = full target). */
function mixHex(hex: string, targetHex: string, weight: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(targetHex);
  return rgbToHex({
    r: a.r + (b.r - a.r) * weight,
    g: a.g + (b.g - a.g) * weight,
    b: a.b + (b.b - a.b) * weight,
  });
}

function toRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Relative luminance (0–1) to pick readable text over the accent color. */
function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export type ThemeVars = Record<`--color-${string}`, string>;

/**
 * Builds the full CSS-variable map for a given accent.
 * Keys are the raw CSS var names consumed by `vars()` from nativewind
 * and mapped in `tailwind.config.js`.
 */
export function createThemeVars(accent: string = ACCENT_COLOR): ThemeVars {
  // Dependent colors — automatically computed as shades/tints of `accent`
  const accentBtn = mixHex(accent, "#000000", 0.22); // darker shade for buttons
  const accentSoft = toRgba(accent, 0.14); // translucent tint
  const onAccent = relativeLuminance(accent) > 0.35 ? "#0A0D12" : "#FFFFFF"; // high-contrast text
  const coolDarkInput = mixHex(accent, "#07090D", 0.94); // subtle hue-tinted input background

  return {
    "--color-strip": "#0F1115",
    "--color-bg": "#171A20",
    "--color-card": "#1F232B",
    "--color-card-done": "#1A1D23",
    "--color-input-bg": coolDarkInput,
    "--color-line": "#2A2F39",
    "--color-ink": "#EEF0F3",
    "--color-ink-soft": "#B4BAC5",
    "--color-faint": "#6B7280",
    "--color-accent": accent,
    "--color-accent-btn": accentBtn,
    "--color-accent-soft": accentSoft,
    "--color-on-accent": onAccent,
    "--color-danger": "#FF6B6B",
    "--color-danger-soft": "rgba(255, 107, 107, 0.14)",
    "--color-backdrop": "rgba(0, 0, 0, 0.6)",
  };
}
