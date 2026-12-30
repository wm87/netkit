import ip from "ipaddr.js";
export type Rows = [string, string][];
import { t, fmt } from "./language.ts";
export { fmt };

export function address(n: bigint, bits: number) {
  const a = ip.fromByteArray(
    Array.from({ length: bits / 8 }, (_, i) =>
      Number((n >> BigInt(bits - 8 * i - 8)) & 255n),
    ),
  );
  return a instanceof ip.IPv6 ? a.toRFC5952String() : a.toString();
}
export function prefix(value: string, bits: number) {
  if (
    bits === 32 &&
    value.includes(".") &&
    ip.IPv4.isValidFourPartDecimal(value)
  ) {
    const p = ip.IPv4.parse(value).prefixLengthFromSubnetMask();
    if (p !== null) return p;
  }
  if (!/^\d{1,3}$/.test(value) || Number(value) > bits)
    throw Error(
      t("Präfix von 0 bis ", "Prefix from 0 to ") +
        bits +
        t(" oder gültige Netzmaske eingeben.", " or a valid mask."),
    );
  return Number(value);
}
export function network(input: string, fallback?: number) {
  const [raw, s, ...rest] = input.trim().split("/");
  const v6 = raw.includes(":"),
    bits = v6 ? 128 : 32;
  if (
    rest.length ||
    raw.length > 45 ||
    !(v6
      ? /^[\da-f:.]+$/i.test(raw) && ip.IPv6.isValid(raw)
      : ip.IPv4.isValidFourPartDecimal(raw))
  )
    throw Error(
      t(
        "Gültige IPv4- oder IPv6-Adresse eingeben.",
        "Enter a valid IPv4 or IPv6 address.",
      ),
    );
  const p = prefix(s ?? String(fallback ?? bits), bits);
  const a = ip.parse(raw);
  const n = a.toByteArray().reduce((x, y) => x * 256n + BigInt(y), 0n);
  const size = 1n << BigInt(bits - p),
    wild = size - 1n,
    mask = (1n << BigInt(bits)) - size;
  const start = n & mask,
    end = start + wild,
    reserve = !v6 && p < 31 ? 1n : 0n;
  const show = (x: bigint) => address(x, bits);
  const hex = n.toString(16).padStart(bits / 4, "0"),
    binary = n.toString(2).padStart(bits, "0");
  const ptr = v6
    ? hex.split("").reverse().join(".") + ".ip6.arpa"
    : show(n).split(".").reverse().join(".") + ".in-addr.arpa";
  const cidr = show(start) + "/" + p;
  const names: Record<string, string> = {
    private: t("Privat", "Private"),
    uniqueLocal: "Unique Local",
    reserved: t("Reserviert", "Reserved"),
    linkLocal: "Link-Local",
    unspecified: t("Unbestimmt", "Unspecified"),
    carrierGradeNat: "CGNAT",
    unicast: "Unicast",
    loopback: "Loopback",
    multicast: "Multicast",
  };
  const kind = names[a.range()] ?? a.range();
  const rows: Rows = [
    [t("Netzwerkadresse", "Network address"), show(start)],
    [t("CIDR-Notation", "CIDR notation"), cidr],
    [
      v6 ? t("Präfixmaske", "Prefix mask") : t("Subnetzmaske", "Subnet mask"),
      show(mask),
    ],
    [t("Wildcard-Maske", "Wildcard mask"), show(wild)],
  ];
  if (!v6)
    rows.push([
      t("Broadcast-Adresse", "Broadcast address"),
      reserve ? show(end) : t("Entfällt", "Not applicable"),
    ]);
  rows.push(
    [
      v6 ? t("Erste Adresse", "First address") : t("Erster Host", "First host"),
      show(start + reserve),
    ],
    [
      v6 ? t("Letzte Adresse", "Last address") : t("Letzter Host", "Last host"),
      show(end - reserve),
    ],
  );
  const extra: Rows = [
    [t("IP-Adresse", "IP address"), show(n)],
    [t("Adresstyp", "Address type"), kind],
    ["Reverse DNS", ptr],
    [t("Hexadezimal", "Hexadecimal"), "0x" + hex],
    [t("Dezimal", "Decimal"), String(n)],
    [t("Binär", "Binary"), binary],
  ];
  if (v6)
    extra.push([
      t("Ausgeschrieben", "Expanded"),
      hex.match(/.{4}/g)!.join(":"),
    ]);
  else extra.push(["IPv4-Mapped", "::ffff:" + show(n)]);
  if (start > 0n)
    extra.push([
      t("Vorheriges Netz", "Previous network"),
      show(start - size) + "/" + p,
    ]);
  if (end + 1n < 1n << BigInt(bits))
    extra.push([t("Nächstes Netz", "Next network"), show(end + 1n) + "/" + p]);
  return {
    bits,
    v6,
    n,
    p,
    size,
    usable: size - 2n * reserve,
    start,
    end,
    show,
    kind,
    rows,
    extra,
    cidr,
    binary,
  };
}
type Net = ReturnType<typeof network>;
export function cover(lo: bigint, hi: bigint, bits: number) {
  const out: string[] = [];
  while (lo <= hi) {
    let step = 1n,
      p = bits;
    while (lo % (2n * step) === 0n && lo + 2n * step - 1n <= hi) {
      step *= 2n;
      p--;
    }
    out.push(address(lo, bits) + "/" + p);
    lo += step;
  }
  return out;
}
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
export function vlsm(base: string, requests: string) {
  const a = network(base);
  if (a.v6)
    throw Error(
      t("VLSM benötigt ein IPv4-Netz.", "VLSM requires an IPv4 network."),
    );
  const sizes = requests
    .trim()
    .split(/[\s,;]+/)
    .map((x) => {
      if (!/^\d{1,10}$/.test(x) || Number(x) < 1)
        throw Error(
          t("Positive Hostzahlen eingeben.", "Enter positive host counts."),
        );
      return Number(x);
    })
    .sort((x, y) => y - x);
  if (sizes.length > 1024)
    throw Error(t("Maximal 1.024 Teilnetze.", "Maximum 1,024 subnets."));
  let next = a.start;
  return sizes.map((count) => {
    let size = 1n,
      p = 32;
    while (size < BigInt(count + (count > 2 ? 2 : 0))) {
      size *= 2n;
      p--;
    }
    const cidr = a.show(next) + "/" + p;
    next += size;
    if (next > a.end + 1n)
      throw Error(
        t("Das Ausgangsnetz ist zu klein.", "Parent network too small."),
      );
    return [fmt(count) + " Hosts", cidr] as [string, string];
  });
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
  if (id === 1) {
    const p = prefix(y.replace(/^\//, ""), a.bits);
    if (p < a.p)
      throw Error(
        t("Zielpräfix muss mindestens /", "Minimum target prefix /") +
          a.p +
          t(" sein.", "."),
      );
    const total = 1n << BigInt(p - a.p);
    if (!/^\d{1,39}$/.test(z) || BigInt(z) < 1n || BigInt(z) > total)
      throw Error(
        t("Startnummer zwischen 1 und ", "Start index between 1 and ") +
          fmt(total) +
          t(" eingeben.", "."),
      );
    const rows: Rows = [
      [t("Teilnetze gesamt", "Total subnets"), fmt(total)],
      [t("Adressen je Netz", "Addresses per subnet"), fmt(a.size / total)],
    ];
    for (let i = BigInt(z) - 1n; i < total && rows.length < 258; i++)
      rows.push([
        t("Teilnetz ", "Subnet ") + fmt(i + 1n),
        a.show(a.start + i * (a.size / total)) + "/" + p,
      ]);
    return rows;
  }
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
