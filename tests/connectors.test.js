import test from "node:test";
import assert from "node:assert/strict";
import { exchange, kea, linux, target } from "../server/connectors.ts";
import { initial, design } from "../src/subnets.ts";
import { validate, transition, empty } from "../src/plan.ts";
const profile = {
  url: "https://ipam.example.invalid/api/",
  secret: "NETKIT_TARGET_IPAM",
  tenant: "lab",
  vrf: "blue",
};
const n = {
  ...design(
    { ...initial, family: "IPv6", repeat: "1", tenant: "lab", vrf: "blue" },
    [],
  ).result[0],
  state: "approved",
  delegate: "00:03:00:01:de:ad:be:ef:00:01",
};
for (const type of ["netbox", "phpipam"])
  test(
    type + " · pagination, scoped imports, conflict, idempotency",
    async () => {
      const netbox = type === "netbox";
      const conf = target.parse({
        ...profile,
        type,
        direction: "both",
        site: "Import",
        vrfId: 4,
        ...(netbox ? { tenantId: 1 } : { sectionId: 1 }),
      });
      const rows = [
        {
          id: 2,
          prefix: "10.10.0.0/16",
          vrf: { id: 4 },
          tenant: { id: 1 },
          sectionId: 1,
          vrfId: 4,
        },
        {
          id: 3,
          prefix: "10.20.0.0/16",
          tenant: { id: 9 },
          sectionId: 9,
          vrfId: 4,
        },
      ];
      const read = async (_, path) =>
        netbox
          ? path.includes("offset=0")
            ? { results: rows.slice(0, 1), next: "https://untrusted.invalid/" }
            : { results: rows.slice(1), next: null }
          : { data: rows };
      const a = await exchange(conf, [n, { ...n, vrf: "red" }], read);
      assert.equal(a.added.length, 1);
      assert.equal(a.added[0].state, "pending");
      assert.equal(a.writes.length, 1);
      const description = a.writes[0].body.description;
      rows.push({
        id: 4,
        description,
        ...(netbox
          ? { prefix: n.cidr, vrf: { id: 4 }, tenant: { id: 1 } }
          : { subnet: "2001:db8:40::", mask: "64", vrfId: 4, sectionId: 1 }),
      });
      assert.equal((await exchange(conf, [n], read)).writes.length, 0);
      assert.equal(
        (await exchange(conf, [{ ...n, name: "Updated" }], read)).writes[0]
          .method,
        "PATCH",
      );
      rows.at(-1).description = "foreign";
      assert.deepEqual((await exchange(conf, [n], read)).conflicts, [n.cidr]);
    },
  );
test("Kea · preserve unmanaged reservations, validate before apply and detect drift", async () => {
  const c = target.parse({ ...profile, type: "kea", subnetId: 3 });
  const original = {
    Dhcp6: { subnet6: [{ id: 3, reservations: [{ duid: "01:02:03:04" }] }] },
  };
  let config = original;
  const calls = [];
  const request = async (_, path, body) => {
    calls.push(body.command);
    if (body.command === "config-set") config = body.arguments;
    return [{ result: 0, arguments: config }];
  };
  await kea(c, [n], request, true);
  assert.deepEqual(calls, [
    "config-get",
    "config-test",
    "config-get",
    "config-set",
  ]);
  assert.equal(config.Dhcp6.subnet6[0].reservations.length, 2);
  assert.equal(await kea(c, [n], request, true), false);
  config = original;
  await assert.rejects(
    kea(
      c,
      [n],
      async (...args) => {
        if (args[2].command === "config-test")
          config = { Dhcp6: { subnet6: [] } };
        return request(...args);
      },
      true,
    ),
    /Concurrent/,
  );
});
test("Linux · only create missing VRFs and reject occupied ports", () => {
  const t = target.parse({
    type: "linux",
    tenant: "lab",
    vrf: "blue",
    device: "blue",
    table: 1000,
    interfaces: ["lab0"],
  });
  const calls = [];
  const steps = linux(t, true, (args) => {
    calls.push(args);
    return '[{"ifname":"lab0","flags":[]}]';
  });
  assert.equal(steps.length, 3);
  assert.equal(calls.length, 4);
  assert.throws(() =>
    linux(t, true, () => '[{"ifname":"lab0","flags":[],"master":"other"}]'),
  );
  assert.throws(() => linux({ ...t, device: "bad;name" }, true));
});
test("Bulk planning and persistent history above 1024 prefixes", () => {
  const c = {
    ...initial,
    family: "IPv4",
    mode: "prefix",
    four: "24",
    v4: "10.0.0.0/8",
    repeat: "1500",
    vlan: "",
  };
  const plan = validate({ version: 1, nets: design(c, []).result });
  assert.equal(transition(empty, plan, "lab", true).changes.length, 1500);
  assert.equal(plan.nets.at(-1).cidr, "10.5.219.0/24");
});
