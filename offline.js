import { readFile, readdir, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import sharp from "sharp";
const svg = await readFile("public/logo.svg", "utf8");
for (const size of [192, 512])
  await sharp(Buffer.from(svg))
    .resize(size)
    .png()
    .toFile("dist/icon" + size + ".png");
await sharp(Buffer.from(svg.replace('rx="110"', 'rx="0"')))
  .png()
  .toFile("dist/mask512.png");
const files = [
  "/font-licenses.txt",
  "/index.html",
  "/manifest.webmanifest",
  "/icon192.png",
  "/icon512.png",
  "/mask512.png",
  "/logo.svg",
  ...(await readdir("dist/assets")).map((x) => "/assets/" + x),
];
const hash = createHash("sha256");
const fonts = [
  "dejavu-fonts-ttf",
  "@fontsource-variable/inter",
  "@fontsource/jetbrains-mono",
];
await writeFile(
  "dist/font-licenses.txt",
  (
    await Promise.all(
      fonts.map(
        async (name) =>
          name +
          "\n" +
          (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
      ),
    )
  ).join("\n\n"),
);
for (const path of files)
  hash.update(path).update(await readFile("dist" + path));
const worker = await readFile("worker.js", "utf8");
await writeFile(
  "dist/sw.js",
  'const version="netkit-' +
    hash.update(worker).digest("hex") +
    '",files=' +
    JSON.stringify(files) +
    ";\n" +
    worker,
);
