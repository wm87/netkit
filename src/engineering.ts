import { network, address, type Rows } from "./net.ts";
import { t, fmt } from "./language.ts";
export function split(cidr: string) {
  const a = network(cidr);
  if (a.p === a.bits) return [];
  return [a.start, a.start + a.size / 2n].map(
    (n) => a.show(n) + "/" + (a.p + 1),
  );
}
export function transition(input: string, prefix: string): Rows {
  const a = network(input),
    p = network(prefix);
  if (
    !p.v6 ||
    p.n !== p.start ||
    ![32, 40, 48, 56, 64, 96].includes(p.p) ||
    ((p.n >> 56n) & 255n) !== 0n
  )
    throw Error(
      t(
        "Netzadresse mit /32, /40, /48, /56, /64 oder /96 und Null im u-Oktett eingeben.",
        "Enter a network with /32, /40, /48, /56, /64 or /96 and a zero u octet.",
      ),
    );
  if (input.includes("/") && !(a.v6 && a.n >> 112n === 0x2002n && a.p === 48))
    throw Error(
      t(
        "Einzeladresse oder 6to4-/48 eingeben.",
        "Enter a single address or 6to4 /48.",
      ),
    );
  const low = BigInt(p.p - 32);
  const encode = (v: bigint) =>
    p.p === 96
      ? p.n | v
      : p.n | ((v >> low) << 64n) | ((v & ((1n << low) - 1n)) << (56n - low));
  let v = a.n;
  if (a.v6) {
    if (v >= p.start && v <= p.end) {
      v =
        p.p === 96
          ? v & 0xffffffffn
          : (((v - p.n) >> 64n) << low) |
            ((v >> (56n - low)) & ((1n << low) - 1n));
      if (encode(v) !== a.n)
        throw Error(
          t("Nicht kanonische NAT64-Adresse.", "Non-canonical NAT64 address."),
        );
    } else if (v >> 112n === 0x2002n) v = (v >> 80n) & 0xffffffffn;
    else if (v >> 32n === 0xffffn) v &= 0xffffffffn;
    else
      throw Error(
        t(
          "Kein passendes NAT64-, 6to4- oder Mapped-Präfix.",
          "No matching NAT64, 6to4 or mapped prefix.",
        ),
      );
  }
  const ip = address(v, 32);
  const rows: Rows = [
    ["IPv4", ip],
    ["NAT64", address(encode(v), 128)],
    ["IPv4-mapped", "::ffff:" + ip],
    ["6to4 (legacy)", address((0x2002n << 112n) | (v << 80n), 128) + "/48"],
  ];
  if (p.cidr === "64:ff9b::/96" && network(ip).kind !== "Unicast")
    rows.push([
      t("Hinweis", "Note"),
      t(
        "Für Sonderadressen ein eigenes NAT64-Präfix verwenden.",
        "Use a network-specific NAT64 prefix for special addresses.",
      ),
    ]);
  return rows;
}
function numeric(s: string, min = 0, max = 1e6, int = false) {
  const n = Number(s.replace(",", "."));
  if (
    !/^-?\d+(?:[.,]\d+)?$/.test(s) ||
    !(n >= min && n <= max) ||
    (int && !Number.isInteger(n))
  )
    throw Error(
      t(
        "Wert außerhalb des zulässigen Bereichs",
        "Value outside allowed range",
      ) +
        " (" +
        min +
        " … " +
        max +
        ")",
    );
  return n;
}
export const tunnels: Record<string, number> = {
  IP: 0,
  PPPoE: 8,
  "IP-in-IPv4": 20,
  "IP-in-IPv6": 40,
  "GRE / IPv4": 24,
  "GRE / IPv6": 44,
  "VXLAN / IPv4": 50,
  "VXLAN / IPv6": 70,
  "WireGuard / IPv4": 60,
  "WireGuard / IPv6": 80,
};
export function mtu([base, ip, tunnel, extra, options]: string[]): Rows {
  const h = ip === "IPv6" ? 40 : 20;
  const overhead = tunnels[tunnel] + numeric(extra, 0, 65535, true);
  const inner = numeric(base, 68, 65535, true) - overhead;
  const mss = inner - h - 20,
    opts = numeric(options, 0, 40, true);
  if (
    opts % 4 ||
    inner < (h === 40 ? 1280 : 68) ||
    mss <= opts ||
    !Number.isFinite(inner)
  )
    throw Error(
      t(
        "MTU zu klein oder TCP-Optionen nicht auf 4 Byte ausgerichtet.",
        "MTU too small or TCP options not aligned to 4 bytes.",
      ),
    );
  const bytes = (n: number) => fmt(n) + " B";
  return [
    [t("Gesamter Overhead", "Total overhead"), bytes(overhead)],
    ["IP MTU", bytes(inner)],
    ["TCP MSS", bytes(mss)],
    [t("TCP-Nutzlast", "TCP payload"), bytes(mss - opts)],
    [t("UDP-Nutzlast", "UDP payload"), bytes(inner - h - 8)],
    [t("ICMP-Echo-Daten", "ICMP echo data"), bytes(inner - h - 8)],
  ];
}
export function fiber(values: string[]): Rows {
  const [
    tx,
    rx,
    distance,
    attenuation,
    connectors,
    cLoss,
    splices,
    sLoss,
    other,
    margin,
  ] = values.map((v, i) =>
    numeric(v, i < 2 ? -100 : 0, i < 2 ? 100 : 100000, i === 4 || i === 6),
  );
  const budget = tx - rx,
    fixed = connectors * cLoss + splices * sLoss + other,
    loss = distance * attenuation + fixed;
  const reserve = budget - loss - margin;
  const db = (n: number) => fmt(n) + " dB";
  const rows: Rows = [
    [t("Leistungsbudget", "Power budget"), db(budget)],
    [t("Faserdämpfung", "Fiber loss"), db(distance * attenuation)],
    [
      t("Stecker, Spleiße & Sonstiges", "Connectors, splices & other"),
      db(fixed),
    ],
    [t("Gesamtdämpfung", "Total loss"), db(loss)],
    [t("Empfangspegel", "Received power"), fmt(tx - loss) + " dBm"],
    [t("Rest nach Reserve", "Headroom after margin"), db(reserve)],
    [
      t("Maximale Länge nach Budget", "Budget-limited distance"),
      budget < fixed + margin
        ? t("Keine Strecke möglich", "No feasible span")
        : attenuation
          ? fmt((budget - fixed - margin) / attenuation) + " km"
          : "∞",
    ],
    [
      t("Bewertung", "Assessment"),
      reserve >= -1e-10
        ? t("Budget ausreichend", "Within budget")
        : t("Budget überschritten", "Over budget"),
    ],
  ];
  return rows;
}
