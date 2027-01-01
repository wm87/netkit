import { performance } from "node:perf_hooks";
import { equalRange, writeRange } from "../src/core/subnetting/ranges.ts";
import { strict as assert } from "node:assert";
const count = BigInt(process.argv[2] ?? "1000000");
const series = equalRange("2001:db8::/32", 64);
let chunks = 0,
  bytes = 0,
  lines = 0,
  peak = 0,
  tail = "";
const begin = performance.now();
await writeRange(
  series,
  1n,
  count,
  {
    async write(chunk) {
      chunks++;
      bytes += Buffer.byteLength(chunk);
      lines += chunk.split("\n").length - 1;
      tail = chunk.trimEnd().split("\n").at(-1);
      peak = Math.max(peak, process.memoryUsage().heapUsed);
    },
  },
  new AbortController().signal,
  () => {},
);
assert.equal(BigInt(lines), count + 1n);
assert.equal(tail, count + "," + series.at(count - 1n));
console.log(
  JSON.stringify({
    node: process.version,
    platform: process.platform,
    rows: String(count),
    chunks,
    bytes,
    peakSampledHeapMiB: peak / 1048576,
    seconds: (performance.now() - begin) / 1000,
  }),
);
