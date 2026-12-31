import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { execFileSync } from "node:child_process";
import { network } from "../src/net.ts";
import { ready, reservations, vrfCommands } from "../src/provision.ts";
import { scope, type Segment } from "../src/plan.ts";
const id = z.number().int().positive();
const endpoint = z.url().refine((value) => {
  const url = new URL(value);
  return (
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    (url.protocol === "https:" ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1"))
  );
});
const context = {
  tenant: z.string().trim().max(120),
  vrf: z.string().trim().max(120),
};
const http = {
  url: endpoint,
  secret: z.string().regex(/^NETKIT_TARGET_[A-Z0-9_]+$/),
};
const ipam = {
  ...context,
  ...http,
  direction: z.enum(["pull", "push", "both"]),
  site: z.string().trim().min(1).max(120),
  vrfId: id.nullable(),
};
export const target = z.discriminatedUnion("type", [
  z.strictObject({
    ...ipam,
    type: z.literal("netbox"),
    tenantId: id.nullable(),
  }),
  z.strictObject({ ...ipam, type: z.literal("phpipam"), sectionId: id }),
  z.strictObject({ ...context, ...http, type: z.literal("kea"), subnetId: id }),
  z.strictObject({
    ...context,
    type: z.literal("linux"),
    device: z.string(),
    table: id,
    interfaces: z.array(z.string()),
  }),
]);
export type Target = z.infer<typeof target>;
type Ipam = Extract<Target, { direction: string }>;
const remoteId = z.union([id, z.string().regex(/^\d+$/)]).transform(Number);
const relation = z.object({ id: remoteId }).nullable().optional();
const record = z.object({
  id: remoteId,
  prefix: z.string().optional(),
  subnet: z.string().optional(),
  mask: z.union([z.number(), z.string()]).optional(),
  sectionId: remoteId.optional(),
  vrfId: remoteId.nullish(),
  vrf: relation,
  tenant: relation,
  description: z.string().nullish(),
});
export type Request = (
  method: string,
  path: string,
  body?: unknown,
) => Promise<unknown>;
export function client(t: Exclude<Target, { type: "linux" }>): Request {
  const secret = process.env[t.secret];
  if (!secret) throw Error("Missing " + t.secret);
  return async (method, path, body) => {
    const url = new URL(t.url.replace(/\/$/, "") + "/" + path);
    const response = await fetch(url, {
      method,
      signal: AbortSignal.timeout(15000),
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(t.type === "phpipam"
          ? { token: secret }
          : { Authorization: secret }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw Error(t.type + " HTTP " + response.status);
    const data = await response.json();
    if (data?.success === false) throw Error("Remote refused request");
    return data;
  };
}
export async function exchange(t: Ipam, nets: Segment[], request: Request) {
  const netbox = t.type === "netbox",
    base = netbox ? "ipam/prefixes/" : "subnets/";
  const remote = new Map<string, z.infer<typeof record>>(),
    managed = new Map<string, string>();
  let offset = 0;
  for (;;) {
    const response = await request(
      "GET",
      netbox ? base + "?limit=200&offset=" + offset : base,
    );
    const page = netbox
      ? z
          .object({ results: z.array(record), next: z.string().nullable() })
          .parse(response)
      : {
          results: z.object({ data: z.array(record) }).parse(response).data,
          next: null,
        };
    for (const row of page.results) {
      if (
        netbox
          ? (row.tenant?.id ?? null) !== t.tenantId ||
            (row.vrf?.id ?? null) !== t.vrfId
          : row.sectionId !== t.sectionId || (row.vrfId || null) !== t.vrfId
      )
        continue;
      const value = row.prefix ?? row.subnet + "/" + row.mask;
      const parsed = network(value);
      if (!value.includes("/") || parsed.n !== parsed.start)
        throw Error("Invalid remote prefix");
      const cidr = parsed.cidr;
      const owner = row.description?.match(/^\[NetKit ([^\]]+)\] /)?.[1];
      if (owner) managed.set(owner, cidr);
      if (remote.has(cidr)) throw Error("Ambiguous remote prefix " + cidr);
      remote.set(cidr, row);
    }
    if (!page.next) break;
    if (!page.results.length) throw Error("Invalid page");
    offset += page.results.length;
  }
  const added: Segment[] = [],
    writes: { method: string; path: string; body: Record<string, unknown> }[] =
      [],
    conflicts: string[] = [];
  const existing = new Set(
    nets.filter((n) => scope(t) === scope(n)).map((n) => n.cidr),
  );
  if (t.direction !== "push")
    for (const [cidr, row] of remote) {
      if (existing.has(cidr) || row.description?.startsWith("[NetKit "))
        continue;
      added.push({
        id: crypto.randomUUID(),
        tenant: t.tenant,
        vrf: t.vrf,
        site: t.site,
        name: row.description?.trim().slice(0, 120) || cidr,
        cidr,
        vlan: "",
        gateway: "",
        dns: "",
        hosts: [],
        pools: [],
        state: "pending",
      });
    }
  if (t.direction !== "pull")
    for (const n of ready(nets, t)) {
      const a = network(n.cidr),
        old = remote.get(a.cidr);
      if (managed.has(n.id) && managed.get(n.id) !== n.cidr) {
        conflicts.push(n.cidr);
        continue;
      }
      const marker = "[NetKit " + n.id + "] ",
        description = (marker + n.site + " · " + n.name).slice(0, 200);
      if (old) {
        if (!old.description?.startsWith(marker)) {
          conflicts.push(a.cidr);
          continue;
        }
        if (old.description !== description)
          writes.push({
            method: "PATCH",
            path: base + old.id + "/",
            body: { description },
          });
      } else
        writes.push({
          method: "POST",
          path: base,
          body: netbox
            ? {
                prefix: a.cidr,
                description,
                tenant: t.tenantId,
                vrf: t.vrfId,
                status: "active",
              }
            : {
                subnet: a.show(a.start),
                mask: a.p,
                description,
                sectionId: t.sectionId,
                vrfId: t.vrfId ?? 0,
              },
        });
    }
  return { added, writes, conflicts };
}
export async function kea(
  t: Extract<Target, { type: "kea" }>,
  nets: Segment[],
  request: Request,
  apply: boolean,
) {
  async function command(command: string, args?: unknown) {
    const answer = await request("POST", "", {
      command,
      service: ["dhcp6"],
      ...(args ? { arguments: args } : {}),
    });
    const reply = z
      .object({ result: z.literal(0), arguments: z.unknown() })
      .parse(Array.isArray(answer) ? answer[0] : answer);
    return reply.arguments;
  }
  const config = z.object({
    Dhcp6: z.looseObject({
      subnet6: z.array(
        z.looseObject({
          id,
          reservations: z
            .array(
              z.looseObject({
                duid: z.string().optional(),
                "user-context": z.record(z.string(), z.unknown()).optional(),
              }),
            )
            .optional(),
        }),
      ),
    }),
  });
  const original = config.parse(await command("config-get"));
  const next = structuredClone(original);
  const subnet = next.Dhcp6.subnet6.find((s) => s.id === t.subnetId);
  if (!subnet) throw Error("Unknown Kea subnet");
  const desired = reservations(ready(nets, t));
  const owner = scope(t);
  const keep = (subnet.reservations ?? []).filter(
    (r) => r["user-context"]?.netkit !== owner,
  );
  if (desired.some((d) => keep.some((r) => r.duid?.toLowerCase() === d.duid)))
    throw Error("Unmanaged DUID collision");
  subnet.reservations = [
    ...keep,
    ...desired.map((d) => ({ ...d, "user-context": { netkit: owner } })),
  ];
  if (isDeepStrictEqual(next, original)) return false;
  await command("config-test", next);
  if (apply) {
    if (!isDeepStrictEqual(config.parse(await command("config-get")), original))
      throw Error("Concurrent Kea change");
    await command("config-set", next);
  }
  return true;
}
export function linux(
  t: Extract<Target, { type: "linux" }>,
  apply: boolean,
  execute = (args: string[]) =>
    execFileSync("ip", args, { encoding: "utf8", timeout: 10000 }),
) {
  const commands = vrfCommands(t.device, t.table, t.interfaces);
  const links = z
    .array(
      z.object({
        ifname: z.string(),
        master: z.string().optional(),
        flags: z.array(z.string()),
        linkinfo: z
          .object({
            info_kind: z.string().optional(),
            info_data: z.object({ table: z.number().optional() }).optional(),
          })
          .optional(),
      }),
    )
    .parse(JSON.parse(execute(["-j", "-d", "link", "show"])));
  const current = links.find((l) => l.ifname === t.device);
  if (
    current &&
    (current.linkinfo?.info_kind !== "vrf" ||
      current.linkinfo.info_data?.table !== t.table)
  )
    throw Error("VRF device conflict");
  if (
    links.some(
      (l) =>
        l.ifname !== t.device &&
        l.linkinfo?.info_kind === "vrf" &&
        l.linkinfo.info_data?.table === t.table,
    )
  )
    throw Error("VRF table conflict");
  const pending = commands.filter((_, i) => {
    if (!i) return !current;
    if (i === 1) return !current?.flags.includes("UP");
    const port = links.find((l) => l.ifname === t.interfaces[i - 2]);
    if (!port || (port.master && port.master !== t.device))
      throw Error("VRF interface conflict");
    return !port.master;
  });
  if (apply) for (const cmd of pending) execute(cmd);
  return pending;
}
