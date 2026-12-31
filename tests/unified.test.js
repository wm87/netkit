import test from "node:test";
import assert from "node:assert/strict";
import { network } from "../src/net.ts";
import { design, initial } from "../src/subnets.ts";
import { flsm, vlsm, split } from "../src/core/subnetting/calculation.ts";

test("Tree, FLSM and two-block plans agree for every splittable prefix", () => {
  for (const [ip, bits, family] of [
    ["192.0.2.255", 32, "IPv4"],
    ["2001:db8::ffff", 128, "IPv6"],
  ]) {
    for (let p = 0; p < bits; p++) {
      const base = network(ip + "/" + p);
      const children = split(base.cidr);
      const page = flsm(base, String(p + 1), "1");
      assert.deepEqual(
        page.rows.slice(2).map(([, cidr]) => cidr),
        children,
      );
      const plan = design(
        {
          ...initial,
          family,
          mode: "count",
          [bits === 32 ? "v4" : "v6"]: base.cidr,
          four: "2",
          six: "2",
          growth: "0",
          nibble: false,
          vlan: "",
        },
        [],
      );
      assert.deepEqual(
        plan.result.map((n) => n.cidr),
        children,
      );
    }
    assert.deepEqual(split(ip + "/" + bits), []);
  }
});

test("FLSM page bounds and IPv4 VLSM exact fits", () => {
  const base = network("10.0.0.0/15");
  const page = flsm(base, "255.255.255.0", "257");
  assert.equal(page.rows.at(-1)[1], "10.1.255.0/24");
  for (const n of ["0", "-1", "513", "1.5"])
    assert.throws(() => flsm(base, "24", n));
  assert.throws(() => flsm(base, "14", "1"));
  assert.deepEqual(
    vlsm("192.0.2.0/29", "1 2 2 2 1").map(([, cidr]) => cidr),
    [
      "192.0.2.0/31",
      "192.0.2.2/31",
      "192.0.2.4/31",
      "192.0.2.6/32",
      "192.0.2.7/32",
    ],
  );
  assert.throws(() => vlsm("192.0.2.0/29", "2 2 2 2 1"));
});
