import { migrateInventory } from "./inventory.ts";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { connection, derive, audit, transaction, required } from "./db.ts";
import { pathToFileURL } from "node:url";
export async function migrate(url: string, password: string, admin: string) {
  if (!/^[a-zA-Z0-9_-]{32,128}$/.test(password) || admin.length < 16)
    throw Error("Invalid bootstrap credentials");
  const db = new pg.Pool(connection(url));
  try {
    await transaction(db, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(71602002)");
      const { rowCount } = await c.query(
        "SELECT 1 FROM pg_roles WHERE rolname='netkit_runtime'",
      );
      if (!rowCount)
        await c.query(
          "CREATE ROLE netkit_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '" +
            password +
            "'",
        );
      else {
        const role = (
          await c.query(
            "SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname='netkit_runtime'",
          )
        ).rows[0];
        if (role.rolsuper || role.rolcreatedb || role.rolcreaterole)
          throw Error("Excess privileges");
      }
      await c.query(
        await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
      );
      await migrateInventory(c);
      const { rows } = await c.query(
        "INSERT INTO nk.accounts(provider,subject,label,password,role) VALUES('local','admin','admin',$1,'admin') ON CONFLICT DO NOTHING RETURNING id",
        [await derive(admin)],
      );
      if (rows.length)
        await audit(c, "bootstrap", "account.created", {
          id: rows[0].id,
          role: "admin",
        });
    });
  } finally {
    await db.end();
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  await migrate(
    required("OWNER_URL"),
    required("RUNTIME_PASSWORD"),
    required("INITIAL_ADMIN_PASSWORD"),
  );
