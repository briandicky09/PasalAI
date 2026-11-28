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
      },
      colors: {
        brand: {
          navy: "#0F172A",
          ink: "#1E293B",
          muted: "#64748B",
          blue: "#1D4ED8",
          blueSoft: "#EFF6FF",
          border: "#E2E8F0",
          surface: "#F8FAFC",
        },
      },
    },
  },
  plugins: [],
};

export default config;
