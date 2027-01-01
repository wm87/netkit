import { zipSync, strToU8 } from "fflate";
import { network } from "./net.ts";
import { t } from "./language.ts";
import { expired, scope, validate, type Segment } from "./plan.ts";
import { gateway, zones, integer } from "./subnets.ts";
export function headings() {
  return [
    "#",
    "CIDR",
    t("Name", "Name"),
    t("Standort", "Site"),
    "VLAN",
    "Status",
    t("Konflikt", "Conflict"),
    t("Netzadresse", "Network"),
    t("Präfix", "Prefix"),
    t("Maske", "Mask"),
    "Wildcard",
    t("Erste IP", "First IP"),
    t("Letzte IP", "Last IP"),
    "Broadcast",
    t("Adressen", "Addresses"),
    t("Nutzbar", "Usable"),
    t("Gateway-Idee", "Suggested gateway"),
    "Gateway",
    t("Mandant", "Tenant"),
    "VRF",
    t("Gebäude", "Building"),
    t("Etage", "Floor"),
    t("Delegation", "Delegation"),
    t("Bis UTC", "Until UTC"),
    "SLAAC /64",
    "ip6.arpa",
    "DNS",
  ];
}
export function table(nets: Segment[], all: Segment[], offset = 0) {
  const list = all
    .filter((s) => !expired(s))
    .map((s) => ({ id: s.id, a: network(s.cidr), scope: scope(s) }))
    .sort((x, y) => Number(x.a.start - y.a.start));
  const active = new Map<string, (typeof list)[number]>();
  const flags = new Map<string, number>();
  for (const item of list) {
    for (const [id, other] of active) {
      if (other.a.end < item.a.start) {
        active.delete(id);
        continue;
      }
      if (other.a.bits !== item.a.bits) continue;
      const level = item.scope === other.scope ? 2 : 1;
      flags.set(id, Math.max(flags.get(id) ?? 0, level));
      flags.set(item.id, Math.max(flags.get(item.id) ?? 0, level));
    }
    active.set(item.id, item);
  }
  return nets.map((s, i) => {
    const a = network(s.cidr),
      pad = !a.v6 && a.p < 31 ? 1n : 0n;
    return [
      String(offset + i + 1),
      a.cidr,
      s.name,
      s.site,
      s.vlan,
      expired(s)
        ? t("Abgelaufen", "Expired")
        : s.state === "pending"
          ? t("Beantragt", "Pending")
          : s.until
            ? t("Reserviert", "Reserved")
            : s.state === "approved"
              ? t("Freigegeben", "Approved")
              : t("Aktiv", "Active"),
      expired(s)
        ? "–"
        : flags.get(s.id) === 2
          ? t("Überlappung", "Overlap")
          : flags.has(s.id)
            ? t("Anderer Kontext", "Other scope")
            : "OK",
      a.show(a.start),
      "/" + a.p,
      a.show((1n << BigInt(a.bits)) - a.size),
      a.show(a.size - 1n),
      a.show(a.start + pad),
      a.show(a.end - pad),
      a.v6 ? "" : a.show(a.end),
      String(a.size),
      String(a.usable),
      gateway(a),
      s.gateway,
      s.tenant || "",
      s.vrf || "",
      s.building || "",
      s.floor || "",
      s.delegate || "",
      s.until || "",
      a.v6 ? (a.p === 64 ? t("Ja", "Yes") : t("Nein", "No")) : "",
      zones(a).join(" "),
      s.dns,
    ];
  });
}
export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              (/^\s*[=+@-]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n")
  );
}
const xml = (v: string) =>
  Array.from(v)
    .filter((c) => c.charCodeAt(0) >= 32)
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function column(i: number): string {
  return (
    (i >= 26 ? column(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
export function workbook(rows: string[][]) {
  const base = "http://schemas.openxmlformats.org/",
    sheet = base + "spreadsheetml/2006/main",
    office = base + "officeDocument/2006/relationships",
    pack = base + "package/2006/",
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const rel = (name: string, target: string) =>
    strToU8(
      '<Relationships xmlns="' +
        pack +
        'relationships"><Relationship Id="rId1" Type="' +
        office +
        "/" +
        name +
        '" Target="' +
        target +
        '"/></Relationships>',
    );
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="' +
        pack +
        'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
        mime +
        'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
        mime +
        'worksheet+xml"/></Types>',
    ),
    "_rels/.rels": rel("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml": strToU8(
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        office +
        '"><sheets><sheet name="NetKit" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": rel("worksheet", "worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet xmlns="' +
        sheet +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="' +
        rows[0].length +
        '" width="25" customWidth="1"/></cols><sheetData>' +
        rows
          .map(
            (row, i) =>
              '<row r="' +
              (i + 1) +
              '">' +
              row
                .map(
                  (v, j) =>
                    '<c r="' +
                    column(j) +
                    (i + 1) +
                    '" t="inlineStr"><is><t xml:space="preserve">' +
                    xml(v) +
                    "</t></is></c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        '</sheetData><autoFilter ref="A1:' +
        column(rows[0].length - 1) +
        rows.length +
        '"/></worksheet>',
    ),
  });
}
export function external(nets: Segment[], format: string, section: string) {
  return nets
    .filter((s) => !expired(s))
    .map((s) => {
      const a = network(s.cidr),
        description = [s.site, s.name, s.tenant, s.vrf, s.vlan]
          .filter(Boolean)
          .join(" · ");
      return format === "NetBox"
        ? {
            prefix: a.cidr,
            description: description.slice(0, 200),
            status: s.until || s.state === "pending" ? "reserved" : "active",
          }
        : {
            sectionId: integer(section, 1, 9999),
            subnet: a.show(a.start),
            mask: a.p,
            description: description.slice(0, 255),
          };
    });
}
export function readExchange(input: unknown, site: string) {
  const data = input as {
    results?: unknown[];
    data?: unknown[];
    nets?: unknown[];
  };
  if (data.nets) return validate(data);
  const list = Array.isArray(data)
    ? data
    : (data.results ?? data.data ?? [data]);
  if (!list.length) throw Error(t("Leerer Import", "Empty import"));
  return validate({
    version: 1,
    nets: list.map((n) => ({
      id: crypto.randomUUID(),
      site,
      name: String(n.description || n.prefix || n.subnet).slice(0, 120),
      cidr: n.prefix ?? n.subnet + "/" + n.mask,
      vrf: String(n.vrf?.name ?? n.vrfId ?? ""),
      tenant: String(n.tenant?.name ?? ""),
      vlan: String(n.vlan?.vid ?? ""),
      gateway: "",
      dns: "",
      hosts: [],
      pools: [],
      state: "pending",
    })),
  });
}
