import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { required, type DB, verify } from "./db.ts";
import { createHash } from "node:crypto";
const client = new S3Client({});
const prefix = "netkit/v1/";
function object(seq: string) {
  return {
    Bucket: required("AUDIT_BUCKET"),
    Key: prefix + seq.padStart(20, "0") + ".json",
  };
}
const serialize = (row: { seq: string; body: string; signature: string }) =>
  JSON.stringify({ seq: row.seq, body: row.body, signature: row.signature });
async function read(seq: string, version?: string) {
  const obj = await client.send(
    new GetObjectCommand({ ...object(seq), VersionId: version }),
  );
  if (
    obj.ObjectLockMode !== "COMPLIANCE" ||
    !obj.VersionId ||
    obj.VersionId === "null" ||
    !obj.ObjectLockRetainUntilDate ||
    obj.ObjectLockRetainUntilDate <= new Date()
  )
    throw Error("Missing active object lock");
  return { data: await obj.Body?.transformToString(), version: obj.VersionId };
}
export async function archive(pool: DB) {
  const days = Number(required("AUDIT_RETENTION_DAYS"));
  if (!Number.isSafeInteger(days) || days < 1) throw Error("Invalid retention");
  const { rows } = await pool.query(
    "SELECT a.* FROM nk.audit a LEFT JOIN nk.archive b USING(seq) WHERE b.seq IS NULL ORDER BY seq LIMIT 100",
  );
  for (const row of rows) {
    const Body = serialize(row);
    try {
      await client.send(
        new PutObjectCommand({
          ...object(row.seq),
          Body,
          IfNoneMatch: "*",
          ChecksumSHA256: createHash("sha256").update(Body).digest("base64"),
          ObjectLockMode: "COMPLIANCE",
          ObjectLockRetainUntilDate: new Date(Date.now() + days * 86400000),
        }),
      );
    } catch (e) {
      if ((e as Error).name !== "PreconditionFailed") throw e;
    }
    const copy = await read(row.seq);
    if (copy.data !== Body) throw Error("Archive mismatch");
    await pool.query(
      "INSERT INTO nk.archive VALUES($1,$2) ON CONFLICT DO NOTHING",
      [row.seq, copy.version],
    );
  }
}
export async function checkArchive(pool: DB) {
  const head = await verify(pool);
  if (!head.signature) throw Error("Empty ledger");
  if (process.env.AUDIT_BUCKET) {
    for (let i = 1n; i <= BigInt(head.seq); i++) {
      const row = (
        await pool.query(
          "SELECT a.*,b.version FROM nk.audit a LEFT JOIN nk.archive b USING(seq) WHERE seq=$1",
          [String(i)],
        )
      ).rows[0];
      if (
        !row.version ||
        (await read(row.seq, row.version)).data !== serialize(row)
      )
        throw Error("Missing or divergent archive at " + i);
    }
    const tail = await client.send(
      new ListObjectsV2Command({
        Bucket: required("AUDIT_BUCKET"),
        Prefix: prefix,
        StartAfter: object(head.seq).Key,
        MaxKeys: 1,
      }),
    );
    if (tail.Contents?.length)
      throw Error("Archive ahead of database. Retry with writes paused.");
  }
  return { ...head, external: !!process.env.AUDIT_BUCKET };
}
