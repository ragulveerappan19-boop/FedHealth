/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef7ff",
          100: "#d9edff",
          200: "#bce0ff",
          300: "#8ccdff",
          400: "#55b1ff",
          500: "#2b90ff",
          600: "#1570f5",
          700: "#0f5adc",
          800: "#1349b0",
          900: "#15408a",
        },
        teal: {
          500: "#0d9488",
          600: "#0f766e",
        },
      },
    },
  },
  plugins: [],
};
