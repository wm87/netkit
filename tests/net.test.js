import test from "node:test";
import assert from "node:assert/strict";
import { network, calculate, aggregate, vlsm } from "../src/net.ts";
for (const [ip, bits] of [
  ["192.168.3.175", 32],
  ["2001:db8:0:1:2:3:4:ffff", 128],
]) {
  test("Alle Präfixe " + bits, () => {
    for (let p = 0; p <= bits; p++) {
      const a = network(ip, p);
      assert.equal(a.size, 2n ** BigInt(bits - p));
      assert.equal(a.start % a.size, 0n);
      assert.ok(a.start <= a.n && a.end >= a.n);
      assert.equal(a.end - a.start + 1n, a.size);
      assert.equal(network(a.cidr).start, a.start);
      assert.equal(network(a.show(a.end)).n, a.end);
    }
  });
}
test("IPv4", () => {
  const a = network("192.168.1.42/255.255.255.0");
  assert.equal(a.cidr, "192.168.1.0/24");
  assert.equal(a.usable, 254n);
  assert.equal(a.rows[4][1], "192.168.1.255");
  assert.equal(network("10.0.0.0/31").usable, 2n);
  assert.equal(network("10.0.0.1/32").usable, 1n);
});
test("IPv6", () => {
  assert.equal(network("2001:db8::abc/64").cidr, "2001:db8::/64");
  assert.equal(network("::/0").size, 1n << 128n);
  assert.equal(network("::ffff:192.0.2.1").n, 0xffffc0000201n);
});
test("Ungültige Eingaben", () => {
  for (const s of [
    "1",
    "01.1.1.1",
    "1.2.3.256",
    "1.2.3.4/255.0.255.0",
    "::/129",
    "::/",
    "1::2::3",
    "::/1/2",
  ])
    assert.throws(() => network(s), s);
  assert.throws(() => aggregate(":: 1.1.1.1"));
  assert.throws(() => vlsm("192.168.1.0/24", "200 100"));
});
test("Aggregation und Bereiche", () => {
  assert.deepEqual(
    aggregate("10.0.1.0/24 10.0.0.0/24 10.0.0.0/25 10.0.3.0/24"),
    ["10.0.0.0/23", "10.0.3.0/24"],
  );
  assert.deepEqual(
    calculate(4, ["::1", "::4"]).map((r) => r[1]),
    ["::1/128", "::2/127", "::4/128"],
  );
  assert.equal(calculate(5, ["::/0", "::1"])[3][1], "1");
});
test("Planung", () => {
  assert.equal(vlsm("10.0.0.0/24", "10,100")[1][1], "10.0.0.128/28");
  assert.equal(
    calculate(1, ["::/0", "128", String(1n << 128n)])[2][1],
    "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128",
  );
});
test("Hardware und Bandbreite", () => {
  assert.equal(
    calculate(7, ["00:11:22:33:44:55"])[4][1],
    "fe80::211:22ff:fe33:4455",
  );
  assert.equal(calculate(8, ["1", "100", "0"])[1][1], "80 s");
});
