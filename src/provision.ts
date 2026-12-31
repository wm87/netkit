import { expired, scope, type Segment } from "./plan.ts";
import { network } from "./net.ts";
export type Domain = { tenant: string; vrf: string };
export function ready(nets: Segment[], d: Domain) {
  return nets.filter(
    (s) => scope(s) === scope(d) && !expired(s) && s.state === "approved",
  );
}
export function reservations(nets: Segment[]) {
  const byDuid = new Map<string, string[]>();
  for (const n of nets) {
    if (!n.delegate || !network(n.cidr).v6) continue;
    const key = n.delegate.toLowerCase();
    if (!/^(?:[0-9a-f]{2}:){3,129}[0-9a-f]{2}$/.test(key))
      throw Error("DUID · " + n.cidr);
    const group = byDuid.get(key) ?? [];
    group.push(n.cidr);
    byDuid.set(key, group);
  }
  return [...byDuid].map(([duid, prefixes]) => ({
    duid,
    prefixes: prefixes.sort(),
  }));
}
export function vrfCommands(
  device: string,
  table: number,
  interfaces: string[],
) {
  if (
    ![device, ...interfaces].every(
      (v) => /^[a-zA-Z][a-zA-Z0-9_.-]{0,14}$/.test(v) && v !== "lo",
    ) ||
    interfaces.includes(device) ||
    !Number.isInteger(table) ||
    table < 256 ||
    table > 4294967294
  )
    throw Error("VRF device / table / interface");
  return [
    ["link", "add", "dev", device, "type", "vrf", "table", String(table)],
    ["link", "set", "dev", device, "up"],
    ...interfaces.map((n) => ["link", "set", "dev", n, "master", device]),
  ];
}
