import { readFile, readdir, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import sharp from "sharp";
const demo = process.argv[2] === "demo";
const out = demo ? ".demo" : "dist";
const base = demo ? "/netkit-demo/" : "/";
const license = await readFile("LICENSE", "utf8");
await writeFile(out + "/license.txt", license);
if (demo) await writeFile(out + "/LICENSE", license);
if (demo) {
  await writeFile(out + "/.nojekyll", "");
  const manifest = JSON.parse(
    await readFile("public/manifest.webmanifest", "utf8"),
  );
  manifest.id = manifest.scope = manifest.start_url = base;
  manifest.name = "NetKit Live-Demo";
  manifest.short_name = "NetKit Demo";
  for (const icon of manifest.icons) icon.src = base + icon.src.slice(1);
  await writeFile(out + "/manifest.webmanifest", JSON.stringify(manifest));
}
const svg = await readFile("public/logo.svg", "utf8");
for (const size of [192, 512])
  await sharp(Buffer.from(svg))
    .resize(size)
    .png()
    .toFile(out + "/icon" + size + ".png");
await sharp(Buffer.from(svg.replace('rx="110"', 'rx="0"')))
  .png()
  .toFile(out + "/mask512.png");
const files = [
  "/license.txt",
  "/third-party-licenses.txt",
  "/font-licenses.txt",
  "/index.html",
  "/manifest.webmanifest",
  "/icon192.png",
  "/icon512.png",
  "/mask512.png",
  "/logo.svg",
  ...(await readdir(out + "/assets")).map((x) => "/assets/" + x),
];
const hash = createHash("sha256");
const fonts = [
  "dejavu-fonts-ttf",
  "@fontsource-variable/inter",
  "@fontsource/jetbrains-mono",
];
await writeFile(
  out + "/font-licenses.txt",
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
for (const path of files) hash.update(path).update(await readFile(out + path));
const worker = await readFile("worker.js", "utf8");
await writeFile(
  out + "/sw.js",
  "const base=" +
    JSON.stringify(base) +
    ',prefix="netkit:' +
    base +
    ':",version=prefix+"' +
    hash.update(worker).digest("hex") +
    '",files=' +
    JSON.stringify(files.map((file) => base + file.slice(1))) +
    ";\n" +
    worker,
);
