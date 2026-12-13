import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#090908",
        ivory: "#e9e3d8",
        champagne: "#c5a775",
      },
    },
  },
  plugins: [],
};

export default config;
