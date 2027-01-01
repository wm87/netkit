import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { parseEnv } from "node:util";
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import { migrate } from "../server/migrate.ts";
import { connection } from "../server/db.ts";
import { writeRows } from "../server/inventory.ts";
import { example } from "../src/example.ts";
import assert from "node:assert/strict";

const mode = process.argv[2],
  test = mode === "test";
if (!["init", "test", "status", "sync", "async"].includes(mode))
  throw Error("init | test | status | sync | async");
const token = () => randomBytes(32).toString("hex");
const project = test ? "nk-qa-" + token().slice(0, 12) : "netkit-replica";
const file = ".private/" + project + ".env";
if (test || mode === "init") {
  await mkdir(".private", { recursive: true, mode: 0o700 });
  await writeFile(
    file,
    [
      "NK_DB_OWNER=" + token(),
      "NK_REPL_PASSWORD=" + token(),
      "NK_RUNTIME=" + token(),
      "NK_ADMIN=" + token(),
      "AUDIT_KEY=" + token(),
      "NK_PRIMARY_PORT=" + (test ? "0" : "15497"),
      "NK_STANDBY_PORT=" + (test ? "0" : "15498"),
    ].join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
}
const config = parseEnv(await readFile(file, "utf8"));
function docker(args, capture = false) {
  const r = spawnSync(
    "docker",
    [
      "compose",
      "-p",
      project,
      "--env-file",
      file,
      "-f",
      "compose.replica.yml",
      ...args,
    ],
    {
      env: { ...process.env, ...config },
      encoding: "utf8",
      stdio: capture ? "pipe" : "inherit",
      windowsHide: true,
    },
  );
  if (r.status !== 0) throw Error("Docker Compose " + args[0] + " failed");
  return r.stdout?.trim();
}
function url(service) {
  const address = docker(["port", service, "5432"], true);
  if (!/^127\.0\.0\.1:\d+$/.test(address))
    throw Error("Expected loopback binding");
  return (
    "postgres://postgres:" + config.NK_DB_OWNER + "@" + address + "/netkit"
  );
}
try {
  if (test || mode === "init")
    try {
      docker(["up", "-d", "--wait", "--wait-timeout", "180"]);
    } catch (e) {
      if (test) docker(["logs", "--tail", "20", "standby"]);
      throw e;
    }
  const source = url("primary"),
    target = mode === "async" ? source : url("standby");
  if (test || mode === "init") {
    process.env.AUDIT_KEY = config.AUDIT_KEY;
    await migrate(source, config.NK_RUNTIME, config.NK_ADMIN);
  }
  const a = new pg.Pool(connection(source)),
    b = new pg.Pool(connection(target));
  try {
    if (mode === "async") {
      await a.query("ALTER SYSTEM RESET synchronous_standby_names");
      await a.query("SELECT pg_reload_conf()");
      for (let i = 0; i < 60; i++) {
        if (
          (
            await a.query(
              "SELECT current_setting('synchronous_standby_names') AS names",
            )
          ).rows[0].names === ""
        )
          break;
        await wait(250);
      }
      assert.equal(
        (
          await a.query(
            "SELECT current_setting('synchronous_standby_names') AS names",
          )
        ).rows[0].names,
        "",
      );
      console.log("Asynchronous mode enabled");
    } else {
      if (test || mode === "sync") {
        assert.equal(
          (await b.query("SELECT pg_is_in_recovery() AS ok")).rows[0].ok,
          true,
        );
        assert.equal(
          (
            await a.query(
              "SELECT count(*)::int AS n FROM pg_stat_replication WHERE application_name='netkit_standby' AND state='streaming'",
            )
          ).rows[0].n,
          1,
        );
        await a.query(
          "ALTER SYSTEM SET synchronous_standby_names = 'FIRST 1 (netkit_standby)'",
        );
        await a.query("SELECT pg_reload_conf()");
        for (let i = 0; i < 60; i++) {
          if (
            (
              await a.query(
                "SELECT 1 FROM pg_stat_replication WHERE application_name='netkit_standby' AND sync_state='sync'",
              )
            ).rowCount
          )
            break;
          await wait(250);
        }
        assert.equal(
          (
            await a.query(
              "SELECT count(*)::int AS n FROM pg_stat_replication WHERE sync_state='sync'",
            )
          ).rows[0].n,
          1,
        );
      }
      if (test) {
        const c = await a.connect();
        try {
          await c.query("SET synchronous_commit='remote_apply'");
          await writeRows(c, example.nets, []);
        } finally {
          c.release();
        }
      }
      const position = (
        await a.query("SELECT pg_current_wal_flush_lsn() AS pos")
      ).rows[0].pos;
      let ready = false;
      for (let i = 0; i < 60; i++) {
        const check = await b.query(
          "SELECT pg_is_in_recovery() AND pg_last_wal_replay_lsn()>=$1::pg_lsn AND current_setting('transaction_read_only')='on' AS ok",
          [position],
        );
        if (check.rows[0].ok) {
          ready = true;
          break;
        }
        await wait(500);
      }
      assert.ok(ready, "Standby behind or writable");
      assert.ok(
        (
          await a.query(
            "SELECT 1 FROM pg_stat_replication WHERE application_name='netkit_standby' AND state='streaming'",
          )
        ).rowCount,
      );
      if (test) {
        const rows = (
          await b.query("SELECT data FROM nk.networks ORDER BY seq")
        ).rows.map((r) => r.data);
        assert.deepEqual(rows, example.nets);
        await assert.rejects(b.query("DELETE FROM nk.networks WHERE false"), {
          code: "25006",
        });
      }
      console.log(
        "Read-only standby streaming. Replayed through",
        position,
        (
          await a.query(
            "SELECT sync_state FROM pg_stat_replication WHERE application_name='netkit_standby'",
          )
        ).rows[0].sync_state,
      );
      if (test) {
        // Only fence and promote disposable CI instances. Remove the stopped
        // primary before promotion so restart policies cannot revive it.
        await a.end();
        docker(["stop", "primary"]);
        docker(["rm", "-f", "primary"]);
        assert.equal(docker(["ps", "-aq", "primary"], true), "");
        assert.equal(
          (await b.query("SELECT pg_promote(true,30) AS ok")).rows[0].ok,
          true,
        );
        assert.deepEqual(
          (await b.query("SELECT data FROM nk.networks ORDER BY seq")).rows.map(
            (r) => r.data,
          ),
          example.nets,
        );
        const result = await b.query(
          "UPDATE nk.inventory SET revision=gen_random_uuid() RETURNING revision",
        );
        assert.equal(result.rowCount, 1);
        console.log(
          "Synchronous commit, fenced primary, promoted standby and verified write",
        );
      }
      if (mode === "init") {
        const runtime = new URL(source);
        runtime.username = "netkit_runtime";
        runtime.password = config.NK_RUNTIME;
        await writeFile(
          ".private/replica-runtime.env",
          "PUBLIC_ORIGIN=http://127.0.0.1:4180\nDATABASE_URL=" +
            runtime.href +
            "\nAUDIT_KEY=" +
            config.AUDIT_KEY +
            "\n",
          { flag: "wx", mode: 0o600 },
        );
      }
    }
  } finally {
    await Promise.all([a.ending ? undefined : a.end(), b.end()]);
  }
} finally {
  if (test) {
    docker(["down", "--volumes"]);
    await unlink(file);
  }
}
