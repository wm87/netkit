import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";
test("Suite · apply compact plan and inspect previous pages", async ({
  page,
}) => {
  await page.goto(server.resolvedUrls.local[0] + "#suite");
  const suite = page.locator("main");
  const click = (name) =>
    suite
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 8000 });
  await suite.getByLabel(/^IP-Version/).selectOption("IPv4");
  await suite.getByLabel("Wiederholungen").fill("2");
  await click("Plan berechnen");
  await click("Adressraum & Simulation");
  await suite.locator(".gap").last().click();
  await click("Planung");
  await click("Direkt freigeben");
  await click("Adressraum & Simulation");
  await suite.getByText("Bestand defragmentieren", { exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await click("Verschiebungen übernehmen");
  await click("Dokumentation");
  await expect(suite.getByText("Bestand · 2", { exact: true })).toBeVisible();
  await expect(suite.locator("tbody")).toContainText("10.40.0.128/25");
  await expect(suite.locator("tbody")).toContainText("10.40.0.0/25");
  await click("Planung");
  await suite.getByLabel("Wiederholungen").fill("101");
  await suite.getByLabel("Erste VLAN-ID").fill("");
  await click("Plan berechnen");
  await click("Direkt freigeben");
  await click("Bestand · 103");
  await click("Änderungen");
  await expect(suite.locator(".suite details:visible")).toHaveCount(100);
  await click("Ältere");
  await expect(suite.locator(".suite details:visible").first()).toBeVisible();
});
test("Suite · Dual Stack, approval, export and mobile", async ({ page }) => {
  await page.goto(server.resolvedUrls.local[0] + "#suite");
  const suite = page.locator("main");
  const click = (name) =>
    suite
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 5000 });
  await click("Plan berechnen");
  await click("Dokumentation");
  await expect(suite.locator("tbody tr")).toHaveCount(6);
  await expect(suite.locator("tbody")).toContainText("2001:db8:40::/64");
  await page.screenshot({ path: "test-results/suite.png", fullPage: true });
  for (const name of [
    "XLSX",
    "JSON",
    "CSV",
    "YAML",
    "NetBox",
    "phpIPAM",
    "PDF",
    "Standort-PDFs · ZIP",
  ]) {
    const pending = page.waitForEvent("download", { timeout: 10000 });
    await click(name);
    await (await pending).saveAs("test-results/suite-" + name.split(" ")[0]);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await click("Planung");
  await click("Freigabe beantragen");
  await click("Freigaben · 6");
  await click("Alle freigeben");
  await click("Dokumentation");
  await expect(suite.getByText("Bestand · 6", { exact: true })).toBeVisible();
  await expect(suite.locator("tbody")).toContainText("Freigegeben");
  await page.reload();
  await click("IPAM");
  await click("Änderungen");
  await expect(suite.locator(".suite details:visible")).toHaveCount(12);
});
for (const width of [1440, 390])
  test("Werkzeuge bei " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto(server.resolvedUrls.local[0]);
    await expect(
      page.getByText("192.168.1.255", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => globalThis.document.fonts.ready);
    await page.screenshot({ path: "test-results/start" + width + ".png" });
    await page.getByLabel("IP-Adresse", { exact: true }).fill("2001:db8::f/64");
    await page.getByText("Berechnen", { exact: true }).click();
    await expect(
      page.getByText("2001:db8::/64", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Präfix (CIDR)").selectOption("0");
    await expect(page.getByText("::/0", { exact: true })).toBeVisible();
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await page.getByText("Exportieren").click();
    const download = page.waitForEvent("download");
    await page.getByText("Ergebnis als JSON").click();
    expect((await download).suggestedFilename()).toContain(".json");
    for (const i of [2, 3, 4, 8, 9, 10]) {
      if (width < 1000) await page.getByLabel("Navigation umschalten").click();
      await page.locator("nav button").nth(i).click();
      await page.getByText("Berechnen", { exact: true }).click();
      await expect(page.locator(".row").first()).toBeVisible();
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    }
  });
import { preview } from "vite";
let server;
test.beforeAll(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
});
test.afterAll(async () => {
  await server?.close();
});
test("Plan, backup, offline reload and PDF", async ({ page, context }) => {
  await page.goto(server.resolvedUrls.local[0]);
  const click = (label) =>
    page
      .getByRole("button", { name: label, exact: true })
      .first()
      .click({ timeout: 5000 });
  const fill = async (values) => {
    for (const [name, value] of Object.entries(values))
      await page.locator('[name="' + name + '"]').fill(value);
  };
  await click("Subnetting Suite");
  await click("Visualisierung");
  await click("Teilen");
  await expect(page.getByText("192.168.1.128/25")).toBeVisible();
  await click("Vereinen");
  await click("Teilen");
  await click("+ IPAM");
  await fill({
    site: "Berlin",
    name: "Büro",
    vlan: "12",
    gateway: "192.168.1.1",
  });
  await click("Speichern");
  await expect(page.getByText("Berlin · Büro", { exact: true })).toBeVisible();
  await click("DHCP-Planer");
  await click("+ Pool anlegen");
  await fill({
    first: "192.168.1.10",
    last: "192.168.1.30",
    exclude: "192.168.1.14-192.168.1.16",
  });
  await click("Speichern");
  await expect(page.getByText("18", { exact: true })).toBeVisible();
  await click("+ Adresse vergeben");
  await fill({ name: "Gerät", ip: "192.168.1.20", mac: "00:11:22:33:44:55" });
  await click("Speichern");
  await expect(page.getByText("17", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/dhcp.png" });
  const backup = page.waitForEvent("download");
  await click("Sicherung");
  const path = await (await backup).path();
  page.on("dialog", (d) => d.accept());
  await click("Löschen");
  await expect(page.getByText("Noch keine Netze")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(page.getByText("Berlin · Büro", { exact: true })).toBeVisible();
  await click("VLAN-Planer");
  await page.screenshot({ path: "test-results/vlan.png", fullPage: true });
  await page.locator(".matrix button").nth(12).click();
  await expect(page.locator('[name="vlan"]')).toHaveValue("13");
  await fill({ name: "Labor", cidr: "192.168.1.128/25" });
  await click("Speichern");
  await expect(page.getByText("Berlin · Labor", { exact: true })).toBeVisible();
  await click("12");
  await expect(page.getByText("Berlin · Büro", { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    await globalThis.navigator.serviceWorker.ready;
  });
  await click("Sprache wechseln");
  await context.setOffline(true);
  await page.reload();
  await click("VLAN planner");
  await expect(page.getByText("Berlin · Büro", { exact: true })).toBeVisible();
  const pdf = page.waitForEvent("download", { timeout: 8000 });
  await click("PDF");
  await (await pdf).saveAs("test-results/report.pdf");
  await click("Subnetting Suite");
  await click("Calculation");
  await click("Export");
  const long = page.waitForEvent("download", { timeout: 9000 });
  await click("Export as PDF");
  await (await long).saveAs("test-results/long.pdf");
});
test("Mobile engineering", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(server.resolvedUrls.local[0]);
  for (const i of [1, 5, 6, 7, 11, 12, 13]) {
    await page.getByLabel("Navigation umschalten").click();
    await page.locator("nav button").nth(i).click();
    if (i >= 11) {
      await page.getByText("Berechnen", { exact: true }).click();
      await expect(page.locator(".row").first()).toBeVisible();
    }
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360);
  }
});

for (const width of [1440, 390])
  test("Unified suite " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(server.resolvedUrls.local[0] + "#subnetzplaner");
    const main = page.locator("main");
    const click = (name) =>
      main
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 5000 });
    await expect(page.locator("nav button")).toHaveCount(14);
    await expect(page.locator("nav")).not.toContainText(
      /Subnetzbaum|Subnetzplaner|VLSM/,
    );
    await expect(main.locator(".row")).toHaveCount(258);
    await main
      .getByRole("textbox", { name: "Ausgangsnetz" })
      .fill("10.0.0.0/8");
    await click("Berechnen");
    await click("Weiter →");
    await expect(main.locator(".row").nth(2)).toContainText("10.1.0.0/24");
    await click("VLSM");
    await main.getByLabel(/Hosts je Netz/).fill("2,1,100");
    await click("Berechnen");
    await expect(main.locator(".row").nth(2)).toContainText("192.168.0.130/32");
    await click("In Planung übernehmen");
    await click("Dokumentation");
    await expect(main.locator("tbody tr")).toHaveCount(3);
    await expect(main.locator("tbody")).toContainText("192.168.0.128/31");
    await click("Berechnung");
    await expect(main.getByLabel("Startnummer ab 1")).toHaveValue("257");
    await click("Visualisierung");
    await click("Teilen");
    page.once("dialog", (dialog) => dialog.accept());
    await click("In Planung übernehmen");
    await click("Dokumentation");
    await expect(main.locator("tbody tr")).toHaveCount(2);
    await expect(main.locator("tbody")).toContainText("192.168.1.128/25");
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await click("Visualisierung");
    await click("Vereinen");
    await expect(main.getByText("1 Teilnetz", { exact: true })).toBeVisible();
    await click("Berechnung");
    await main.getByRole("textbox", { name: "Ausgangsnetz" }).fill("::/0");
    await main.getByLabel("Zielpräfix").fill("128");
    await main.getByLabel("Startnummer ab 1").fill(String(1n << 128n));
    await click("Berechnen");
    await expect(main.locator(".row").last()).toContainText(
      "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128",
    );
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
  });

