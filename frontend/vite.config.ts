import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// בפיתוח: הממשק ב-5174, וכל בקשה ל-/api מועברת לשרת ה-Python ב-8010
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, proxy: { "/api": "http://127.0.0.1:8010" } },
});
