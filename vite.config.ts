import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// `pnpm dev` runs two things: Vite, which serves the pages as you edit them,
// and server.mjs, which holds the key. Vite passes every /api request to it.
// PORT (from .env, as server.mjs reads it) is the server's; the pages are on the port after it.
try { process.loadEnvFile(fileURLToPath(new URL("./.env", import.meta.url))); } catch { /* no .env: 5700 and 5701 */ }
const API_PORT = Number(process.env.PORT || 5700);

function apiServer(): Plugin {
  return {
    name: "api-server",
    apply: "serve",
    configureServer(vite) {
      const api = spawn(process.execPath, ["server.mjs"], { stdio: "inherit", env: { ...process.env, PORT: String(API_PORT), BEHIND_VITE: "1" } });
      api.on("exit", code => { if (code) process.exit(code); }); // it has said why (no password, say)
      vite.httpServer?.on("close", () => api.kill());
      process.on("exit", () => api.kill());
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "vercel" ? [] : [apiServer()])],
  // Vercel dev runs the functions in api/ itself.
  server: mode === "vercel" ? {} : {
    port: API_PORT + 1,
    strictPort: true,
    proxy: { "/api": { target: `http://127.0.0.1:${API_PORT}`, xfwd: true } },
  },
  build: { chunkSizeWarningLimit: 1500 },
}));
