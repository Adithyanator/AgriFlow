import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          forms: ["react-hook-form", "@hookform/resolvers/zod", "zod"],
          navigation: ["react-router-dom", "@tanstack/react-query"],
          react: ["react", "react-dom", "react-dom/client"],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:" + (loadEnv(mode, root, "PORT").PORT || 4000),
    },
  },
}));
