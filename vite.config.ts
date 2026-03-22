import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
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
    },
  },
});
