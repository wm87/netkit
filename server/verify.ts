import { database } from "./db.ts";
import { checkArchive } from "./archive.ts";
const db = database();
try {
  console.log(await checkArchive(db));
} finally {
  await db.end();
}
