/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Brand tokens. Pair each tint with its "-ink" text color; every pair passes WCAG AA (4.5:1).
        cream: "#FDFBF7",
        paper: "#FFFFFF",
        line: "#EAE6DF",
        ink: { DEFAULT: "#2F3B38", soft: "#5B6763" },
        brand: { DEFAULT: "#417D76", hover: "#356A64", ink: "#2F625B", sage: "#54968E", mist: "#E6F2F0" },
        navy: "#2E2A55",
        sand: { DEFAULT: "#F2D5B8", ink: "#6E421B" },
        blush: { DEFAULT: "#F8DCE6", ink: "#943B5E" },
        sky: { DEFAULT: "#D9EDF8", ink: "#255E82" },
        butter: { DEFAULT: "#FDE68A", ink: "#854D0E" },
        coral: "#F4A28C",
        danger: { DEFAULT: "#B4462F", soft: "#FBE7E1" },
      },
      fontFamily: {
        display: ['"Fraunces Variable"', "Georgia", "serif"],
        sans: ['"Nunito Sans Variable"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      borderRadius: { "4xl": "2rem" },
      boxShadow: {
        soft: "0 1px 2px rgba(47,59,56,0.04), 0 10px 30px rgba(65,125,118,0.08)",
        lift: "0 2px 4px rgba(47,59,56,0.05), 0 22px 44px -12px rgba(65,125,118,0.25)",
        clay: "inset 0 -3px 0 rgba(47,59,56,0.08), 0 8px 20px -6px rgba(65,125,118,0.25)",
        drawer: "0 0 60px rgba(47,59,56,0.18)",
      },
      // One z-index scale for the whole app. Teammate widgets (AI chatbot) should use `z-widget`.
      zIndex: { header: "30", widget: "45", backdrop: "50", drawer: "51", modal: "55", toast: "60" },
      maxWidth: { shell: "1360px" },
      transitionTimingFunction: { soft: "cubic-bezier(0.22, 1, 0.36, 1)" },
      keyframes: { "ln-marquee": { from: { transform: "translate3d(0,0,0)" }, to: { transform: "translate3d(-50%,0,0)" } } },
      animation: { marquee: "ln-marquee 38s linear infinite" },
    },
  },
  plugins: [],
};
