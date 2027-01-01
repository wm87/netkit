import { test } from "node:test";
import assert from "node:assert/strict";
import {
  equalRange,
  planRanges,
  writeRange,
} from "../src/core/subnetting/ranges.ts";
import { design, initial } from "../src/subnets.ts";
test("Direct seek through all 2^128 subnets and exact streamed output", async () => {
  const total = 1n << 128n;
  const virtual = planRanges(
    {
      ...initial,
      v6: "::/0",
      family: "IPv6",
      mode: "count",
      six: String(total),
      vlan: "",
    },
    [],
  );
  const equal = equalRange("::/0", 128);
  assert.equal(virtual.total, total);
  for (const i of [0n, 4096n, 1n << 110n, total - 1n])
    assert.equal(virtual.at(i), equal.at(i));
  assert.throws(() => virtual.at(total));
  assert.throws(() => virtual.at(-1n));
  let content = "";
  await writeRange(
    virtual,
    total,
    total,
    {
      async write(s) {
        content += s;
      },
    },
    new globalThis.AbortController().signal,
    () => {},
  );
  assert.equal(
    content,
    "Number,CIDR\r\n" +
      total +
      ",ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128\r\n",
  );
});
test("Random access agrees with both placement strategies across inventory gaps", () => {
  for (const fit of ["First Fit", "Best Fit"]) {
    const c = { ...initial, fit, repeat: "10", vlan: "" };
    const sample = design(c, []).result[0];
    const stored = [
      "10.40.0.64/26",
      "10.40.2.0/25",
      "10.40.3.0/25",
      "2001:db8:40:1::/64",
    ].map((cidr, i) => ({ ...sample, cidr, id: String(i) }));
    for (const offset of ["0", "1", "8"]) {
      const config = { ...c, offset };
      const virtual = planRanges(config, stored);
      const actual = design(config, stored).result.map((s) => s.cidr);
      assert.equal(virtual.total, BigInt(actual.length));
      assert.deepEqual(
        actual.map((_, i) => virtual.at(BigInt(i))),
        actual,
      );
    }
  }
});
test("A cancelled range export stops at the next chunk", async () => {
  const cancel = new globalThis.AbortController();
  let count = 0;
  await assert.rejects(
    writeRange(
      equalRange("::/0", 128),
      1n,
      1n << 128n,
      {
        async write() {
          count++;
        },
      },
      cancel.signal,
      () => cancel.abort(),
    ),
    { name: "AbortError" },
  );
  assert.equal(count, 2);
});

import {
  variableRange,
  manifest,
  readRanges,
} from "../src/core/subnetting/ranges.ts";
import { vlsm } from "../src/net.ts";
test("Stream variable demand across chunk boundaries, compact all IPv6 and round-trip", async () => {
  for (const [base, requests] of [
    ["192.168.0.0/16", "100 50 2 1 /27 /30 4"],
    ["2001:db8::/32", "/48,2,1;/64,1025"],
  ]) {
    async function* chunks() {
      for (const part of requests) yield part;
    }
    const a = await variableRange(base, chunks());
    const b = readRanges(manifest(a));
    const rows = vlsm(base, requests);
    assert.equal(b.total, BigInt(rows.length));
    rows.forEach(([, cidr], i) => assert.equal(b.at(BigInt(i)), cidr));
  }
  const entire = manifest(equalRange("::/0", 128));
  assert.ok(entire.length < 160);
  assert.equal(
    readRanges(entire).at((1n << 128n) - 1n),
    "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128",
  );
  assert.throws(() => readRanges(entire.replace("456", "457")));
  async function* tooMany() {
    yield "2,2,1";
  }
  await assert.rejects(variableRange("::/126", tooMany()));
});
test("One million VLSM allocations in a bounded prefix histogram", async () => {
  async function* data() {
    const batch = "/64 /80 2 1\n".repeat(1000);
    for (let n = 0; n < 250; n++) yield batch;
  }
  const result = await variableRange("2001:db8::/32", data());
  assert.equal(result.total, 1000000n);
  assert.equal(result.blocks.length, 4);
  assert.equal(result.at(0n), "2001:db8::/64");
  assert.ok(result.at(999999n).endsWith("/128"));
});

import { planDelta, validate } from "../src/plan.ts";
test("Delta contains only changed IDs even when JSONB reorders every field", () => {
  const plan = validate({
    version: 1,
    nets: design({ ...initial, family: "IPv4" }, []).result,
  });
  const before = {
    ...plan,
    nets: plan.nets.map((n) => Object.fromEntries(Object.entries(n).reverse())),
  };
  const changed = { ...plan.nets[0], name: "Front office" };
  const delta = planDelta(before, {
    version: 1,
    nets: [changed, plan.nets[1]],
  });
  assert.deepEqual(delta, { upsert: [changed], remove: [plan.nets[2].id] });
});
