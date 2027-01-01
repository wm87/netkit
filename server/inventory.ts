import type { PoolClient } from "pg";
import { scope, validate, type Segment, type Plan } from "../src/plan.ts";

function row(n: Segment) {
  return {
    id: n.id,
    domain: scope(n),
    prefix: n.cidr,
    site_key: n.site.toLowerCase(),
    vlan: n.vlan,
    data: n,
  };
}
const fields =
  "id text,domain text,prefix cidr,site_key text,vlan text,data jsonb";
export async function writeRows(
  c: PoolClient,
  changed: Segment[],
  removed: string[],
) {
  if (removed.length)
    await c.query("DELETE FROM nk.networks WHERE id=ANY($1::text[])", [
      removed,
    ]);
  for (let offset = 0; offset < changed.length; offset += 500) {
    await c.query(
      `INSERT INTO nk.networks(id,domain,prefix,site_key,vlan,data)
     SELECT id,domain,prefix,site_key,vlan,data FROM jsonb_to_recordset($1::jsonb) AS x(${fields})
     ON CONFLICT(id) DO UPDATE SET domain=excluded.domain,prefix=excluded.prefix,
      site_key=excluded.site_key,vlan=excluded.vlan,data=excluded.data
     WHERE nk.networks.data IS DISTINCT FROM excluded.data`,
      [JSON.stringify(changed.slice(offset, offset + 500).map(row))],
    );
  }
}
export async function migrateInventory(c: PoolClient) {
  const old = (
    await c.query("SELECT revision,plan FROM nk.inventory FOR UPDATE")
  ).rows[0];
  if (old.plan !== null) {
    const plan = validate(old.plan);
    await c.query(
      "INSERT INTO nk.history(domain,entry) SELECT COALESCE(item->>'domain','legacy'),item FROM jsonb_array_elements($1::jsonb) item",
      [JSON.stringify(plan.changes ?? [])],
    );
    if ((await c.query("SELECT 1 FROM nk.networks LIMIT 1")).rowCount)
      throw Error("Ambiguous inventory migration");
    await writeRows(c, plan.nets, []);
    const check = await c.query(
      "SELECT COALESCE(jsonb_agg(data ORDER BY seq),'[]'::jsonb)=$1::jsonb AS ok FROM nk.networks",
      [JSON.stringify(plan.nets)],
    );
    if (!check.rows[0].ok) throw Error("Inventory migration mismatch");
    await c.query("UPDATE nk.inventory SET plan=NULL");
  }
  await c.query(
    "ALTER TABLE nk.inventory DROP CONSTRAINT IF EXISTS normalized_inventory",
  );
  await c.query(
    "ALTER TABLE nk.inventory ADD CONSTRAINT normalized_inventory CHECK(plan IS NULL)",
  );
}

export async function readRows(
  c: PoolClient,
  domain: string | null = null,
): Promise<Plan> {
  const result = await c.query(
    "SELECT data FROM nk.networks WHERE $1::text IS NULL OR domain=$1 ORDER BY seq",
    [domain],
  );
  return { version: 1, nets: result.rows.map((r) => r.data) };
}

// Every check in validate() is local to an ID, an intersecting CIDR in the
// same scope, or a VLAN within a site. Load those neighbors before a delta.
export async function affected(
  c: PoolClient,
  delta: { upsert: Segment[]; remove: string[] },
): Promise<Plan> {
  const ids = [...delta.remove, ...delta.upsert.map((n) => n.id)];
  const result = await c.query(
    `WITH incoming AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS x(${fields})),
 candidates AS (
 SELECT id FROM nk.networks WHERE id=ANY($1::text[])
 UNION SELECT n.id FROM incoming i JOIN nk.networks n ON n.domain=i.domain AND n.prefix && i.prefix
 UNION SELECT n.id FROM incoming i JOIN nk.networks n ON n.domain=i.domain AND n.site_key=i.site_key
 AND n.vlan=i.vlan AND n.vlan<>''
 ) SELECT data FROM nk.networks JOIN candidates USING(id) ORDER BY seq`,
    [ids, JSON.stringify(delta.upsert.map(row))],
  );
  return { version: 1, nets: result.rows.map((r) => r.data) };
}
export function inventoryLimit(sandbox = false) {
  const cap = sandbox
    ? 8388608
    : Number(process.env.NETKIT_INVENTORY_BYTES ?? 0);
  if (!Number.isSafeInteger(cap) || cap < 0)
    throw Error("Invalid NETKIT_INVENTORY_BYTES");
  return cap;
}
export async function withinBudget(c: PoolClient, cap: number) {
  if (!cap) return true;
  const row = (
    await c.query(
      "SELECT COALESCE(sum(octet_length(data::text)+1),0) AS bytes FROM nk.networks",
    )
  ).rows[0];
  return Number(row.bytes) + 100 <= cap;
}
