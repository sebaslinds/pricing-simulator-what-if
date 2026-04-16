import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        mist: "#eef2ff",
        sky: "#dbeafe",
        aqua: "#67e8f9",
        mint: "#86efac",
      },
      boxShadow: {
        panel: "0 24px 60px -24px rgba(15, 23, 42, 0.35)",
      },
      backgroundImage: {
        grid: "linear-gradient(rgba(15, 23, 42, 0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(15, 23, 42, 0.06) 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
};

export default config;
