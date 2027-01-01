import { ingest } from "./bulk.ts";
import pg from "pg";
import { connection } from "./db.ts";
import { example } from "../src/example.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { chromium } from "@playwright/test";
import { build } from "./app.ts";
import { migrate } from "./migrate.ts";
import { database, token, verify, required } from "./db.ts";
import { mapGroups } from "./auth.ts";
import { createServer } from "node:net";
import { identityCheck } from "./identity-test.ts";
test("Team · PostgreSQL, permissions, browser sync, conflict, logout and audit", async () => {
  const ci = process.env.NETKIT_TEST_OWNER;
  let admin: string;
  if (ci) {
    const url = new URL(ci);
    assert.equal(url.pathname, "/netkit_test");
    assert.equal(url.hostname, "127.0.0.1");
    const runtime = token();
    admin = token();
    process.env.AUDIT_KEY = token();
    await migrate(ci, runtime, admin);
    const owner = new pg.Pool(connection(ci));
    try {
      const rollback = await readFile(
        new URL("./legacy-inventory.sql", import.meta.url),
        "utf8",
      );
      await owner.query(rollback);
      await owner.query("UPDATE nk.inventory SET plan=$1", [example]);
      await migrate(ci, runtime, admin);
      await migrate(ci, runtime, admin);
      const converted = (
        await owner.query("SELECT data FROM nk.networks ORDER BY seq")
      ).rows.map((r) => r.data);
      assert.deepEqual(
        converted.map((n) => n.id),
        example.nets.map((n) => n.id),
      );
      assert.equal(
        (await owner.query("SELECT plan FROM nk.inventory")).rows[0].plan,
        null,
      );
      await owner.query(rollback);
      assert.deepEqual(
        (await owner.query("SELECT plan FROM nk.inventory")).rows[0].plan.nets,
        converted,
      );
      await owner.query("UPDATE nk.inventory SET plan=$1", [
        { version: 1, nets: [] },
      ]);
      await migrate(ci, runtime, admin);
    } finally {
      await owner.end();
    }
    url.username = "netkit_runtime";
    url.password = runtime;
    process.env.DATABASE_URL = url.href;
  } else {
    const path = ".private/netkit-pg-test/";
    Object.assign(
      process.env,
      parseEnv(await readFile(path + "team.env", "utf8")),
    );
    assert.equal(new URL(required("DATABASE_URL")).port, "15483");
    admin = await readFile(path + "admin", "utf8");
  }
  delete process.env.AUDIT_BUCKET;
  delete process.env.OIDC_ISSUER;
  delete process.env.AD_URL;
  delete process.env.AD_CA;
  delete process.env.LOCAL_LOGIN;
  process.env.OIDC_GROUPS = JSON.stringify({
    network: "editor",
    support: "viewer",
  });
  assert.equal(mapGroups("OIDC", ["network", "support"]), "editor");
  assert.throws(() => mapGroups("OIDC", []));
  const socket = createServer();
  await new Promise<void>((r) => socket.listen(0, "127.0.0.1", r));
  const address = socket.address();
  if (!address || typeof address === "string") throw Error("port");
  const port = address.port;
  await new Promise<void>((r) => socket.close(() => r()));
  const origin = (process.env.PUBLIC_ORIGIN = "http://127.0.0.1:" + port);
  const app = await build(),
    db = database();
  await app.listen({ host: "127.0.0.1", port });
  const browser = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
  });
  try {
    const a = await browser.newPage(),
      b = await browser.newPage();
    const name = "team" + Date.now();
    const login = async (page: typeof a, user: string, password: string) => {
      page.setDefaultTimeout(7500);
      await page.goto(origin);
      await page.locator("[name=name]").fill(user);
      await page.locator("[name=password]").fill(password);
      await page.locator("form button").click();
      await page.getByText("IPAM", { exact: true }).click();
    };
    const request = async (
      page: typeof a,
      method: string,
      path: string,
      data?: unknown,
    ) =>
      page.request.fetch(origin + "/api/" + path, {
        method,
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "X-NetKit": "1",
        },
        data,
      });
    assert.equal((await request(a, "GET", "plan")).status(), 401);
    await login(a, "admin", admin);
    const logo = await a.request.get(origin + "/logo.svg");
    assert.equal(logo.status(), 200);
    assert.match(logo.headers()["content-type"], /image\/svg/);
    const partial = await a.request.get(origin + "/logo.svg", {
      headers: { Range: "bytes=0-9" },
    });
    assert.equal(partial.status(), 206);
    assert.equal((await partial.body()).length, 10);
    assert.equal(
      (await a.request.get(origin + "/assets/missing.js")).status(),
      404,
    );
    const before = await (await request(a, "GET", "plan")).json();
    assert.equal(
      (await (await request(a, "GET", "plan?known=" + before.revision)).json())
        .plan,
      null,
    );
    const created = await request(a, "POST", "users", {
      name,
      access: "viewer",
    });
    assert.equal(created.status(), 200);
    const password = (await created.json()).password;
    await login(b, name, password);
    await b.locator(".planner .actions:visible").waitFor();
    assert.equal((await request(b, "PUT", "plan", before)).status(), 403);
    assert.equal((await request(b, "GET", "admin")).status(), 403);
    assert.equal((await request(b, "GET", "audit")).status(), 403);
    assert.equal(
      (await a.request.put(origin + "/api/plan", { data: before })).status(),
      403,
    );
    await a.getByText("Netz anlegen", { exact: true }).click();
    await a.locator("[name=site]").fill(name);
    await a.locator("[name=name]").fill("LAN");
    await a.locator("[name=cidr]").fill("10.0.0.0/24");
    await a.getByText("Speichern", { exact: true }).click();
    await b
      .locator(".directory button")
      .filter({ hasText: name + " · LAN" })
      .first()
      .waitFor({ timeout: 6000 });
    assert.equal((await request(a, "PUT", "plan", before)).status(), 409);
    const info = await (await request(a, "GET", "admin")).json();
    const u = info.users.find((v: { label: string }) => v.label === name);
    assert.equal(
      (
        await request(a, "PATCH", "users", {
          ...u,
          access: "editor",
          tenant: name,
          vrf: "blue",
        })
      ).status(),
      200,
    );
    assert.equal((await request(b, "GET", "plan")).status(), 401);
    const editor = await browser.newPage();
    await login(editor, name, password);
    const draft = await (await request(editor, "GET", "plan")).json();
    assert.deepEqual(draft.plan.nets, []);
    const subnet = {
      id: name,
      name,
      site: name,
      tenant: name,
      vrf: "blue",
      cidr: "2001:db8:40::/64",
      vlan: "2",
      dns: "",
      gateway: "",
      pools: [],
      hosts: [],
      state: "approved",
    };
    draft.plan.nets.push(subnet);
    assert.equal((await request(editor, "PUT", "plan", draft)).status(), 403);
    subnet.state = "pending";
    for (const foreign of [{ tenant: "" }, { vrf: "red" }]) {
      assert.equal(
        (
          await request(editor, "PUT", "plan", {
            revision: draft.revision,
            plan: { version: 1, nets: [{ ...subnet, ...foreign }] },
          })
        ).status(),
        403,
      );
    }
    const createdPlan = await request(editor, "PUT", "plan", draft);
    assert.equal(createdPlan.status(), 200);
    const approval = await createdPlan.json();
    approval.plan.nets.at(-1).state = "approved";
    assert.equal(
      (await request(editor, "PUT", "plan", approval)).status(),
      403,
    );
    const global = await (await request(a, "GET", "plan")).json();
    assert.ok(
      global.plan.nets.some(
        (s: { site: string; cidr: string }) =>
          s.site === name && s.cidr === "10.0.0.0/24",
      ),
    );
    global.plan.nets.find((s: { id: string }) => s.id === name).state =
      "approved";
    const approved = await request(a, "PUT", "plan", global);
    assert.equal(approved.status(), 200);
    assert.equal((await approved.json()).plan.changes.at(-1).id, name);
    const scoped = await (await request(editor, "GET", "history")).json();
    assert.equal(scoped.length, 2);
    assert.ok(
      scoped.every((r: { entry: { id: string } }) => r.entry.id === name),
    );
    assert.equal(
      (await (await request(editor, "GET", "plan")).json()).plan.nets.length,
      1,
    );
    assert.equal((await request(a, "PUT", "plan", approval)).status(), 409);
    const bulk = await (await request(editor, "GET", "plan")).json();
    for (let i = 0; i < 1100; i++)
      bulk.plan.nets.push({
        ...subnet,
        id: name + "-" + i,
        vlan: "",
        state: "pending",
        cidr: "2001:db8:41:" + i.toString(16) + "::/64",
      });
    assert.ok(JSON.stringify(bulk).length > 128000);
    assert.equal((await request(editor, "PUT", "plan", bulk)).status(), 200);
    const newest = await (await request(editor, "GET", "history")).json();
    assert.equal(newest.length, 100);
    const older = await (
      await request(editor, "GET", "history?before=" + newest.at(-1).seq)
    ).json();
    assert.equal(older.length, 100);
    assert.ok(BigInt(older[0].seq) < BigInt(newest.at(-1).seq));
    const firstPage = await (
      await request(editor, "GET", "networks?limit=10")
    ).json();
    assert.equal(firstPage.total, 1101);
    assert.equal(firstPage.next, 10);
    assert.ok(
      firstPage.nets.every((n: { tenant: string }) => n.tenant === name),
    );
    const directory = await browser.newPage({
      storageState: await editor.context().storageState(),
    });
    let fullReads = 0;
    directory.on("request", (r) => {
      if (new URL(r.url()).pathname === "/api/plan") fullReads++;
    });
    await directory.goto(origin + "/#suite/directory");
    await directory.locator(".net-directory tbody tr").first().waitFor();
    assert.equal(
      await directory.locator(".net-directory tbody tr").count(),
      50,
    );
    await directory
      .locator(".net-directory input[type=search]")
      .fill("2001:db8:41:2::");
    await directory.locator(".net-directory button.run").click();
    await directory
      .locator(".net-directory tbody")
      .getByText("2001:db8:41:2::/64", { exact: true })
      .waitFor();
    assert.equal(await directory.locator(".net-directory tbody tr").count(), 1);
    assert.equal(fullReads, 0);
    await directory.close();
    const pageUrl = "networks?start=10&limit=10&revision=" + firstPage.revision;
    const began = performance.now();
    const pages = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        request(i % 2 ? a : editor, "GET", pageUrl),
      ),
    );
    for (const result of pages) {
      assert.equal(result.status(), 200);
      assert.equal((await result.json()).nets.length, 10);
    }
    console.log(
      "24 parallel page reads (ms)",
      Math.round(performance.now() - began),
    );
    const delta = {
      revision: firstPage.revision,
      delta: { upsert: [], remove: [name + "-0"] },
    };
    assert.equal((await request(editor, "PUT", "plan", delta)).status(), 403);
    const competing = await Promise.all(
      Array.from({ length: 6 }, () => request(a, "PUT", "plan", delta)),
    );
    assert.deepEqual(
      competing.map((r) => r.status()).sort(),
      [200, 409, 409, 409, 409, 409],
    );
    assert.equal((await request(editor, "GET", pageUrl)).status(), 409);
    const current = await (await request(editor, "GET", "networks")).json();
    assert.equal(current.total, 1100);
    const item = {
      ...subnet,
      id: name + "-added",
      vlan: "",
      state: "pending",
      cidr: "2001:db8:42::/64",
    };
    const patch = (upsert: unknown[]) =>
      request(editor, "PUT", "plan", {
        revision: current.revision,
        delta: { remove: [], upsert },
      });
    assert.equal((await patch([item, item])).status(), 422);
    assert.equal((await patch([{ ...item, tenant: "outside" }])).status(), 403);
    assert.equal(
      (await patch([{ ...item, cidr: "2001:db8:41:2::/65" }])).status(),
      422,
    );
    const createdDelta = await patch([item]);
    assert.equal(createdDelta.status(), 200);
    assert.equal((await createdDelta.json()).changes.at(-1).id, item.id);
    const search = await (
      await request(editor, "GET", "networks?q=2001:db8:42:")
    ).json();
    assert.equal(search.total, 1);
    assert.equal(search.nets[0].id, item.id);
    assert.equal(
      (await db.query("SELECT plan FROM nk.inventory")).rows[0].plan,
      null,
    );
    if (ci) {
      const records = Array.from({ length: 105 }, (_, i) => ({
        ...item,
        id: name + "-bulk-" + i,
        state: "approved",
        cidr: "2001:db8:43:" + i.toString(16) + "::/64",
      }));
      async function* lines(items: unknown[]) {
        for (const row of items) yield Buffer.from(JSON.stringify(row) + "\n");
      }
      const snapshot = async () =>
        (
          await db.query(
            "SELECT revision, (SELECT count(*) FROM nk.networks) AS n,(SELECT count(*) FROM nk.audit) AS a,(SELECT count(*) FROM nk.history) AS h FROM nk.inventory",
          )
        ).rows[0];
      const initial = await snapshot();
      assert.equal(await ingest(db, lines(records)), 105);
      assert.deepEqual(await snapshot(), initial);
      for (const bad of [records[0], { ...records[0], id: "other" }, null]) {
        await assert.rejects(ingest(db, lines([...records, bad]), true));
        assert.deepEqual(await snapshot(), initial);
      }
      assert.equal(await ingest(db, lines(records), true), 105);
      assert.equal(
        (
          await db.query("SELECT data FROM nk.networks WHERE id=$1", [
            records[0].id,
          ])
        ).rows[0].data.state,
        "pending",
      );
      assert.notEqual((await snapshot()).revision, initial.revision);
    }
    const reset = await (await request(a, "GET", "plan")).json();
    reset.plan.nets = reset.plan.nets.filter(
      (n: { tenant: string }) => n.tenant !== name,
    );
    assert.equal((await request(a, "PUT", "plan", reset)).status(), 200);
    await editor.close();
    await a.getByText("Team & Konto", { exact: true }).click();
    await a
      .locator("dialog")
      .getByText("Lokale Kette prüfen", { exact: true })
      .click();
    await a.locator("dialog > code").filter({ hasText: "#" }).waitFor();
    assert.ok((await verify(db)).signature);
    await assert.rejects(db.query("DELETE FROM nk.audit WHERE false"), {
      code: "42501",
    });
    assert.equal((await request(a, "POST", "logout", {})).status(), 200);
    assert.equal((await request(a, "GET", "plan")).status(), 401);
    await identityCheck(db);
  } finally {
    await browser.close();
    await app.close();
    await db.end();
  }
});
