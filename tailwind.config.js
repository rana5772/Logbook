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
        strip: "#0F1115",
        bg: "#171A20",
        card: "#1F232B",
        cardDone: "#1A1D23",
        inputBg: "#0d0c08",
        inputBgFocused: "#0d0c08",
        line: "#2A2F39",
        ink: "#EEF0F3",
        inkSoft: "#B4BAC5",
        faint: "#6B7280",
        accent: "#F5B83D",
        accentBtn: "#E0A83A",
        accentSoft: "rgba(245, 184, 61, 0.14)",
        onAccent: "#0d0c08",
        danger: "#FF6B6B",
        dangerSoft: "rgba(255, 107, 107, 0.14)",
        backdrop: "rgba(0, 0, 0, 0.6)",
      },
    },
  },
  plugins: [],
};