test("IPv6 VLSM to exact tree, undo and redo, safe draft and return from IPAM", async ({
  page,
}) => {
  await page.goto(server.resolvedUrls.local[0] + "#suite/vlsm");
  const main = page.locator("main");
  const click = (name) =>
    main
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 5000 });
  await main.getByLabel("IPv4-/IPv6-Netz").fill("2001:db8::/48");
  await main.getByLabel(/Hosts je Netz/).fill("/64,2,1");
  await click("Berechnen");
  await click("Subnetzbaum öffnen");
  await expect(main.getByText("3 Teilnetze", { exact: true })).toBeVisible();
  await click("Frei · aufnehmen");
  await expect(main.getByText("4 Teilnetze", { exact: true })).toBeVisible();
  await click("Rückgängig");
  await click("Wiederholen");
  await click("Rückgängig");
  await click("In Planung übernehmen");
  await main.getByLabel("IPv6-Basisnetz").fill("invalid");
  await expect(
    main.getByRole("button", { name: "Direkt freigeben" }),
  ).toBeDisabled();
  page.once("dialog", (d) => d.accept());
  await click("Plan berechnen");
  await click("Eingaben zurücksetzen");
  await page
    .locator("nav")
    .getByRole("button", { name: "IPAM", exact: true })
    .click();
  await page
    .locator("nav")
    .getByRole("button", { name: "Subnetting Suite" })
    .click();
  await click("Dokumentation");
  await expect(main.locator("tbody tr")).toHaveCount(3);
  await expect(main.locator("tbody")).toContainText("2001:db8:0:1::2/128");
});
test("Append consecutive FLSM pages to one export", async ({ page }) => {
  await page.goto(server.resolvedUrls.local[0] + "#suite/flsm");
  const main = page.locator("main");
  const click = (name) =>
    main.getByRole("button", { name, exact: true }).first().click();
  await main.getByRole("textbox", { name: "Ausgangsnetz" }).fill("10.0.0.0/15");
  await click("Berechnen");
  await click("In Planung übernehmen");
  await main.getByRole("button", { name: /FLSM anhängen/ }).click();
  await expect(main.getByText(/Vorschau · 512/)).toBeVisible();
  await click("Dokumentation");
  const file = page.waitForEvent("download");
  await click("JSON");
  const stream = await (await file).createReadStream();
  let json = "";
  for await (const chunk of stream) json += chunk.toString();
  const { nets } = JSON.parse(json);
  expect(nets).toHaveLength(512);
  expect(nets[511].cidr).toBe("10.1.255.0/24");
});

