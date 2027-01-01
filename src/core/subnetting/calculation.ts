import { cover, network, prefix, type Net, type Rows } from "./address.ts";
import { dimension, gaps, take } from "./allocation.ts";
import { fmt, t } from "../../language.ts";
export const pageSize = 256n;
export function flsm(a: Net, target: string, first: string) {
  const p = prefix(target.replace(/^\//, ""), a.bits);
  dimension(a, "/" + p, 0, false);
  const total = 1n << BigInt(p - a.p),
    size = a.size / total;
  if (!/^\d{1,39}$/.test(first) || BigInt(first) < 1n || BigInt(first) > total)
    throw Error(
      t("Startnummer zwischen 1 und ", "Start number from 1 to ") + fmt(total),
    );
  const start = BigInt(first);
  const rows: Rows = [
    [t("Teilnetze gesamt", "Total subnets"), fmt(total)],
    [t("Adressen je Netz", "Addresses per subnet"), fmt(size)],
  ];
  for (let i = start; i <= total && i < start + pageSize; i++)
    rows.push([
      t("Teilnetz ", "Subnet ") + fmt(i),
      a.show(a.start + (i - 1n) * size) + "/" + p,
    ]);
  return { rows, start, total, size, p };
}
export function vlsm(base: string, requests: string): Rows {
  const a = network(base);
  const free = [{ start: a.start, end: a.end }];
  return requests
    .trim()
    .split(/[\s,;]+/)
    .map((x) => {
      if (!/^\/?\d{1,39}$/.test(x))
        throw Error(
          t(
            "Hostzahlen oder Präfixe mit / eingeben.",
            "Enter host counts or prefixes starting with /.",
          ),
        );
      const fixed = x.startsWith("/");
      const count = BigInt(fixed ? x.slice(1) : x);
      const { p } = dimension(a, fixed ? x : "h" + x, 0, false);
      return { p, count, label: fixed ? "/" + p : fmt(count) + " Hosts" };
    })
    .sort(
      (l, r) =>
        l.p - r.p || (l.count > r.count ? -1 : l.count < r.count ? 1 : 0),
    )
    .map(({ p, label }) => [label, take(free, a, p, "First Fit")]);
}

export function treeLayout(base: string, blocks: string[]) {
  const root = network(base);
  const nets = blocks
    .map((c) => network(c))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const paths = new Set<string>();
  for (const [i, n] of nets.entries()) {
    if (
      n.bits !== root.bits ||
      n.start < root.start ||
      n.end > root.end ||
      n.n !== n.start ||
      (i > 0 && nets[i - 1].end >= n.start)
    )
      throw Error(
        t(
          "Ungültige oder überlappende Teilnetze",
          "Invalid or overlapping subnets",
        ),
      );
    for (let p = n.p - 1; p >= root.p; p--) {
      const shift = BigInt(n.bits - p);
      const key = root.show((n.start >> shift) << shift) + "/" + p;
      if (paths.has(key)) break;
      paths.add(key);
    }
  }
  return {
    root: root.cidr,
    branches: [...paths],
    free: gaps(root, nets).flatMap((g) => cover(g.start, g.end, root.bits)),
  };
}
export function split(cidr: string) {
  const a = network(cidr);
  if (a.p === a.bits) return [];
  return [a.start, a.start + a.size / 2n].map(
    (n) => a.show(n) + "/" + (a.p + 1),
  );
}
