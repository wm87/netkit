import { network, prefix, type Net, type Rows } from "./address.ts";
import { dimension, take } from "./allocation.ts";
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
  if (a.v6)
    throw Error(
      t("VLSM benötigt ein IPv4-Netz.", "VLSM requires an IPv4 network."),
    );
  const free = [{ start: a.start, end: a.end }];
  return requests
    .trim()
    .split(/[\s,;]+/)
    .map((x) => {
      if (!/^\d{1,10}$/.test(x) || Number(x) < 1)
        throw Error(
          t("Positive Hostzahlen eingeben.", "Enter positive host counts."),
        );
      return Number(x);
    })
    .sort((a, b) => b - a)
    .map((count) => [
      fmt(count) + " Hosts",
      take(free, a, dimension(a, "h" + count, 0, false).p, "First Fit"),
    ]);
}
export function split(cidr: string) {
  const a = network(cidr);
  if (a.p === a.bits) return [];
  return [a.start, a.start + a.size / 2n].map(
    (n) => a.show(n) + "/" + (a.p + 1),
  );
}