test("Plan continuation includes previous allocations beyond 4096", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto(server.resolvedUrls.local[0] + "#suite");
  const main = page.locator("main");
  await main.getByLabel(/^IP-Version/).selectOption("IPv4");
  await main.getByLabel("IPv4-Basisnetz").fill("10.0.0.0/8");
  await main.getByLabel("Erste VLAN-ID").fill("");
  await main.getByLabel("Wiederholungen").fill("4097");
  await main.getByRole("button", { name: "Plan berechnen" }).click();
  await main
    .getByRole("button", { name: /Bereich anhängen ab Nr. 4097/ })
    .click();
  await expect(main.getByText(/Vorschau · 4097/)).toBeVisible({
    timeout: 30000,
  });
  await expect(
    main.getByRole("button", { name: /Bereich anhängen/ }),
  ).toHaveCount(0);
  await expect(
    main.getByRole("button", { name: "Direkt freigeben" }),
  ).toBeEnabled();
});

test("Virtual IPv6 last row, preview seek and draft restore after a reload", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto(server.resolvedUrls.local[0] + "#suite/flsm");
  const main = page.locator("main");
  const click = (name) =>
    main
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 10000 });
  await main.getByRole("textbox", { name: "Ausgangsnetz" }).fill("::/0");
  await main.getByLabel("Zielpräfix").fill("128");
  await click("Berechnen");
  await main.locator(".range-panel summary").click();
  await click("Gesamtbereich anzeigen");
  await click("Letzte Zeile");
  await expect(main.locator(".range-list")).toContainText(
    "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128",
  );
  await click("In Planung übernehmen");
  await click("Letztes Netz");
  await expect(main.locator(".chips")).toContainText("::ff/128");
  const open = async (p, pass) => {
    await p.locator(".draft-panel summary").click();
    await p.getByLabel("Entwurfs-Passphrase").fill(pass);
    await p.getByRole("button", { name: "Entsperren oder aktivieren" }).click();
  };
  const password = "Only a test passphrase";
  const saved = async (p) =>
    expect(p.locator(".draft-panel")).toContainText(
      "Verschlüsselt gespeichert",
      { timeout: 15000 },
    );
  await open(page, password);
  await saved(page);
  page.on("dialog", (d) => d.accept());
  await page.reload();
  await open(page, "Wrong passphrase");
  await expect(main.locator(".draft-panel")).toContainText(
    "Entsperren fehlgeschlagen",
  );
  await page.getByLabel("Entwurfs-Passphrase").fill(password);
  await click("Entsperren oder aktivieren");
  await saved(page);
  await expect(main.getByText(/Vorschau · 256/)).toBeVisible();
  const other = await page.context().newPage();
  await other.goto(server.resolvedUrls.local[0] + "#suite");
  await open(other, password);
  await saved(other);
  await main.getByLabel("IPv6-Basisnetz").fill("::/1");
  await expect(main.locator(".draft-panel")).toContainText("anderen Tab", {
    timeout: 15000,
  });
  await other.close();
});

