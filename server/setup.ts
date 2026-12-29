import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { token } from "./db.ts";
import { migrate } from "./migrate.ts";
const name = "netkit-pg-" + (process.env.NETKIT_INSTANCE ?? "team");
if (!/^netkit-pg-[a-z0-9-]+$/.test(name)) throw Error("Invalid instance");
const port = Number(process.env.NETKIT_DB_PORT ?? 15482);
const dir = ".private/" + name;
await mkdir(dir, { recursive: true, mode: 0o700 });
async function secret(file: string) {
  const path = dir + "/" + file;
  try {
    await writeFile(path, token(), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  return (await readFile(path, "utf8")).trim();
}
const owner = await secret("owner"),
  runtime = await secret("runtime"),
  admin = await secret("admin"),
  key = await secret("audit");
const docker = (...args: string[]) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    env: { ...process.env, POSTGRES_PASSWORD: owner },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
if (
  !docker(
    "ps",
    "-a",
    "--filter",
    "name=^/" + name + "$",
    "--format",
    "{{.Names}}",
  )
) {
  docker(
    "run",
    "-d",
    "--name",
    name,
    "--label",
    "app=netkit",
    "-p",
    "127.0.0.1:" + port + ":5432",
    "-e",
    "POSTGRES_PASSWORD",
    "-e",
    "POSTGRES_DB=netkit",
    "-v",
    name + ":/var/lib/postgresql",
    "postgres:18-alpine",
  );
} else {
  if (
    docker("inspect", "--format", '{{index .Config.Labels "app"}}', name) !==
    "netkit"
  )
    throw Error("Name collision");
  docker("start", name);
}
for (let n = 0; n < 60; n++) {
  try {
    docker(
      "exec",
      name,
      "pg_isready",
      "-h",
      "127.0.0.1",
      "-U",
      "postgres",
      "-d",
      "netkit",
    );
    break;
  } catch {
    await wait(1000);
  }
}
const suffix = "@127.0.0.1:" + port + "/netkit";
process.env.AUDIT_KEY = key;
await migrate("postgres://postgres:" + owner + suffix, runtime, admin);
const path = process.env.NETKIT_INSTANCE
  ? dir + "/team.env"
  : ".private/team.env";
try {
  await writeFile(
    path,
    "DATABASE_URL=postgres://netkit_runtime:" +
      runtime +
      suffix +
      "\nAUDIT_KEY=" +
      key +
      "\nPUBLIC_ORIGIN=http://127.0.0.1:4180\n",
    { flag: "wx", mode: 0o600 },
  );
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
}
console.log(
  "PostgreSQL ready. Initial admin credential file: " + dir + "/admin",
);
