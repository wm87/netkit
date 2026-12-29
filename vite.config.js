import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

export default defineConfig({
  plugins: [
    {
      name: "netkit-dev-license",
      configureServer(server) {
        server.middlewares.use("/license.txt", (_request, response) => {
          response.setHeader("Content-Type", "text/plain; charset=utf-8");
          response.end(readFileSync("LICENSE"));
        });
      },
    },
  ],
  build: { license: { fileName: "third-party-licenses.txt" } },
});
