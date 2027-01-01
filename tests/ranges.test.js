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
