import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        charcoal: { 950: "#0a0c10", 900: "#0f1217", 800: "#151a21", 700: "#1c232c" },
        navy: { 900: "#0d1624", 800: "#12203a", 700: "#1a2d4f", 600: "#243b63" },
        signal: { DEFAULT: "#22c55e", dim: "#16803c", glow: "#4ade80" },
        alert: { DEFAULT: "#ef4444", amber: "#f59e0b" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      keyframes: {
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(34,197,94,0.55)" },
          "100%": { boxShadow: "0 0 0 12px rgba(34,197,94,0)" },
        },
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        speaking: "pulseRing 1.2s ease-out infinite",
        fadeUp: "fadeUp .35s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
