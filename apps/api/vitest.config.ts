import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // painel/src: lógica pura do painel (lib/*.test.ts), sem DOM.
    include: ["test/**/*.test.ts", "painel/src/**/*.test.ts"],
    environment: "node",
  },
});
