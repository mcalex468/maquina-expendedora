import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#f5f0ff", 100: "#ebe1ff", 200: "#d6c2ff", 500: "#7b3fe4", 600: "#6a2fd1", 700: "#5624ad", 900: "#14102a" },
      },
    },
  },
  plugins: [],
} satisfies Config;
