import { defineConfig } from "@playwright/test";
import { platform } from "node:process";
export default defineConfig({
  testMatch: "**/*.spec.js",
  use: { channel: platform === "win32" ? "msedge" : undefined },
  workers: 1,
});
