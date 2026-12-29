import pg, { type PoolClient } from "pg";
import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
import { readFileSync } from "node:fs";
export function required(name: string) {
  const value = process.env[name];
  if (!value) throw Error("Missing " + name);
  return value;
}
export function connection(url: string) {
  const u = new URL(url);
  if (u.search)
    throw Error(
      "Use NETKIT_PG_CA for TLS, omit connection string query parameters",
    );
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  return {
    connectionString: url,
    ssl:
      local && !process.env.NETKIT_PG_CA
        ? false
        : {
            rejectUnauthorized: true,
            ca: process.env.NETKIT_PG_CA
              ? readFileSync(process.env.NETKIT_PG_CA, "utf8")
              : undefined,
          },
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
    application_name: "netkit",
  };
}
export function database() {
  const pool = new pg.Pool({
    ...connection(required("DATABASE_URL")),
    max: 15,
  });
  pool.on("error", () => console.error("Database connection interrupted"));
  return pool;
}
export type DB = pg.Pool;
export const token = () => randomBytes(32).toString("base64url");
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export async function derive(password: string, salt = token()) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 65536, r: 8, p: 1, maxmem: 96 * 1024 * 1024 },
      (e, b) => (e ? reject(e) : resolve(b)),
    ),
  );
  return salt + "." + key.toString("hex");
}
export async function matches(password: string, encoded?: string) {
  const actual = await derive(password, encoded?.split(".")[0]);
  return (
    !!encoded &&
    actual.length === encoded.length &&
    timingSafeEqual(Buffer.from(actual), Buffer.from(encoded))
  );
}
export async function transaction<T>(
  pool: DB,
  fn: (c: PoolClient) => Promise<T>,
) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const value = await fn(c);
    await c.query("COMMIT");
    return value;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
function sign(body: string) {
  const secret = required("AUDIT_KEY");
  if (secret.length < 40) throw Error("AUDIT_KEY too short");
  return createHmac("sha256", secret).update(body).digest("hex");
}
export async function audit(
  c: PoolClient,
  actor: string,
  action: string,
  details: unknown = {},
) {
  await c.query("SELECT pg_advisory_xact_lock(71602001)");
  const prev = (
    await c.query("SELECT * FROM nk.audit ORDER BY seq DESC LIMIT 1")
  ).rows[0];
  if (prev && sign(prev.body) !== prev.signature)
    throw Error("Invalid ledger head");
  const seq = String(BigInt(prev?.seq ?? 0) + 1n);
  const body = JSON.stringify({
    seq,
    previous: prev?.signature ?? null,
    at: new Date().toISOString(),
    actor,
    action,
    details,
  });
  await c.query("INSERT INTO nk.audit VALUES($1,$2,$3)", [
    seq,
    body,
    sign(body),
  ]);
}
export async function verify(db: DB) {
  let previous = null,
    seq = 0n;
  for (;;) {
    const { rows } = await db.query(
      "SELECT * FROM nk.audit WHERE seq>$1 ORDER BY seq LIMIT 250",
      [String(seq)],
    );
    for (const row of rows) {
      const event = JSON.parse(row.body);
      if (
        row.seq !== String(++seq) ||
        event.seq !== row.seq ||
        event.previous !== previous ||
        row.signature !== sign(row.body)
      )
        throw Error("Invalid ledger at " + seq);
      previous = row.signature;
    }
    if (!seq) throw Error("Empty ledger");
    if (rows.length < 250) return { seq: String(seq), signature: previous };
  }
}
