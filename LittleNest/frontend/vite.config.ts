import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { fileURLToPath, URL } from "node:url";

// The static preview (`npm run build:preview` = `--mode preview`, or VITE_ROUTER=hash) ships as one
// script: no chunk files to fetch, so a hosted preview can never fail with "Failed to fetch dynamically
// imported module". Set inside the config function below so it also works on Windows shells.
let singleBundle = process.env.VITE_ROUTER === "hash";

/**
 * Production builds get a strict Content-Security-Policy <meta>: scripts only from this origin
 * (no inline/eval), no plugins, forms and <base> locked to this origin, and network/image access only
 * to this origin plus the configured API origins (VITE_IDENTITY_API, VITE_COMMERCE_API, VITE_AI_API, VITE_API_BASE_URL).
 * Dev (Vite needs inline scripts) and the hash-router preview build are left alone.
 * Also send frame-ancestors / X-Content-Type-Options / Referrer-Policy as real HTTP headers from your
 * host (see docs/SECURITY.md).
 */
function contentSecurityPolicy(env: Record<string, string>): Plugin {
  const origins = [env.VITE_API_BASE_URL, env.VITE_IDENTITY_API, env.VITE_COMMERCE_API, env.VITE_AI_API]
    .filter((u): u is string => Boolean(u && /^https?:\/\//.test(u)))
    .map((u) => new URL(u).origin);
  // The real API is the default when mocks are off.
  if (env.VITE_USE_MOCKS === "false" && !env.VITE_IDENTITY_API) origins.push("http://localhost:5101");
  if (env.VITE_USE_MOCKS === "false" && !env.VITE_COMMERCE_API) origins.push("http://localhost:5102");
  if (env.VITE_USE_MOCKS === "false" && !env.VITE_AI_API) origins.push("http://localhost:5103");
  const extra = [...new Set(origins)].map((o) => ` ${o}`).join("");
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${extra}`,
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${extra}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
      name: "littlenest-csp",
      apply: "build",
      transformIndexHtml: (html) =>
        singleBundle ? html : html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
    };
  }

  export default defineConfig(({ mode }) => {
    if (mode === "preview") process.env.VITE_ROUTER = "hash";
    singleBundle = process.env.VITE_ROUTER === "hash";
    return {
    plugins: [react(), contentSecurityPolicy({ ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env } as Record<string, string>)],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: 5173,
      // When the real backend runs locally, requests to /api are forwarded to it.
      proxy: process.env.VITE_API_PROXY_TARGET
        ? { "/api": { target: process.env.VITE_API_PROXY_TARGET, changeOrigin: true } }
        : undefined,
    },
    build: {
      rollupOptions: {
        output: singleBundle
          ? { inlineDynamicImports: true }
          : {
              // Long-term cacheable vendor chunks.
              manualChunks: {
                react: ["react", "react-dom", "react-router-dom"],
                motion: ["motion/react"],
                gsap: ["gsap", "gsap/ScrollTrigger", "gsap/SplitText", "@gsap/react", "lenis"],
              },
            },
      },
    },
    test: { environment: "node", include: ["src/**/*.test.ts"] },
  };
});
