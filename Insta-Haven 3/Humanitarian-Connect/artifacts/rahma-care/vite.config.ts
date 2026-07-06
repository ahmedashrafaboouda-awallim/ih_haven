import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import { VitePWA } from "vite-plugin-pwa";

// Dev/preview server port. Defaults to the Vite-standard 5173 when PORT is
// unset so the app runs locally without manual env setup (on Replit/prod the
// platform injects PORT). `vite build` produces static files and ignores this.
const rawPort = process.env.PORT;
const port = rawPort ? Number(rawPort) : 5173;

if (rawPort && (Number.isNaN(port) || port <= 0)) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// BASE_PATH controls the Vite `base` option — needed at build time for correct
// asset paths in the generated HTML. Defaults to "/" (root) if not provided.
const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "favicon.svg",
        "opengraph.jpg",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-192.png",
        "icon-maskable-512.png",
        "offline.html",
        "screenshot-mobile.png",
        "screenshot-wide.png",
      ],
      devOptions: { enabled: false },
      manifest: {
        name: "BuildersPalestine — بنّاؤو فلسطين",
        short_name: "BP",
        description:
          "بنّاؤو فلسطين — نبني الثقة قبل الجدران: هوية وثقة ووصول وتنسيق للمؤسسات في الأزمات. Building trust before walls.",
        lang: "ar",
        dir: "rtl",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#115f5d",
        background_color: "#f7f4ec",
        start_url: basePath,
        scope: basePath,
        id: basePath,
        categories: ["medical", "social", "government", "utilities"],
        icons: [
          {
            src: "icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icon-maskable-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
        // Home-screen quick actions (long-press the installed icon). The four
        // most urgent things a person in Gaza needs one tap away.
        shortcuts: [
          {
            name: "طلب مساعدة · Request aid",
            short_name: "طلب مساعدة",
            description: "ابدأ طلب مساعدة موثّقًا الآن",
            url: `${basePath.replace(/\/$/, "")}/request-aid`,
            icons: [{ src: "icon-192.png", sizes: "192x192" }],
          },
          {
            name: "خدمات قريبة · Find services",
            short_name: "خدمات",
            description: "اعثر على عيادات ومآوٍ ونقاط مياه مفتوحة الآن",
            url: `${basePath.replace(/\/$/, "")}/services`,
            icons: [{ src: "icon-192.png", sizes: "192x192" }],
          },
          {
            name: "تبرّع الآن · Donate",
            short_name: "تبرّع",
            description: "ادعم غزّة — تبرّع أو اكفل عائلة أو طالبًا",
            url: `${basePath.replace(/\/$/, "")}/support`,
            icons: [{ src: "icon-192.png", sizes: "192x192" }],
          },
          {
            name: "تتبّع حالتي · Track my case",
            short_name: "تتبّع",
            description: "تابع حالة طلبك بالرمز",
            url: `${basePath.replace(/\/$/, "")}/track`,
            icons: [{ src: "icon-192.png", sizes: "192x192" }],
          },
        ],
        // Shown in the install prompt on Android/desktop (richer than icon alone).
        screenshots: [
          {
            src: "screenshot-mobile.png",
            sizes: "780x1688",
            type: "image/png",
            form_factor: "narrow",
            label: "الصفحة الرئيسية — مساعدة تصل لمن يحتاجها",
          },
          {
            src: "screenshot-wide.png",
            sizes: "1280x800",
            type: "image/png",
            form_factor: "wide",
            label: "اعثر على الخدمات المفتوحة الآن في غزّة",
          },
        ],
      },
      workbox: {
        // Main bundle is ~2.7 MB — raise the precache limit so it is cached
        // for offline use in areas with intermittent connectivity.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // 4 MiB
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webp,jpg,woff2}"],
        navigateFallback: `${basePath.replace(/\/$/, "")}/offline.html`,
        navigateFallbackDenylist: [/^\/api/],
        importScripts: ["push-handler.js"],
        runtimeCaching: [
          {
            // Public-only locations directory; exclude any future admin variants.
            urlPattern: ({ url, request }) => {
              if (request.method !== "GET") return false;
              const p = url.pathname;
              if (p.includes("/admin")) return false;
              return p.includes("/api/locations");
            },
            handler: "NetworkFirst",
            options: {
              cacheName: "rc-api-locations",
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Public-only: list, stats, and single verified entries.
            // EXCLUDES /api/martyrs/admin/* (PII) and any nested admin paths.
            urlPattern: ({ url, request }) => {
              if (request.method !== "GET") return false;
              const p = url.pathname;
              if (p.includes("/admin")) return false;
              return (
                /\/api\/martyrs\/?$/.test(p) ||
                /\/api\/martyrs\/stats\/?$/.test(p) ||
                /\/api\/martyrs\/[0-9a-f-]{36}\/?$/.test(p)
              );
            },
            handler: "NetworkFirst",
            method: "GET",
            options: {
              cacheName: "rc-api-martyrs-public",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === "tile.openstreetmap.org",
            handler: "CacheFirst",
            options: {
              cacheName: "rc-osm-tiles",
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  // Load env (incl. VITE_* vars) from the workspace root .env, not just the
  // package dir, so a single shared .env works for the whole monorepo.
  envDir: path.resolve(import.meta.dirname, "..", ".."),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
    proxy: {
      "/api": {
        target: "http://localhost:5001",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
