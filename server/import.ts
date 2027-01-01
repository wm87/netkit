import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { ingest } from "./bulk.ts";
import { database } from "./db.ts";
const [file, flag, ...extra] = process.argv.slice(2);
if (
  !file ||
  extra.length ||
  (flag !== undefined && flag !== "--apply") ||
  !(await stat(file)).isFile()
)
  throw Error("npm run team:import -- file.ndjson [--apply]");
const db = database();
try {
  const count = await ingest(db, createReadStream(file), flag === "--apply");
  console.log(
    flag ? "Imported pending networks" : "Validated, rolled back",
    count,
  );
} finally {
  await db.end();
}
