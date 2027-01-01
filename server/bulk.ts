import { networks } from "../src/network-lines.ts";
import { validate, transition, type Segment } from "../src/plan.ts";
import { transaction, audit, type DB } from "./db.ts";
import {
  affected,
  writeRows,
  inventoryLimit,
  withinBudget,
} from "./inventory.ts";

export async function ingest(
  db: DB,
  source: AsyncIterable<Uint8Array>,
  apply = false,
) {
  const dry = Error("preview");
  let count = 0;
  try {
    await transaction(db, async (c) => {
      const from = (
        await c.query("SELECT revision FROM nk.inventory FOR UPDATE")
      ).rows[0].revision;
      let batch: Segment[] = [],
        size = 0;
      const flush = async () => {
        const before = await affected(c, { upsert: batch, remove: [] });
        validate({ version: 1, nets: [...before.nets, ...batch] });
        const added = transition(
          { version: 1, nets: [] },
          { version: 1, nets: batch },
          "netkit-bulk",
          false,
        );
        await writeRows(c, batch, []);
        await c.query(
          "INSERT INTO nk.history(domain,entry) SELECT item->>'domain',item FROM jsonb_array_elements($1::jsonb) item",
          [JSON.stringify(added.changes)],
        );
        if (apply)
          await audit(c, "netkit-bulk", "inventory.batch", {
            from,
            offset: count,
            changed: batch,
          });
        count += batch.length;
        batch = [];
        size = 0;
      };
      for await (const n of networks(source)) {
        n.state = "pending";
        size += JSON.stringify(n).length;
        batch.push(n);
        if (batch.length >= 100 || size >= 1048576) await flush();
      }
      if (batch.length) await flush();
      if (!(await withinBudget(c, inventoryLimit())))
        throw Error("Inventory exceeds budget");
      if (!apply) throw dry;
      const to = (
        await c.query(
          "UPDATE nk.inventory SET revision=gen_random_uuid() RETURNING revision",
        )
      ).rows[0].revision;
      await audit(c, "netkit-bulk", "inventory.import", { from, to, count });
      await c.query("SELECT pg_notify('netkit_update','plan')");
    });
  } catch (e) {
    if (e !== dry) throw e;
  }
  return count;
}
