import { writeRows } from "./inventory.ts";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import { build } from "./app.ts";
import {
  token,
  derive,
  transaction,
  audit,
  connection,
  required,
} from "./db.ts";
import { migrate } from "./migrate.ts";
import { demoAccounts, demoPassword } from "../src/demo-accounts.ts";
import { example } from "../src/example.ts";
import { validate } from "../src/plan.ts";

// This entry point owns a fresh, container-local PostgreSQL cluster only.
// Neither the regular database nor an external identity provider is accepted.
for (const name of [
  "DATABASE_URL",
  "OWNER_URL",
  "AD_URL",
  "OIDC_ISSUER",
  "AUDIT_BUCKET",
  "AUDIT_KEY",
  "PGHOST",
  "PGSERVICE",
  "PGOPTIONS",
])
  if (process.env[name]) throw Error("External services disabled");
if (process.env.RENDER === "true") {
  const url = required("RENDER_EXTERNAL_URL");
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(url))
    throw Error("Invalid Render origin");
  process.env.PUBLIC_ORIGIN = url;
  process.env.DEMO_RELEASE = required("RENDER_GIT_COMMIT");
}
const origin = required("PUBLIC_ORIGIN");
const release =
  process.env.DEMO_RELEASE ?? readFileSync("demo-version", "utf8").trim();
const port = Number(process.env.PORT ?? 4191);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error("Invalid demo port");
const interval = Number(process.env.RESET_SECONDS ?? 1800);
if (!Number.isInteger(interval) || interval < 15 || interval > 86400)
  throw Error("Invalid reset interval");
const tmp = mkdtempSync("/tmp/netkit-");
const data = tmp + "/pg",
  pw = tmp + "/pw";
const owner = token(),
  password = token();
writeFileSync(pw, owner, { mode: 0o600 });
execFileSync(
  "initdb",
  [
    "-D",
    data,
    "-U",
    "postgres",
    "--auth=scram-sha-256",
    "--pwfile=" + pw,
    "--locale=C",
    "--encoding=UTF8",
    "--no-sync",
  ],
  { stdio: "inherit" },
);
execFileSync(
  "pg_ctl",
  [
    "-D",
    data,
    "-l",
    tmp + "/db.log",
    "-o",
    "-h 127.0.0.1 -k " +
      tmp +
      " -c shared_buffers=24MB -c max_connections=35 -c max_wal_size=128MB -c min_wal_size=32MB",
    "-w",
    "start",
  ],
  { stdio: "inherit" },
);
const local = "@127.0.0.1:5432/";
const admin = "postgres://postgres:" + owner + local;
const db = new pg.Pool(connection(admin + "postgres"));
process.env.LOCAL_LOGIN = "on";
const credentials = await derive(demoPassword);
const originUrl = new URL(origin);
if (originUrl.protocol !== "https:" && origin !== "http://127.0.0.1:4191")
  throw Error("Use HTTPS or local demo");
for (;;) {
  const name = "demo_" + randomBytes(12).toString("hex");
  await db.query("CREATE DATABASE " + name);
  process.env.AUDIT_KEY = token();
  process.env.DATABASE_URL =
    "postgres://netkit_runtime:" + password + local + name;
  await migrate(admin + name, password, demoPassword);
  const seed = new pg.Pool(connection(admin + name));
  await transaction(seed, async (c) => {
    for (const role of demoAccounts)
      if (role !== "admin")
        await c.query(
          "INSERT INTO nk.accounts(provider,subject,label,password,role) VALUES('local',$1,$1,$2,$1)",
          [role, credentials],
        );
    await writeRows(c, validate(example).nets, []);
    await audit(c, "demo", "demo.initialized", {
      accounts: demoAccounts,
      sites: ["Berlin", "Hamburg"],
    });
  });
  await seed.end();
  const resetAt = Date.now() + interval * 1000;
  const app = await build({
    resetAt,
    release,
  });
  await app.listen({ host: "0.0.0.0", port });
  console.log("Sandbox ready until", new Date(resetAt).toISOString());
  await wait(Math.max(0, resetAt - Date.now()));
  await app.close();
  await db.query("DROP DATABASE " + name);
}
