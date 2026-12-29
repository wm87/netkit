import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { demoAccounts } from "../src/demo-accounts.ts";

const origin = "http://127.0.0.1:4191";
async function cycle(previous = 0) {
  for (let i = 0; i < 150; i++) {
    try {
      const health = await (
        await fetch(origin + "/health", { signal: AbortSignal.timeout(1500) })
      ).json();
      const end = health.sandbox.resetAt;
      if (
        health.ready &&
        end > previous &&
        end - Date.now() > 20000 &&
        end - Date.now() < 61000
      )
        return end;
    } catch {
      /* The listener closes during reset. */
    }
    await wait(500);
  }
  throw Error("Expected an isolated demo with a 45-second reset");
}
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
});
try {
  const before = await cycle();
  const pages = {};
  async function request(role, path, status = 200, method = "GET", data) {
    const response = await pages[role].request.fetch(origin + "/api/" + path, {
      method,
      headers: {
        Origin: origin,
        "X-NetKit": "1",
        "Content-Type": "application/json",
      },
      data,
    });
    assert.equal(response.status(), status, role + " " + method + " " + path);
    return response.json();
  }
  for (const role of demoAccounts) {
    const page = (pages[role] = await browser.newPage({ locale: "de-DE" }));
    page.setDefaultTimeout(9000);
    await page.goto(origin);
    await page.locator(".demo-cards button").filter({ hasText: role }).click();
    await page.locator("header .reset-clock").waitFor();
    assert.equal((await request(role, "session")).user.role, role);
    await request(role, "admin", role === "admin" ? 200 : 403);
    await request(
      role,
      "audit",
      ["admin", "auditor"].includes(role) ? 200 : 403,
    );
  }
  const original = await request("editor", "plan");
  const name = original.plan.nets[0].name;
  await pages.viewer.getByText("IPAM", { exact: true }).click();
  await pages.viewer
    .locator(".directory button")
    .filter({ hasText: name })
    .first()
    .waitFor();
  original.plan.nets[0].name = "SyncTest";
  await request("viewer", "plan", 403, "PUT", original);
  await request("editor", "plan", 200, "PUT", original);
  await pages.viewer
    .locator(".directory button")
    .filter({ hasText: "SyncTest" })
    .first()
    .waitFor();
  const viewer = (await request("admin", "admin")).users.find(
    (u) => u.label === "viewer",
  );
  await request("admin", "users", 403, "PATCH", {
    ...viewer,
    access: "editor",
  });
  await request("admin", "users", 200, "POST", {
    name: "tester",
    access: "viewer",
  });
  assert.equal((await request("admin", "admin")).users.length, 5);
  console.log("Roles, access controls and live updates passed");
  await cycle(before);
  for (const role of demoAccounts) {
    await request(role, "plan", 401);
    await pages[role].locator(".demo-cards").waitFor();
  }
  await pages.admin
    .locator(".demo-cards button")
    .filter({ hasText: "admin" })
    .click();
  await pages.admin.locator("header .reset-clock").waitFor();
  assert.equal((await request("admin", "admin")).users.length, 4);
  const restored = await request("admin", "plan");
  assert.equal(restored.plan.nets[0].name, name);
  assert.notEqual(restored.revision, original.revision);
  console.log("Automatic reset, session expiry and restoration passed");
} finally {
  await browser.close();
}
