/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        strip: "var(--color-strip)",
        bg: "var(--color-bg)",
        card: "var(--color-card)",
        cardDone: "var(--color-card-done)",
        inputBg: "var(--color-input-bg)",
        line: "var(--color-line)",
        ink: "var(--color-ink)",
        inkSoft: "var(--color-ink-soft)",
        faint: "var(--color-faint)",
        accent: "var(--color-accent)",
        accentBtn: "var(--color-accent-btn)",
        accentSoft: "var(--color-accent-soft)",
        onAccent: "var(--color-on-accent)",
        danger: "var(--color-danger)",
        dangerSoft: "var(--color-danger-soft)",
        backdrop: "var(--color-backdrop)",
      },
    },
  },
  plugins: [],
};
