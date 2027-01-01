import { network, cover } from "./address.ts";
import { scope, expired, type Segment } from "../../plan.ts";
import { t } from "../../language.ts";
import type { Net } from "./address.ts";
export type { Net };
export type Gap = { start: bigint; end: bigint };
export type Fit = "First Fit" | "Best Fit";
const pow = (bits: number) => 1n << BigInt(bits);
const ceil = (n: bigint) => (n - 1n).toString(2).length * (n === 1n ? 0 : 1);
export function integer(x: string, min = 1, max = Number.MAX_SAFE_INTEGER) {
  if (!/^\d{1,16}$/.test(x) || +x < min || +x > max)
    throw Error(
      t("Ganze Zahl erwartet", "Integer required") +
        " (" +
        min +
        "–" +
        max +
        ")",
    );
  return +x;
}
export function dimension(
  root: Net,
  expression: string,
  growth: number,
  nibble: boolean,
) {
  const x = expression.trim().toLowerCase();
  if (!/^(?:[/nbhs]|64x)?\d{1,39}$/.test(x))
    throw Error(t("Bedarf prüfen", "Invalid demand") + " · " + x);
  const value = BigInt(x.replace(/^(64x|[/nbhs])/, ""));
  const demand = (value * BigInt(100 + growth) + 99n) / 100n;
  let p: number,
    unit = "IP",
    need = 0n,
    count = 1n;
  if (x.startsWith("/") || x.startsWith("n")) p = Number(value);
  else if (x.startsWith("b")) p = root.bits - Number(value);
  else {
    if (!value)
      throw Error(t("Bedarf muss positiv sein", "Positive demand required"));
    need = demand;
    if (x.startsWith("s")) {
      count = demand;
      p = root.p + ceil(demand);
      unit = t("Netze", "networks");
    } else if (x.startsWith("64x")) {
      if (!root.v6) throw Error("IPv6 /64");
      p = 64 - ceil(demand);
      unit = "/64";
    } else p = root.bits - ceil(demand + (!root.v6 && demand > 2n ? 2n : 0n));
  }
  if (root.v6 && nibble && p <= 126) p -= p % 4;
  if (
    p < root.p ||
    p > root.bits ||
    !Number.isInteger(p) ||
    pow(root.bits - p) * BigInt(count) > root.size
  )
    throw Error(t("Bedarf passt nicht in ", "Demand exceeds ") + root.cidr);
  const capacity = x.startsWith("s")
    ? pow(p - root.p)
    : unit === "/64"
      ? pow(64 - p)
      : pow(root.bits - p) - (!root.v6 && p < 31 ? 2n : 0n);
  return { p, count, unit, need, capacity };
}
export function zones(a: Net) {
  if (!a.v6) return [];
  const digits = Math.ceil(a.p / 4),
    extra = digits * 4 - a.p;
  return Array.from({ length: 2 ** extra }, (_, i) => {
    const head = (a.start >> BigInt(128 - digits * 4)) + BigInt(i);
    return (
      (digits
        ? head
            .toString(16)
            .padStart(digits, "0")
            .split("")
            .reverse()
            .join(".") + "."
        : "") + "ip6.arpa."
    );
  });
}
export function overlaps(a: Gap, b: Gap) {
  return a.start <= b.end && b.start <= a.end;
}
export function gaps(root: Gap, busy: Gap[]) {
  const free: Gap[] = [];
  let start = root.start;
  for (const n of busy
    .filter((n) => overlaps(n, root))
    .sort((a, b) => Number(a.start - b.start))) {
    if (n.start > start) free.push({ start, end: n.start - 1n });
    if (n.end >= start) start = n.end + 1n;
  }
  if (start <= root.end) free.push({ start, end: root.end });
  return free;
}
export function stats(free: Gap[]) {
  const sizes = free.map((g) => g.end - g.start + 1n),
    total = sizes.reduce((a, b) => a + b, 0n),
    largest = sizes.reduce((a, b) => (a > b ? a : b), 0n);
  return {
    total,
    largest,
    fragmentation: total
      ? Number(((total - largest) * 10000n) / total) / 100
      : 0,
  };
}
export function take(free: Gap[], root: Net, p: number, fit: Fit) {
  const size = pow(root.bits - p);
  let best = -1,
    span = 0n,
    start = 0n;
  for (const [i, g] of free.entries()) {
    const aligned = ((g.start + size - 1n) / size) * size;
    if (aligned + size - 1n <= g.end && (best < 0 || g.end - g.start < span)) {
      best = i;
      span = g.end - g.start;
      start = aligned;
      if (fit === "First Fit") break;
    }
  }
  if (best < 0)
    throw Error(
      t("Kein freier Block", "No free block") + " /" + p + " · " + root.cidr,
    );
  const end = start + size - 1n,
    g = free[best];
  free.splice(best, 1, ...gaps(g, [{ start, end }]));
  return root.show(start) + "/" + p;
}
export function blocks(free: Gap[], root: Net) {
  return free.flatMap((g) => cover(g.start, g.end, root.bits));
}
export function gateway(a: Net) {
  return a.size <= 2n ? "" : a.show(a.start + 1n);
}
export function inventory(
  nets: Segment[],
  context: { tenant?: string; vrf?: string },
  root: Net,
) {
  return nets
    .filter((s) => scope(s) === scope(context) && !expired(s))
    .map((s) => ({ s, a: network(s.cidr) }))
    .filter(({ a }) => a.bits === root.bits && overlaps(a, root));
}
export function compact(root: Net, items: ReturnType<typeof inventory>) {
  const movable = items
    .filter(
      ({ s, a }) =>
        !s.hosts.length &&
        !s.pools.length &&
        !s.gateway &&
        !s.delegate &&
        !s.dns &&
        a.start >= root.start &&
        a.end <= root.end &&
        s.state !== "pending",
    )
    .sort((x, y) => x.a.p - y.a.p || Number(x.a.start - y.a.start));
  const moving = new Set(movable);
  const free = gaps(
    root,
    items.filter((i) => !moving.has(i)).map((i) => i.a),
  );
  const moves = movable
    .map(({ s, a }) => ({ s, cidr: take(free, root, a.p, "First Fit") }))
    .filter((m) => m.cidr !== m.s.cidr);
  return { moves, free };
}
export const initial = {
  family: "Dual Stack",
  v4: "10.40.0.0/16",
  v6: "2001:db8:40::/48",
  tenant: "",
  vrf: "",
  site: "Campus",
  building: "A",
  floor: "1",
  name: "LAN",
  vlan: "100",
  until: "",
  delegate: "",
  growth: "0",
  nibble: false,
  fit: "First Fit" as Fit,
  mode: "hosts",
  four: "120",
  six: "64",
  repeat: "3",
  offset: "0",
  lines:
    "Office;120;/64;Campus;A;1;100\nDistribution;30;64x16;Campus;A;2;101;Router A\nTransit;/31;/127;Campus;B;1;102\nLoopback;/32;/128;Campus;B;1;103",
};
export type Config = typeof initial;
type Task = { s: Segment; d: ReturnType<typeof dimension> };
type Branch = { p: number; label: string; children: Branch[]; task?: Task };
function group(
  tasks: Task[],
  depth: number,
  bits: number,
  nibble: boolean,
): Branch[] {
  if (depth === 3)
    return tasks.map((task) => ({
      task,
      p: task.d.p,
      label: task.s.name,
      children: [],
    }));
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const key = [task.s.site, task.s.building, task.s.floor][depth] || "–";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(task);
  }
  return Array.from(groups, ([label, list]) => {
    const children = group(list, depth + 1, bits, nibble);
    let p =
      bits - ceil(children.reduce((sum, node) => sum + pow(bits - node.p), 0n));
    if (nibble && p <= 126) p -= p % 4;
    return { label, p, children };
  });
}
function place(
  branches: Branch[],
  root: Net,
  free: Gap[],
  fit: Fit,
  path: string[],
  hierarchy: string[],
) {
  for (const branch of branches.sort((a, b) => a.p - b.p)) {
    const cidr = take(free, root, branch.p, fit);
    if (branch.task) branch.task.s.cidr = cidr;
    else {
      const next = [...path, branch.label],
        parent = network(cidr);
      hierarchy.push(next.join(" / ") + " · " + cidr);
      place(branch.children, parent, [parent], fit, next, hierarchy);
    }
  }
}
export function design(c: Config, nets: Segment[], windowSize = 4096n) {
  if (!/^\d{1,39}$/.test(c.offset) || !/^\d{1,39}$/.test(c.repeat))
    throw Error(t("Startindex und Anzahl prüfen", "Check offset and count"));
  const offset = BigInt(c.offset);
  let total = 0n;
  const hierarchy: string[] = [];
  const growth = integer(c.growth, 0, 1000),
    mixed = c.mode === "mixed",
    rows = mixed ? c.lines.trim().split(/\r?\n/) : [""];
  if (!rows.length || !c.site.trim())
    throw Error(
      t("Standort und Bedarf erforderlich", "Provide a site and demand"),
    );
  const result: Segment[] = [],
    sizes = new Map<string, ReturnType<typeof dimension>>();
  for (const v6 of [false, true]) {
    if (c.family === (v6 ? "IPv4" : "IPv6")) continue;
    const root = network(v6 ? c.v6 : c.v4);
    if (
      root.v6 !== v6 ||
      root.n !== root.start ||
      !(v6 ? c.v6 : c.v4).includes("/")
    )
      throw Error(
        t("Basisnetz prüfen", "Check root prefix") + " · " + root.cidr,
      );
    const free = gaps(
      root,
      inventory(nets, c, root).map((i) => i.a),
    );
    const tasks = rows.flatMap((line, index) => {
      const fields = line.split(";").map((s) => s.trim());
      if (
        mixed &&
        (!fields[0] ||
          fields.length < 3 ||
          fields.length > 8 ||
          (!fields[1] && !fields[2]))
      )
        throw Error(t("Zeile prüfen", "Check row") + " " + (index + 1));
      const [name, four, six, site, building, floor, vlan, delegate] = fields;
      const expr = mixed
        ? v6
          ? six
          : four
        : ({
            hosts: v6 ? "/" : "h",
            addresses: "h",
            prefix: "/",
            bits: "b",
            net: "n",
            count: "s",
            lan: v6 ? "64x" : "h",
          }[c.mode] ?? "") + (v6 ? c.six : c.four);
      if (!expr) return [];
      const d = dimension(root, expr, growth, c.nibble);
      const requested = mixed
        ? 1n
        : c.mode === "count"
          ? d.count
          : BigInt(c.repeat);
      if (!mixed) {
        if (requested < 1n || requested * pow(root.bits - d.p) > root.size)
          throw Error(
            t("Bedarf zu groß oder leer", "Demand exceeds capacity or empty"),
          );
        if (requested > total) total = requested;
        if (offset >= requested) return [];
      }
      const count = mixed
        ? 1
        : Number(
            requested - offset > windowSize ? windowSize : requested - offset,
          );
      if (mixed && expr.startsWith("s"))
        throw Error("s → " + t("Anzahl Netze", "Subnet count"));
      return Array.from({ length: count }, (_, i) => {
        const id = crypto.randomUUID(),
          tag = mixed
            ? vlan
            : c.vlan
              ? String(BigInt(integer(c.vlan, 1, 4094)) + offset + BigInt(i))
              : "";
        sizes.set(id, d);
        const s: Segment = {
          id,
          site: site || c.site,
          building: building || c.building,
          floor: floor || c.floor,
          tenant: c.tenant.trim(),
          vrf: c.vrf.trim(),
          name: mixed
            ? name
            : c.name +
              (requested > 1n ? " " + String(offset + BigInt(i + 1)) : ""),
          vlan: tag || "",
          delegate: v6 ? delegate || c.delegate : "",
          until: c.until || undefined,
          state: "pending",
          cidr: "",
          gateway: "",
          dns: "",
          hosts: [],
          pools: [],
        };
        return { d, s };
      });
    });
    if (!mixed && tasks.length && offset) {
      const step = pow(root.bits - tasks[0].d.p),
        start = root.start + offset * step;
      for (let i = free.length - 1; i >= 0; i--) {
        if (free[i].end < start) free.splice(i, 1);
        else if (free[i].start < start) free[i].start = start;
      }
    }
    if (mixed && v6)
      place(
        group(tasks, 0, root.bits, c.nibble),
        root,
        free,
        c.fit,
        [],
        hierarchy,
      );
    else
      for (const { d, s } of tasks.sort((x, y) => x.d.p - y.d.p))
        s.cidr = take(free, root, d.p, c.fit);
    tasks.sort((x, y) => x.d.p - y.d.p);
    result.push(...tasks.map((o) => o.s));
  }
  if (!result.length || result.some((s) => expired(s)))
    throw Error(
      t(
        "Keine gültige Zuweisung oder Datum abgelaufen",
        "No valid assignment or date expired",
      ),
    );
  return { result, sizes, hierarchy, total };
}
