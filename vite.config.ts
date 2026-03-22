import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "local.office.cactuslab.com",
    proxy: {
      "/api/songsterr": {
        target: "https://www.songsterr.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/songsterr/, ""),
      },
      "/api/chordpro": {
        target: "https://chordpro2.songsterr.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/chordpro/, ""),
      },
      "/api/itunes": {
        target: "https://itunes.apple.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/itunes/, ""),
      },
    },
  },
});
