import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import {
  design,
  dimension,
  initial,
  zones,
  gaps,
  take,
  compact,
  inventory,
  stats,
} from "../src/subnets.ts";
import { network } from "../src/net.ts";
import { validate, transition, expired, empty } from "../src/plan.ts";
import {
  workbook,
  csv,
  external,
  readExchange,
  table,
  headings,
} from "../src/exchange.ts";
test("Exact capacity, growth and subnet counts", () => {
  const a = network("0.0.0.0/0"),
    b = network("::/0");
  for (const [x, p] of [
    ["h1", 32],
    ["h2", 31],
    ["h3", 29],
    ["h254", 24],
    ["b8", 24],
    ["n18", 18],
    ["s9", 4],
  ])
    assert.equal(dimension(a, x, 0, false).p, p);
  assert.equal(dimension(a, "254", 1, false).p, 23);
  assert.equal(dimension(b, "64x17", 0, true).p, 56);
  assert.equal(dimension(b, "64x17", 0, false).p, 59);
  assert.equal(dimension(b, "h" + (1n << 128n), 0, false).p, 0);
  assert.throws(() => dimension(b, "/129", 0, false));
  assert.equal(dimension(a, "s1025", 0, false).count, 1025n);
  const huge = design(
    {
      ...initial,
      family: "IPv6",
      mode: "count",
      v6: "::/0",
      six: String(1n << 128n),
      offset: String((1n << 128n) - 1n),
      vlan: "",
    },
    [],
  );
  assert.equal(
    huge.result[0].cidr,
    "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128",
  );
  assert.equal(zones(b)[0], "ip6.arpa.");
  assert.equal(zones(network("2001:db8::/61")).length, 8);
  assert.deepEqual(zones(network("2001:db8::/32")), [
    "8.b.d.0.1.0.0.2.ip6.arpa.",
  ]);
});
test("Dual-stack mixed hierarchy, overlap and routing contexts", () => {
  const nets = design({ ...initial, mode: "mixed", nibble: true }, []).result;
  assert.equal(nets.length, 8);
  const p = validate({ version: 1, nets });
  assert.deepEqual(
    nets.map((s) => network(s.cidr).p),
    [25, 27, 31, 32, 60, 64, 127, 128],
  );
  assert.equal(nets[4].delegate, "Router A");
  const other = { ...nets[0], id: "new", site: "new" };
  assert.throws(() => validate({ ...p, nets: [...nets, other] }));
  validate({ ...p, nets: [...nets, { ...other, vrf: "isolated" }] });
  const old = { ...other, until: "2000-01-01" };
  assert.ok(expired(old));
  validate({ ...p, nets: [...nets, old] });
  assert.equal(design(initial, [old]).result[0].cidr, nets[0].cidr);
  assert.equal(table(nets, nets)[6][13], "");
});
test("Best fit preserves large blocks and compaction improves fragmented space", () => {
  const a = network("10.0.0.0/24");
  const free = gaps(a, [network("10.0.0.128/26"), network("10.0.0.224/27")]);
  assert.equal(take([...free], a, 27, "First Fit"), "10.0.0.0/27");
  assert.equal(take([...free], a, 27, "Best Fit"), "10.0.0.192/27");
  const nets = design(
    { ...initial, family: "IPv4", four: "30", repeat: "2" },
    [],
  ).result;
  nets[1].cidr = "10.0.0.128/27";
  nets[0].cidr = "10.0.0.32/27";
  const c = compact(
    a,
    inventory(
      nets.map((s) => ({ ...s, state: "approved" })),
      initial,
      a,
    ),
  );
  assert.equal(stats(c.free).largest, 192n);
  assert.equal(c.moves.length, 2);
});
test("Only managers approve pending changes, journal is derived", () => {
  const nets = design(initial, []).result;
  const p = transition(empty, { version: 1, nets }, "editor", false);
  const next = {
    version: 1,
    nets: nets.map((s) => ({ ...s, state: "approved" })),
  };
  assert.throws(() => transition(p, next, "editor", false));
  assert.throws(() => transition(p, empty, "editor", false));
  assert.throws(() => transition(empty, next, "editor", false));
  const approved = transition(p, next, "admin", true);
  assert.equal(approved.changes.length, 12);
  assert.equal(approved.changes.at(-1).by, "admin");
});
test("Excel inline strings, CSV injection, NetBox and phpIPAM roundtrips", () => {
  const nets = design(initial, []).result;
  nets[0].name = "=1+2<&";
  const rows = [headings(), ...table(nets, nets)];
  const sheet = strFromU8(
    unzipSync(workbook(rows))["xl/worksheets/sheet1.xml"],
  );
  assert.match(sheet, /1\+2&lt;&amp;/);
  assert.match(sheet, /18446744073709551616/);
  assert.ok(csv(rows).includes("'=1+2"));
  for (const format of ["NetBox", "phpIPAM"]) {
    const data = external(nets, format, "2");
    assert.deepEqual(
      readExchange(data, "Demo").nets.map((n) => n.cidr),
      nets.map((n) => n.cidr),
    );
  }
});
