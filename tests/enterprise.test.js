import test from "node:test";
import assert from "node:assert/strict";
import { transition, split, mtu, fiber } from "../src/engineering.ts";
import { inspect, validate } from "../src/plan.ts";
import { network } from "../src/net.ts";
test("NAT64 round trip across every legal prefix", () => {
  for (const length of [32, 40, 48, 56, 64, 96]) {
    const prefix = "2001:db8::/" + length;
    const mapped = transition("192.0.2.33", prefix)[1][1];
    assert.equal(transition(mapped, prefix)[0][1], "192.0.2.33");
    assert.equal((network(mapped).n >> 56n) & 255n, 0n);
  }
  assert.equal(
    transition("192.0.2.33", "64:ff9b::/96")[1][1],
    "64:ff9b::c000:221",
  );
  assert.equal(
    transition("2002:c000:221::/48", "64:ff9b::/96")[0][1],
    "192.0.2.33",
  );
  assert.equal(
    transition("::ffff:c000:221", "64:ff9b::/96")[0][1],
    "192.0.2.33",
  );
  assert.throws(() => transition("192.0.2.33", "2001:db8::/80"));
});
test("Split leaves", () => {
  assert.deepEqual(split("::/0"), ["::/1", "8000::/1"]);
  assert.deepEqual(split("10.0.0.0/31"), ["10.0.0.0/32", "10.0.0.1/32"]);
  assert.deepEqual(split("::1/128"), []);
});
test("Encapsulation and options", () => {
  const rows = mtu(["1500", "IPv4", "WireGuard / IPv6", "0", "12"]);
  assert.equal(rows[2][1], "1.380 B");
  assert.equal(rows[3][1], "1.368 B");
  assert.throws(() => mtu(["1280", "IPv6", "PPPoE", "0", "0"]));
});
test("Fiber budget", () => {
  const values = ["-3", "-24", "20", "0.35", "2", "0.5", "4", "0.1", "0", "3"];
  assert.equal(fiber(values)[5][1], "9,6 dB");
  values[2] = "90";
  assert.equal(fiber(values).at(-1)[1], "Budget überschritten");
});
const net = {
  site: "Berlin",
  id: "1",
  name: "LAN",
  cidr: "10.0.0.0/24",
  dns: "",
  gateway: "10.0.0.1",
  vlan: "20",
  hosts: [
    { name: "PC", ip: "10.0.0.5", mac: "02:01:02:03:04:05", status: "dhcp" },
  ],
  pools: [
    {
      first: "10.0.0.1",
      last: "10.0.0.100",
      lease: 60,
      exclude: "10.0.0.5-10.0.0.8,10.0.0.7-10.0.0.10",
    },
  ],
};
test("DHCP exclusions and ranges", () => {
  const a = inspect(net);
  assert.equal(a.dynamic, 93n);
  assert.equal(a.next, "10.0.0.101");
  assert.deepEqual(a.pools[0].ranges, [
    "10.0.0.2 – 10.0.0.4",
    "10.0.0.11 – 10.0.0.100",
  ]);
  for (const bad of [
    { pools: [] },
    { gateway: "10.0.0.5" },
    { pools: [...net.pools, ...net.pools] },
    { gateway: "10.0.0.255" },
  ])
    assert.throws(() => inspect({ ...net, ...bad }));
});
test("Inventory scope, VLAN, restore validation", () => {
  const plan = (extra) =>
    validate({ version: 1, nets: [net, { ...net, id: "2", ...extra }] });
  assert.throws(() => plan({ vlan: "10" }));
  assert.throws(() => plan({ site: "Bonn", vlan: "4095" }));
  assert.throws(() =>
    plan({ cidr: "10.1.0.0/24", gateway: "", pools: [], hosts: [] }),
  );
  assert.equal(plan({ site: "Bonn" }).nets.length, 2);
  assert.equal(
    plan({ cidr: "2001:db8::/64", gateway: "", pools: [], hosts: [] }).nets
      .length,
    2,
  );
  assert.throws(() => validate({ version: 2, nets: [] }));
});
