tailwind.config = {
  theme: {
    extend: {
      colors: {
        ink: "#23262F",
        cream: "#FFF8F0",
        brand: {
          50: "#fff1f2", 100: "#ffe4e6", 200: "#fecdd3", 300: "#fda4af",
          400: "#fb7185", 500: "#f43f5e", 600: "#e11d48", 700: "#be123c",
        },
        mint: {
          50: "#effcf9", 100: "#d9f7f0", 200: "#b5eddf", 300: "#7fdfc9",
          400: "#45c9ad", 500: "#2ec4b6", 600: "#1fa392", 700: "#177d70",
        },
      },
      fontFamily: {
        display: ['"Baloo 2"', "system-ui", "sans-serif"],
        body: ['"Inter"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 10px 40px -12px rgba(0,0,0,0.12)",
      },
    },
  },
};
