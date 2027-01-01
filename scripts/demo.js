import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { platform, env } from "node:process";
const server = env.DEMO_URL
  ? null
  : await preview({
      base: "/netkit-demo/",
      build: { outDir: ".demo" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const browser = await chromium.launch({
  channel: platform === "win32" ? "msedge" : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
    locale: "de-DE",
  });
  page.setDefaultTimeout(15000);
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.includes("/api/")) failures.push(req.url());
  });
  const url = env.DEMO_URL ?? server.resolvedUrls.local[0];
  if (server) {
    const chooser = await browser.newPage({ serviceWorkers: "block" });
    await chooser.route(
      "https://wm87-netkit-team.hostless.app/health",
      (route) =>
        route.fulfill({
          status: 503,
          headers: { "Access-Control-Allow-Origin": "*" },
        }),
    );
    await chooser.route(
      "https://wm87-netkit-team.onrender.com/health",
      (route) =>
        route.fulfill({
          json: { ready: true, sandbox: { resetAt: Date.now() + 60000 } },
          headers: { "Access-Control-Allow-Origin": "*" },
        }),
    );
    await chooser.route("https://wm87-netkit-team.onrender.com/", (route) =>
      route.fulfill({ body: "Demo" }),
    );
    await chooser.goto(url + "#team");
    await chooser.waitForURL("https://wm87-netkit-team.onrender.com/#suite", {
      timeout: 10000,
    });
    await chooser.close();
    const down = await browser.newPage({
      serviceWorkers: "block",
      locale: "de-DE",
    });
    await down.route(
      /^https:\/\/wm87-netkit-team\.(hostless\.app|onrender\.com)\/health/,
      (route) => route.abort(),
    );
    await down.goto(url + "#team");
    await down
      .getByText("Lokal weiterplanen", { exact: true })
      .click({ timeout: 8000 });
    await expect(down.locator(".workbar")).toBeVisible();
    await down.close();
    const recovery = await browser.newPage({
      serviceWorkers: "block",
      locale: "de-DE",
    });
    let ready = false;
    await recovery.route(
      /^https:\/\/wm87-netkit-team\.(hostless\.app|onrender\.com)\/health/,
      (route) =>
        ready && route.request().url().includes("hostless.app")
          ? route.fulfill({
              json: { ready: true, sandbox: { resetAt: Date.now() + 60000 } },
              headers: { "Access-Control-Allow-Origin": "*" },
            })
          : route.abort(),
    );
    await recovery.route("https://wm87-netkit-team.hostless.app/", (route) =>
      route.fulfill({ body: "Recovered" }),
    );
    await recovery.goto(url + "#team");
    await expect(
      recovery.getByText("Lokal weiterplanen", { exact: true }),
    ).toBeVisible();
    ready = true;
    await recovery.waitForURL("https://wm87-netkit-team.hostless.app/#suite", {
      timeout: 15000,
    });
    await recovery.close();
  }
  await page.goto(url);
  await expect(page.getByText("192.168.1.255", { exact: true })).toBeVisible();
  await page.evaluate(() => globalThis.document.fonts.ready);
  if (env.CAPTURE) await page.screenshot({ path: "docs/netkit.png" });
  const click = (label) =>
    page.getByRole("button", { name: label, exact: true }).first().click();
  await click("Subnetting Suite");
  await click("Plan berechnen");
  await click("Dokumentation");
  await expect(page.locator(".suite tbody tr")).toHaveCount(6);
  await click("Planung");
  if (env.CAPTURE) await page.screenshot({ path: "docs/subnetting.png" });
  await page
    .locator(".workbar")
    .getByRole("button", { name: "IPAM", exact: true })
    .click();
  await click("Netzverzeichnis");
  await expect(page.locator(".net-directory tbody tr")).toHaveCount(3);
  await page.getByLabel("Netze durchsuchen").fill("Berlin");
  await click("Suchen");
  await expect(page.locator(".net-directory tbody tr").first()).toContainText(
    "Berlin",
  );
  const directoryFile = page.waitForEvent("download");
  await click("Seite als JSON");
  expect((await directoryFile).suggestedFilename()).toBe("NetKit-page.json");
  await click("Schnittstellen");
  await expect(page.locator(".suite pre").first()).toContainText("ip link add");
  const profile = page.waitForEvent("download");
  await click("Profilvorlage herunterladen");
  expect((await profile).suggestedFilename()).toBe("netkit-targets.json");
  await click("DHCP-Planer");
  await expect(page.getByText("17", { exact: true })).toBeVisible();
  await click("VLAN-Planer");
  await expect(page.locator(".matrix .current")).toHaveText("12");
  await click("VLAN anlegen");
  for (const [name, value] of Object.entries({
    name: "Test",
    cidr: "192.168.20.0/24",
    vlan: "20",
  }))
    await page.locator("[name=" + name + "]").fill(value);
  await click("Speichern");
  await expect(page.locator(".matrix .current")).toHaveText("20");
  await page.waitForFunction(
    () => !!globalThis.navigator.serviceWorker.controller,
  );
  await page.context().setOffline(true);
  await page.reload();
  const license = await page
    .locator(".license a")
    .first()
    .evaluate(async (link) => (await globalThis.fetch(link.href)).text());
  expect(license).toContain("Lizenz für private Testzwecke");
  await click("IPAM");
  await expect(page.locator(".directory button")).toHaveCount(3);
  const pdf = page.waitForEvent("download");
  await click("PDF");
  expect((await pdf).suggestedFilename()).toContain(".pdf");
  expect(failures).toEqual([]);
  console.log("Demo passed", url);
} finally {
  await browser.close();
  await server?.close();
}
