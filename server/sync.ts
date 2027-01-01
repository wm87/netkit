import {
  readRows,
  writeRows,
  inventoryLimit,
  withinBudget,
} from "./inventory.ts";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { database, transaction, audit, required } from "./db.ts";
import {
  target,
  exchange,
  client,
  kea,
  linux,
  type Target,
} from "./connectors.ts";
import { scope, validate, transition } from "../src/plan.ts";
import { ready } from "../src/provision.ts";

const profiles = z
  .array(target)
  .min(1)
  .parse(JSON.parse(await readFile(required("NETKIT_TARGETS"), "utf8")));
const apply = process.argv.includes("--apply");
const interval = z.coerce
  .number()
  .int()
  .min(60)
  .max(86400)
  .parse(process.env.NETKIT_SYNC_SECONDS ?? 300);
const db = database();
async function run(t: Target) {
  const snapshot = await transaction(db, async (c) => {
    const row = (await c.query("SELECT revision FROM nk.inventory FOR SHARE"))
      .rows[0];
    return { revision: row.revision, plan: await readRows(c, scope(t)) };
  });
  const plan = validate(snapshot.plan);
  const meta = {
    target: t.type,
    domain: scope(t),
    revision: snapshot.revision,
  };
  const log = async (action: string, detail: object) => {
    console.log(action, { ...meta, ...detail });
    if (apply)
      await transaction(db, (c) =>
        audit(c, "netkit-sync", action, { ...meta, ...detail }),
      );
  };
  if (t.type === "linux" || t.type === "kea") {
    const nets = ready(plan.nets, t);
    if (!nets.length) throw Error("No approved networks");
    await log("provision.start", { count: nets.length });
    const changes =
      t.type === "linux"
        ? linux(t, apply)
        : await kea(t, nets, client(t), apply);
    await log("provision.finish", { changes });
    return;
  }
  const request = client(t);
  const { added, writes, conflicts } = await exchange(t, plan.nets, request);
  const next = validate({ version: 1, nets: [...plan.nets, ...added] });
  console.log({
    ...meta,
    additions: added.map((n) => n.cidr),
    writes,
    conflicts,
  });
  if (!apply) return;
  if (added.length)
    await transaction(db, async (c) => {
      const result = transition(plan, next, "netkit-sync", true);
      const saved = await c.query(
        "UPDATE nk.inventory SET revision=gen_random_uuid() WHERE revision=$1 RETURNING revision",
        [snapshot.revision],
      );
      if (!saved.rowCount) throw Error("Concurrent plan update");
      if (
        added.some((n) => scope(n) !== scope(t)) ||
        (
          await c.query(
            "SELECT 1 FROM nk.networks WHERE id=ANY($1::text[]) LIMIT 1",
            [added.map((n) => n.id)],
          )
        ).rowCount
      )
        throw Error("Invalid scope or duplicate ID");
      await writeRows(c, next.nets.slice(plan.nets.length), []);
      if (!(await withinBudget(c, inventoryLimit())))
        throw Error("Inventory exceeds budget");
      await c.query(
        "INSERT INTO nk.history(domain,entry) SELECT item->>'domain',item FROM jsonb_array_elements($1::jsonb) item",
        [JSON.stringify(result.changes)],
      );
      await audit(c, "netkit-sync", "inventory.import", {
        ...meta,
        changed: added,
        to: saved.rows[0].revision,
      });
      await c.query("SELECT pg_notify('netkit_update','plan')");
      meta.revision = saved.rows[0].revision;
    });
  for (const write of writes) {
    if (
      !(
        await db.query("SELECT 1 FROM nk.inventory WHERE revision=$1", [
          meta.revision,
        ])
      ).rowCount
    )
      throw Error("Plan changed during sync");
    await log("sync.start", write);
    await request(write.method, write.path, write.body);
    await log("sync.finish", write);
  }
  if (conflicts.length) await log("sync.conflict", { conflicts });
}
const lock = await db.connect();
try {
  if (
    !(await lock.query("SELECT pg_try_advisory_lock(71602004) AS ok")).rows[0]
      .ok
  )
    throw Error("Sync already running");
  do {
    let failed = false;
    for (const profile of profiles)
      try {
        await run(profile);
      } catch (e) {
        failed = true;
        console.error(
          profile.type,
          e instanceof z.ZodError
            ? "Invalid remote response"
            : (e as Error).message,
        );
        if (apply)
          await transaction(db, (c) =>
            audit(c, "netkit-sync", "sync.failed", {
              type: profile.type,
              domain: scope(profile),
            }),
          );
      }
    if (!process.argv.includes("--watch")) {
      if (failed) process.exitCode = 1;
      break;
    }
    await wait(interval * 1000);
  } while (process.argv.includes("--watch"));
} finally {
  lock.release(true);
  await db.end();
}
