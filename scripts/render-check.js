import { request } from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { demoPassword } from "../src/demo-accounts.ts";

const host = "ci-netkit.onrender.com";
const client = await request.newContext({
  baseURL: "http://127.0.0.1:14191",
  extraHTTPHeaders: { Host: host },
  timeout: 5000,
});
try {
  let health;
  for (let i = 0; i < 60; i++) {
    try {
      health = await client.get("/health");
      if (health.ok()) break;
    } catch {
      /* Waiting for initdb and migrations. */
    }
    await wait(1000);
  }
  assert.ok(health?.ok(), "Demo did not start");
  const { ready, sandbox } = await health.json();
  assert.ok(ready);
  assert.equal(sandbox.release, process.argv[2]);
  assert.equal(
    (
      await client.get("/health", { headers: { Host: "invalid.example" } })
    ).status(),
    403,
  );
  const login = await client.post("/api/login", {
    headers: { Origin: "https://" + host, "X-NetKit": "1" },
    data: { provider: "local", name: "viewer", password: demoPassword },
  });
  assert.equal(login.status(), 200);
  const cookie = login.headers()["set-cookie"];
  assert.match(cookie, /^__Host-nk-demo=/);
  assert.match(cookie, /; Secure/i);
  assert.match(cookie, /; HttpOnly/i);
  console.log("Render environment, host validation and HTTPS session passed");
} finally {
  await client.dispose();
}
