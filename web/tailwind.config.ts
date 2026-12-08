import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "-apple-system", "BlinkMacSystemFont", '"SF Pro Text"', '"Segoe UI"', "system-ui", "sans-serif"],
      },
      colors: {
        // Estilo Apple: grises neutros + un acento morado de marca
        ink: { DEFAULT: "#1d1d1f", 2: "#424245", 3: "#6e6e73", 4: "#86868b" },
        canvas: "#f5f5f7",
        hairline: "#d2d2d7",
        brand: { 50: "#f6f2ff", 100: "#ece4ff", 200: "#d9c9ff", 500: "#7b3fe4", 600: "#6a2fd1", 700: "#5624ad", 900: "#14102a" },
        sys: { green: "#34c759", orange: "#ff9500", red: "#ff3b30", blue: "#0071e3" },
      },
      boxShadow: {
        soft: "0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)",
        lift: "0 2px 4px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.08)",
      },
      borderRadius: { "2.5xl": "1.25rem" },
      letterSpacing: { tightest: "-0.022em" },
    },
  },
  plugins: [],
} satisfies Config;
