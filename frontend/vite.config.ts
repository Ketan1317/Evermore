import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const { VITE_API_URL } = loadEnv(mode, process.cwd(), "VITE_");
    const api = VITE_API_URL && URL.canParse(VITE_API_URL) ? new URL(VITE_API_URL) : undefined;
    if (!api || api.protocol !== "https:" || api.origin !== VITE_API_URL) {
      throw new Error("Set VITE_API_URL to the HTTPS API origin without a trailing slash.");
    }
  }
  return { plugins: [tailwindcss()] };
});
