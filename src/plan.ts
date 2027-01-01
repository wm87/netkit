import { z } from "zod";
import { network, type Rows } from "./core/subnetting/address.ts";
import { fmt, t } from "./language.ts";
const field = z.string().trim().max(120),
  required = field.min(1);
const host = z.strictObject({
  ip: required,
  name: required,
  mac: field,
  status: z.enum(["static", "reserved", "dhcp"]),
});
const pool = z.strictObject({
  first: required,
  last: required,
  exclude: z.string().max(4000),
  lease: z.number().int().min(1).max(525600),
});
export const schema = z.strictObject({
  version: z.literal(1),
  changes: z
    .array(
      z.strictObject({
        at: required,
        by: required,
        id: required,
        from: z.string().max(1200),
        to: z.string().max(1200),
        domain: z.string().optional(),
      }),
    )
    .optional(),
  nets: z.array(
    z.strictObject({
      id: required,
      site: required,
      tenant: field.optional(),
      vrf: field.optional(),
      building: field.optional(),
      floor: field.optional(),
      delegate: field.optional(),
      until: z.iso.date().optional(),
      state: z.enum(["pending", "approved"]).optional(),
      name: required,
      cidr: required,
      vlan: field,
      gateway: field,
      dns: field,
      hosts: z.array(host),
      pools: z.array(pool),
    }),
  ),
});
export type Plan = z.infer<typeof schema>;
export type Segment = Plan["nets"][number];
export type Pool = Segment["pools"][number];
export type Host = Segment["hosts"][number];
export const empty: Plan = { version: 1, nets: [] };
export function hostStatus(h: Host) {
  return h.status === "dhcp"
    ? t("DHCP-Reservierung", "DHCP reservation")
    : h.status === "static"
      ? t("Statisch", "Static")
      : t("Reserviert", "Reserved");
}
function check(condition: unknown, de: string, en: string) {
  if (!condition) throw Error(t(de, en));
}
export function inspect(s: Segment) {
  const a = network(s.cidr);
  const pad = !a.v6 && a.p < 31 ? 1n : 0n;
  function ip(x: string) {
    const b = network(x);
    check(
      !x.includes("/") &&
        b.bits === a.bits &&
        b.n >= a.start + pad &&
        b.n <= a.end - pad,
      "Adresse außerhalb des nutzbaren Bereichs: " + x,
      "Outside usable range: " + x,
    );
    return b.n;
  }
  const used = new Set<bigint>(),
    macs = new Set<string>();
  if (s.gateway) used.add(ip(s.gateway));
  for (const dns of s.dns.split(/[,\s]+/).filter(Boolean))
    check(
      !dns.includes("/") && network(dns).bits === a.bits,
      "DNS-Version prüfen.",
      "Check DNS address family.",
    );
  for (const h of s.hosts) {
    const n = ip(h.ip);
    check(!used.has(n), "Adresse bereits belegt.", "Address already in use.");
    used.add(n);
    if (h.mac || h.status === "dhcp") {
      const mac = h.mac.replace(/[:-]/g, "").toLowerCase();
      check(
        /^[\da-f]{12}$/.test(mac) &&
          !(parseInt(mac.slice(0, 2), 16) & 1) &&
          mac !== "000000000000" &&
          !macs.has(mac),
        "Eindeutige Unicast-MAC angeben.",
        "Supply a unique unicast MAC.",
      );
      macs.add(mac);
    }
  }
  const pools = s.pools.map((p) => {
    const lo = ip(p.first),
      hi = ip(p.last);
    check(
      !a.v6 && a.p <= 30 && lo <= hi,
      "DHCPv4 benötigt einen aufsteigenden Bereich in einem Netz bis /30.",
      "DHCPv4 requires an ascending range in a subnet up to /30.",
    );
    const blocked = p.exclude
      .split(/[,;\n]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((item) => {
        const [x, y = x, ...rest] = item.split("-").map((x) => x.trim());
        const l = ip(x),
          r = ip(y);
        check(
          !rest.length && l <= r && l >= lo && r <= hi,
          "Ausschluss außerhalb des Pools.",
          "Exclusion outside pool.",
        );
        return { l, r };
      });
    for (const n of used) if (n >= lo && n <= hi) blocked.push({ l: n, r: n });
    let cursor = lo,
      free = 0n;
    const ranges: string[] = [];
    function add(l: bigint, r: bigint) {
      if (l > r) return;
      free += r - l + 1n;
      ranges.push(a.show(l) + (l === r ? "" : " – " + a.show(r)));
    }
    for (const { l, r } of blocked.sort((x, y) =>
      x.l < y.l ? -1 : x.l > y.l ? 1 : 0,
    )) {
      add(cursor, l - 1n);
      if (cursor <= r) cursor = r + 1n;
    }
    add(cursor, hi);
    return { lo, hi, free, ranges };
  });
  const sorted = [...pools].sort((a, b) => Number(a.lo - b.lo));
  check(
    sorted.every((p, i) => !i || p.lo > sorted[i - 1].hi),
    "Pools überschneiden sich.",
    "Overlapping pools.",
  );
  for (const h of s.hosts)
    if (h.status === "dhcp") {
      const n = ip(h.ip);
      check(
        pools.some((p) => n >= p.lo && n <= p.hi),
        "DHCP-Reservierung muss in einem Pool liegen.",
        "A DHCP reservation requires an address in a pool.",
      );
    }
  const dynamic = pools.reduce((n, p) => n + p.free, 0n);
  let next = a.start + pad;
  while (next <= a.end - pad) {
    const pool = sorted.find((p) => p.lo <= next && p.hi >= next);
    if (pool) next = pool.hi + 1n;
    else if (used.has(next)) next++;
    else break;
  }
  return {
    a,
    used: used.size,
    pools,
    dynamic,
    next: next <= a.end - pad ? a.show(next) : "",
  };
}
export function scope(s: { tenant?: string; vrf?: string }) {
  return JSON.stringify([
    s.tenant?.trim() || "",
    s.vrf?.trim() || "",
  ]).toLowerCase();
}
export function expired(
  s: Segment,
  today = new Date().toISOString().slice(0, 10),
) {
  return !!s.until && s.until < today;
}
export function validate(data: unknown) {
  const result = schema.safeParse(data);
  if (!result.success)
    throw Error(
      t(
        "Pflichtfelder, Feldlängen oder Sicherungsformat prüfen.",
        "Check required fields, lengths or backup format.",
      ),
    );
  const ids = new Set(),
    vlans = new Set(),
    groups = new Map<string, ReturnType<typeof network>[]>();
  for (const s of result.data.nets) {
    const { a } = inspect(s),
      site = s.site.toLowerCase();
    check(
      s.cidr.includes("/") && a.start === a.n,
      "Netzadresse erforderlich: " + a.cidr,
      "Network address required: " + a.cidr,
    );
    s.cidr = a.cidr;
    check(!ids.has(s.id), "Doppelte Netz-ID.", "Duplicate network ID.");
    ids.add(s.id);
    if (expired(s)) continue;
    if (s.vlan) {
      const key = JSON.stringify([scope(s), site, s.vlan, a.bits]);
      check(
        /^[1-9]\d{0,3}$/.test(s.vlan) && +s.vlan <= 4094 && !vlans.has(key),
        "VLAN 1–4094 je Standort und IP-Version eindeutig vergeben.",
        "Assign a unique VLAN 1–4094 per site and IP family.",
      );
      vlans.add(key);
    }
    const key = JSON.stringify([scope(s), site, a.bits]);
    const list = groups.get(key) ?? [];
    list.push(a);
    groups.set(key, list);
  }
  for (const nets of groups.values()) {
    nets.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    check(
      nets.every((n, i) => !i || n.start > nets[i - 1].end),
      "Netze im selben Mandanten und VRF überschneiden sich.",
      "Overlapping networks in the same tenant and VRF.",
    );
  }
  // Legacy sites may have independent, overlapping address spaces.
  // A managed prefix must also be unique across sites in its routing scope.
  const domains = new Map<string, { end: bigint; managedEnd: bigint }>();
  for (const { s, a } of result.data.nets
    .filter((s) => !expired(s))
    .map((s) => ({ s, a: network(s.cidr) }))
    .sort((x, y) => Number(x.a.start - y.a.start))) {
    const key = scope(s) + a.bits,
      d = domains.get(key) ?? { end: -1n, managedEnd: -1n };
    const managed = !!(s.state || s.tenant || s.vrf);
    check(
      a.start > (managed ? d.end : d.managedEnd),
      "Konflikt im selben Mandanten und VRF: " + s.cidr,
      "Tenant and VRF conflict: " + s.cidr,
    );
    if (a.end > d.end) d.end = a.end;
    if (managed) d.managedEnd = a.end;
    domains.set(key, d);
  }
  return result.data;
}
function summary(n?: Segment) {
  return n
    ? [
        n.cidr,
        n.site,
        n.name,
        n.tenant,
        n.vrf,
        n.building,
        n.floor,
        n.vlan,
        n.gateway,
        n.dns,
        n.hosts.length,
        n.pools.length,
        n.delegate,
        n.until,
        n.state,
      ]
        .join(" · ")
        .slice(0, 1200)
    : "";
}
export function transition(
  previous: Plan,
  next: Plan,
  by: string,
  manage: boolean,
) {
  const old = new Map(previous.nets.map((n) => [n.id, n])),
    fresh = new Map(next.nets.map((n) => [n.id, n]));
  const changes = [...(previous.changes ?? [])],
    at = new Date().toISOString();
  for (const id of new Set([...old.keys(), ...fresh.keys()])) {
    const a = old.get(id),
      b = fresh.get(id);
    const changed =
      JSON.stringify(a && validateSingle(a)) !==
      JSON.stringify(b && validateSingle(b));
    const from = summary(a),
      to = summary(b);
    if (!manage) {
      if (a?.state === "pending" && changed) throw Error("Pending");
      if (
        (b?.state === "approved" || a?.state === "approved") &&
        JSON.stringify(a && { ...validateSingle(a), hosts: [], pools: [] }) !==
          JSON.stringify(b && { ...validateSingle(b), hosts: [], pools: [] })
      )
        throw Error("Approval required");
      if (
        b &&
        !b.state &&
        (b.tenant || b.vrf || b.until || b.delegate || b.building || b.floor) &&
        from !== to
      )
        throw Error("Request approval");
    }
    if (changed) {
      if (a && b && scope(a) !== scope(b)) {
        changes.push(
          { at, by, id, from, to: "", domain: scope(a) },
          { at, by, id, from: "", to, domain: scope(b) },
        );
      } else changes.push({ at, by, id, from, to, domain: scope((b ?? a)!) });
    }
  }
  return { ...next, changes };
}
function validateSingle(n: Segment) {
  return schema.shape.nets.element.parse(n);
}
export function inventoryRows(plan: Plan): Rows {
  const rows: Rows = [];
  for (const s of plan.nets) {
    const info = inspect(s);
    rows.push(
      [s.site + " · " + s.name, s.cidr],
      ["VLAN", s.vlan || "–"],
      ["Gateway", s.gateway || "–"],
      ["DNS", s.dns || "–"],
      [t("Belegt mit Gateway", "Used incl. gateway"), fmt(info.used)],
      [t("Dynamisch", "Dynamic"), fmt(info.dynamic)],
    );
    s.pools.forEach((p, i) => {
      rows.push(
        ["DHCP · " + p.lease + " min", p.first + " – " + p.last],
        [t("Ausschlüsse", "Exclusions"), p.exclude || "–"],
      );
      info.pools[i].ranges.forEach((r) =>
        rows.push([t("Dynamischer Bereich", "Dynamic range"), r]),
      );
    });
    s.hosts.forEach((h) =>
      rows.push([h.name, [h.ip, hostStatus(h), h.mac].join(" · ")]),
    );
  }
  return rows;
}

// JSONB does not preserve the UI's property order. Normalize each prior row
// before comparing so that an unchanged row never inflates a delta.
export function planDelta(before: Plan, checked: Plan) {
  const byId = new Map(before.nets.map((n) => [n.id, n]));
  let retained = 0;
  const upsert = checked.nets.filter((n) => {
    const previous = byId.get(n.id);
    byId.delete(n.id);
    if (!previous) return true;
    const canonical = JSON.stringify(schema.shape.nets.element.parse(previous));
    if (canonical !== JSON.stringify(n)) return true;
    retained += canonical.length;
    return false;
  });
  const remove = [...byId.keys()];
  return retained > JSON.stringify(remove).length + 32
    ? { upsert, remove }
    : undefined;
}
