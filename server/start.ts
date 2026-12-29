import { build } from "./app.ts";
import { required } from "./db.ts";
const app = await build();
const url = new URL(required("PUBLIC_ORIGIN"));
const host = process.env.NETKIT_BIND || "127.0.0.1";
if (url.protocol === "http:" && host !== "127.0.0.1")
  throw Error("HTTPS reverse proxy required");
await app.listen({ host, port: Number(process.env.PORT || url.port || 4180) });
console.log("NetKit Team " + url.origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void app.close());
