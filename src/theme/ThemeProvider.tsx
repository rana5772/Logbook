// src/theme/ThemeProvider.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { vars } from "nativewind";
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";
import { View } from "react-native";
import { createThemeVars, ThemeVars } from "./colors";

// ---- Available accents ----
export const THEMES = {
  yellow: "#F5B83D",
  red: "#FF5C5C",
  green: "#3DDC84",
  blue: "#3D9DF5",
  orange: "#FF8A3D",
  purple: "#A77BFF",
  pink: "#FF6FB5",
  teal: "#2DD4BF",
} as const;

export type ThemeName = keyof typeof THEMES;

const STORAGE_KEY = "theme:accent";

// ---- Raw hex palette (for props that need literal colors: icons, StatusBar) ----
export type RawColors = ReturnType<typeof buildRaw>;

function buildRaw(accent: string) {
  const v = createThemeVars(accent);
  return {
    strip: v["--color-strip"],
    bg: v["--color-bg"],
    card: v["--color-card"],
    cardDone: v["--color-card-done"],
    inputBg: v["--color-input-bg"],
    line: v["--color-line"],
    ink: v["--color-ink"],
    inkSoft: v["--color-ink-soft"],
    faint: v["--color-faint"],
    accent: v["--color-accent"],
    accentBtn: v["--color-accent-btn"],
    accentSoft: v["--color-accent-soft"],
    onAccent: v["--color-on-accent"],
    danger: v["--color-danger"],
    dangerSoft: v["--color-danger-soft"],
    backdrop: v["--color-backdrop"],
  } as const;
}

// ---- Context ----
type ThemeContextValue = {
  theme: ThemeName;
  accent: string;
  vars: ThemeVars;
  raw: RawColors;
  setTheme: (name: ThemeName) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// ---- Provider ----
export function ThemeProvider({
  children,
  initial = "yellow",
}: {
  children: React.ReactNode;
  initial?: ThemeName;
}) {
  const [theme, setThemeState] = useState<ThemeName>(initial);

  // Load persisted accent on mount
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (!cancelled && v && v in THEMES) {
          setThemeState(v as ThemeName);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setTheme = useCallback((name: ThemeName) => {
    setThemeState(name);
    AsyncStorage.setItem(STORAGE_KEY, name).catch(() => {});
  }, []);

  const accent = THEMES[theme];

  const value = useMemo<ThemeContextValue>(() => {
    const v = createThemeVars(accent);
    return { theme, accent, vars: v, raw: buildRaw(accent), setTheme };
  }, [theme, accent, setTheme]);

  return (
    <ThemeContext.Provider value={value}>
      <ThemeVarsHost varsMap={value.vars}>{children}</ThemeVarsHost>
    </ThemeContext.Provider>
  );
}

// ---- Applies CSS vars to a wrapping View ----
function ThemeVarsHost({
  varsMap,
  children,
}: {
  varsMap: ThemeVars;
  children: React.ReactNode;
}) {
  return (
    <View style={vars(varsMap)} className="flex-1">
      {children}
    </View>
  );
}

// ---- Hook ----
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside <ThemeProvider>");
  }
  return ctx;
}
