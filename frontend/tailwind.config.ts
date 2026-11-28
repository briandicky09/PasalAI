import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        serif: ["var(--font-newsreader)", "Newsreader", "Georgia", "serif"],
      },
      colors: {
        brand: {
          navy: "#172B4D",
          navyDeep: "#0F1E38",
          ink: "#172033",
          muted: "#64748B",
          blue: "#2563EB",
          blueDark: "#1D4ED8",
          blueSoft: "#EFF6FF",
          border: "#E5EAF1",
          surface: "#F5F7FA",
        },
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(23, 32, 51, 0.04), 0 12px 32px -12px rgba(23, 43, 77, 0.08)",
        panel: "0 20px 50px -16px rgba(23, 43, 77, 0.14)",
      },
    },
  },
  plugins: [],
};

export default config;