test("CSV export across browser pages without the native file picker", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(globalThis, "showSaveFilePicker", {
      value: undefined,
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "#suite/flsm");
  const main = page.locator("main");
  const click = (name) =>
    main.getByRole("button", { name, exact: true }).first().click();
  await main.getByRole("textbox", { name: "Ausgangsnetz" }).fill("10.0.0.0/8");
  await click("Berechnen");
  await main.locator(".range-panel summary").click();
  await click("Gesamtbereich anzeigen");
  await main.getByLabel("CSV bis Zeile").fill("5000");
  const pending = page.waitForEvent("download");
  await click("Bereich als CSV");
  const stream = await (await pending).createReadStream();
  let body = "";
  for await (const chunk of stream) body += chunk.toString();
  const lines = body.trim().split("\r\n");
  expect(lines).toHaveLength(5001);
  expect(lines.at(-1)).toBe("5000,10.19.135.0/24");
});

test("Portable ranges and encrypted drafts round trip in another browser profile", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const url = server.resolvedUrls.local[0];
  await page.goto(url + "#suite/vlsm");
  const main = page.locator("main");
  await main.locator(".range-panel summary").click();
  await main.locator(".range-panel input[type=file]").setInputFiles({
    name: "hosts.txt",
    mimeType: "text/plain",
    buffer: globalThis.Buffer.from("100,2,1"),
  });
  await expect(main.locator(".range-list")).toContainText("192.168.0.130/32");
  const file = page.waitForEvent("download");
  await main.getByText("Gesamtliste kompakt speichern").click();
  const list = await file;
  await list.saveAs("test-results/transfer.nkr");
  await main.getByRole("button", { name: "Planung", exact: true }).click();
  await main
    .getByRole("button", { name: "Plan berechnen", exact: true })
    .click();
  await main.locator(".draft-panel summary").click();
  const pass = "Private testing only 42";
  await main.getByLabel("Entwurfs-Passphrase").fill(pass);
  const backup = page.waitForEvent("download");
  await main.getByText("Verschlüsselte Datei speichern").click();
  await (await backup).saveAs("test-results/transfer.nkd");
  const target = await browser.newPage({ locale: "de-DE" });
  try {
    await target.goto(url + "#suite");
    await target.locator(".draft-panel summary").click();
    const input = target.locator(".draft-panel input[type=file]");
    await target.getByLabel("Entwurfs-Passphrase").fill("incorrect key");
    await input.setInputFiles("test-results/transfer.nkd");
    await expect(target.locator(".draft-panel")).toContainText(
      "Datei oder Passphrase prüfen",
    );
    await target.getByLabel("Entwurfs-Passphrase").fill(pass);
    await input.setInputFiles("test-results/transfer.nkd");
    await expect(target.getByText(/Vorschau · 6/)).toBeVisible();
    await target.locator(".range-panel summary").click();
    await target
      .locator(".range-panel input[type=file]")
      .setInputFiles("test-results/transfer.nkr");
    await expect(target.locator(".range-list")).toContainText(
      "192.168.0.130/32",
    );
  } finally {
    await target.close();
  }
});

