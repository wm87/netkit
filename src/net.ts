import {
  network,
  address,
  cover,
  type Net,
  type Rows,
} from "./core/subnetting/address.ts";
import { flsm, vlsm } from "./core/subnetting/calculation.ts";
import { fmt, t } from "./language.ts";
export * from "./core/subnetting/address.ts";
export { vlsm, flsm };
function pair(a: Net, b: Net) {
  if (a.bits !== b.bits)
    throw Error(
      t(
        "Beide Adressen müssen dieselbe IP-Version haben.",
        "Both addresses must use the same IP version.",
      ),
    );
}
export function aggregate(input: string) {
  const lines = input.trim().split(/[\s,;]+/);
  if (lines.length > 2048)
    throw Error(t("Maximal 2.048 Eingaben.", "Maximum 2,048 inputs."));
  const nets = lines
    .map((x) => network(x))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const ranges: Net[] = [];
  for (const n of nets) {
    pair(nets[0], n);
    const last = ranges.at(-1);
    if (!last || last.end + 1n < n.start) ranges.push(n);
    else if (n.end > last.end) last.end = n.end;
  }
  return ranges.flatMap((n) => cover(n.start, n.end, n.bits));
}
export function calculate(id: number, [x, y, z]: string[]): Rows {
  const list = (items: string[]): Rows =>
    items.map((s, i) => ["Block " + (i + 1), s]);
  if (id === 2) return vlsm(x, y);
  if (id === 3) return list(aggregate(x));
  if (id === 7) {
    const mac = x.trim().replace(/[-:.]/g, "").toLowerCase();
    if (!/^[a-f0-9]{12}$/.test(mac))
      throw Error(
        t(
          "MAC-Adresse mit 12 Hex-Ziffern eingeben.",
          "Enter 12 hexadecimal MAC digits.",
        ),
      );
    const first = parseInt(mac.slice(0, 2), 16);
    const eui =
      (first ^ 2).toString(16).padStart(2, "0") +
      mac.slice(2, 6) +
      "fffe" +
      mac.slice(6);
    return [
      ["MAC", mac.match(/../g)!.join(":")],
      [t("Adressierung", "Addressing"), first & 1 ? "Multicast" : "Unicast"],
      [
        t("Verwaltung", "Administration"),
        first & 2 ? t("Lokal", "Local") : t("Universell", "Universal"),
      ],
      ["Modified EUI-64", eui.match(/..../g)!.join(":")],
      [
        t("Link-Local (abgeleitet)", "Link-local (derived)"),
        first & 1
          ? t("Entfällt bei Multicast", "Not applicable to multicast")
          : address((0xfe80n << 112n) + BigInt("0x" + eui), 128),
      ],
    ];
  }
  if (id === 8) {
    const [gb, mbps, loss] = [x, y, z].map((v) => Number(v.replace(",", ".")));
    const rate = (mbps * (1 - loss / 100)) / 8,
      seconds = (gb * 1000) / rate;
    if (
      ![gb, mbps, loss, seconds].every(Number.isFinite) ||
      gb <= 0 ||
      mbps <= 0 ||
      loss < 0 ||
      loss >= 100 ||
      !z.trim()
    )
      throw Error(
        t(
          "Positive Werte und Overhead von 0 bis unter 100 % eingeben.",
          "Enter positive values and overhead from 0 to below 100%.",
        ),
      );
    return [
      [t("Nettodatenrate", "Net data rate"), fmt(rate) + " MB/s"],
      [t("Übertragungsdauer", "Transfer time"), fmt(seconds) + " s"],
      [t("In Minuten", "In minutes"), fmt(seconds / 60) + " min"],
      [t("In Stunden", "In hours"), fmt(seconds / 3600) + " h"],
    ];
  }
  const a = network(x);
  if (id === 6) return a.extra.slice(0, 7);
  if (id === 1) return flsm(a, y, z).rows;
  const b = network(y);
  pair(a, b);
  if (id === 4) {
    if (x.includes("/") || y.includes("/") || a.n > b.n)
      throw Error(
        t(
          "Start- und Endadresse aufsteigend ohne Präfix eingeben.",
          "Enter addresses in ascending order without prefixes.",
        ),
      );
    return list(cover(a.n, b.n, a.bits));
  }
  const lo = a.start > b.start ? a.start : b.start,
    hi = a.end < b.end ? a.end : b.end;
  return [
    [t("Netz A", "Network A"), a.cidr],
    [t("Netz B", "Network B"), b.cidr],
    [
      t("Beziehung", "Relationship"),
      lo > hi
        ? t("Getrennt", "Disjoint")
        : a.cidr === b.cidr
          ? t("Identisch", "Identical")
          : a.size > b.size
            ? t("A enthält B", "A contains B")
            : t("B enthält A", "B contains A"),
    ],
    [
      t("Gemeinsame Adressen", "Shared addresses"),
      fmt(lo > hi ? 0n : hi - lo + 1n),
    ],
  ];
}
