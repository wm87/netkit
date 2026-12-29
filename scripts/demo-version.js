import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";

// Hash the same build inputs in the Linux container and on the CI runner.
const hash = createHash("sha256");
function include(path) {
  const data = readFileSync(path);
  hash.update(JSON.stringify([path, data.length])).update(data);
}
function tree(root) {
  const entries = readdirSync(root, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = posix.join(root, entry.name);
    if (entry.isDirectory()) tree(path);
    else include(path);
  }
}
for (const root of ["src", "server", "public"]) tree(root);
for (const file of [
  "package.json",
  "package-lock.json",
  "index.html",
  "offline.js",
  "worker.js",
  "tsconfig.json",
  "vite.config.js",
  "LICENSE",
  "Dockerfile",
  "README.md",
  "scripts/demo-version.js",
])
  include(file);
console.log("sha256-" + hash.digest("hex"));
