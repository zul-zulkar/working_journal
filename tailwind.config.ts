import type { Config } from "tailwindcss";

// Theme tokens are CSS custom properties (app/globals.css) switched by
// data-theme on <html>; the names below are the only colours, radii and shadows
// components should use, so light and dark stay in step automatically.
const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        text: "var(--text)",
        "text-2": "var(--text-2)",
        "text-3": "var(--text-3)",
        sep: "var(--sep)",
        "sep-2": "var(--sep-2)",
        fill: "var(--fill)",
        "fill-2": "var(--fill-2)",
        accent: "var(--accent)",
        "accent-hover": "var(--accent-hover)",
        "accent-text": "var(--accent-text)",
        "accent-soft": "var(--accent-soft)",
        danger: "var(--danger)",
        "danger-soft": "var(--danger-soft)",
        warn: "var(--warn)",
        "warn-soft": "var(--warn-soft)",
        ok: "var(--ok)",
        "ok-soft": "var(--ok-soft)",
      },
      borderColor: { DEFAULT: "var(--sep)" },
      borderRadius: { control: "8px", card: "12px", panel: "16px" },
      boxShadow: { card: "var(--shadow)", pop: "var(--shadow-md)", panel: "var(--shadow-lg)" },
      fontSize: {
        "2xs": ["11px", "16px"],
        xs: ["12px", "16px"],
        sm: ["13px", "20px"],
        base: ["14px", "20px"],
        md: ["15px", "22px"],
        lg: ["17px", "24px"],
        xl: ["20px", "28px"],
        "2xl": ["28px", "34px"],
      },
      screens: { md: "860px" },
    },
  },
  plugins: [],
};

export default config;
