import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/elastic/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  minify: false,
  target: "node18",
  outDir: "dist"
});
