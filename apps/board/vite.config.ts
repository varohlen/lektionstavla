import path from "node:path";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  // besok.ts är en kopia från repot besok och ska vara likadan som källan, så den formateras och lintas inte här.
  fmt: { ignorePatterns: ["src/lib/server/besok.ts"] },
  lint: {
    ignorePatterns: ["src/lib/server/besok.ts"],
    options: { typeAware: true, typeCheck: true },
  },
  plugins: [sveltekit()],
  server: {
    fs: {
      allow: [path.resolve("../../")],
    },
  },
});
