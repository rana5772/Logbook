// src/app/_layout.tsx
import { Slot } from "expo-router";
import "../../global.css"; // ← adjust path if needed (see note below)
import { ThemeProvider } from "../theme/ThemeProvider";

export default function RootLayout() {
  return (
    <ThemeProvider initial="yellow">
      <Slot />
    </ThemeProvider>
  );
}