test("Network directory direct link is usable on mobile without horizontal page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(server.resolvedUrls.local[0] + "#suite/directory");
  await expect(page.locator(".net-directory h2")).toContainText(
    "Netzverzeichnis",
  );
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await page.getByLabel("Netze durchsuchen").fill("Berlin");
  await page.getByRole("button", { name: "Suchen", exact: true }).click();
  await expect(page.locator(".net-directory strong")).toHaveText("0–0 / 0");
  const file = page.locator(".net-directory details");
  await file.locator("summary").click();
  const record = {
    id: "test",
    name: "Büro",
    site: "Berlin",
    vlan: "",
    gateway: "",
    dns: "",
    hosts: [],
    pools: [],
    cidr: "2001:db8::/64",
  };
  const upload = async (content) => {
    await file.locator("input[type=file]").setInputFiles({
      name: "test.ndjson",
      mimeType: "application/x-ndjson",
      buffer: Buffer.from(content),
    });
    await file.locator("button").first().click();
  };
  await upload((JSON.stringify(record) + "\r\n").repeat(301));
  await expect(file.locator("li")).toHaveCount(25);
  await expect(file).toContainText("301 / 301");
  await upload(JSON.stringify(record) + "\n{");
  await expect(file).toContainText("NDJSON · 2");
  await expect(file.locator("li")).toHaveCount(0);
});

test("Profile and commercial terms follow the UI language", async ({
  page,
}) => {
  await page.goto(server.resolvedUrls.local[0]);
  const footer = page.locator("footer.license");
  await expect(footer).toContainText(
    "kostenpflichtigen, schriftlich vereinbarten Lizenz",
  );
  for (const link of [
    footer.locator(".author-link"),
    page.locator("aside .author-link"),
  ]) {
    await expect(link).toHaveAttribute("href", "https://github.com/wm87");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAttribute("target", "_blank");
  }
  await page.setViewportSize({ width: 320, height: 720 });
  await page.getByLabel("Navigation umschalten").click();
  await expect(page.locator("aside .author-link")).toBeVisible();
  expect(
    await page.locator("aside .logo").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.locator("aside .logo button").click();
  await page.locator("header .lang").click();
  await expect(footer).toContainText("separate paid license");
  await expect(footer.locator(".author-link")).toHaveAccessibleName(
    /GitHub profile/,
  );
});
