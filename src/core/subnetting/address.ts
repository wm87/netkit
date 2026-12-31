import ip from "ipaddr.js";
export type Rows = [string, string][];
import { t, fmt } from "../../language.ts";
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
export type Net = ReturnType<typeof network>;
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
