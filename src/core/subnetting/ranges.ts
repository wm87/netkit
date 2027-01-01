import { network } from "./address.ts";
import { design, inventory, gaps, type Config } from "./allocation.ts";
import type { Segment } from "../../plan.ts";
import { t } from "../../language.ts";

export type Series = { total: bigint; at: (index: bigint) => string };
export function equalRange(base: string, p: number): Series {
  const root = network(base);
  if (!Number.isInteger(p) || p < root.p || p > root.bits)
    throw RangeError("prefix");
  const total = 1n << BigInt(p - root.p);
  return {
    total,
    at(index) {
      if (index < 0n || index >= total) throw RangeError("index");
      return root.show(root.start + index * (root.size / total)) + "/" + p;
    },
  };
}

// Equal-sized allocations exhaust the selected gap before moving to another.
// The remainder before the aligned start is always smaller than one block.
export function planRanges(config: Config, stored: Segment[]): Series {
  if (config.mode === "mixed")
    throw Error(
      t(
        "Variable Präfixe einzeln planen",
        "Plan variable prefixes individually",
      ),
    );
  const seed = design(config, stored, 1n);
  const offset = BigInt(config.offset);
  const runs: {
    first: bigint;
    end: bigint;
    start: bigint;
    step: bigint;
    show: (n: bigint) => string;
    p: number;
  }[] = [];
  let total = 0n;
  for (const sample of seed.result) {
    const d = seed.sizes.get(sample.id)!;
    const root = network(sample.cidr.includes(":") ? config.v6 : config.v4);
    const step = 1n << BigInt(root.bits - d.p);
    const count = config.mode === "count" ? d.count : BigInt(config.repeat);
    if (config.vlan && BigInt(config.vlan) + count - 1n > 4094n)
      throw Error(
        t(
          "VLAN-Bereich überschritten. Erste VLAN-ID leeren.",
          "VLAN range exceeded. Clear the first VLAN ID.",
        ),
      );
    let left = count - offset;
    const lo = root.start + offset * step;
    const free = gaps(
      { start: lo, end: root.end },
      inventory(stored, config, root).map((x) => x.a),
    );
    if (config.fit === "Best Fit")
      free.sort((a, b) => Number(a.end - a.start - (b.end - b.start)));
    for (const gap of free) {
      const start = ((gap.start + step - 1n) / step) * step;
      const available = (gap.end - start + 1n) / step;
      const n = left < available ? left : available;
      if (n <= 0n) continue;
      runs.push({
        first: total,
        end: total + n,
        start,
        step,
        show: root.show,
        p: d.p,
      });
      total += n;
      left -= n;
      if (!left) break;
    }
    if (left)
      throw Error(
        t(
          "Gesamtbedarf passt nicht in ",
          "Full demand exceeds free space in ",
        ) + root.cidr,
      );
  }
  return {
    total,
    at(index) {
      if (index < 0n || index >= total) throw RangeError("index");
      let lo = 0,
        hi = runs.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (index >= runs[mid].end) lo = mid + 1;
        else hi = mid;
      }
      const run = runs[lo];
      return run.show(run.start + (index - run.first) * run.step) + "/" + run.p;
    },
  };
}
export async function writeRange(
  series: Series,
  start: bigint,
  end: bigint,
  sink: { write: (chunk: string) => Promise<void> },
  signal: AbortSignal,
  progress: (n: bigint) => void,
) {
  if (start < 1n || end > series.total || start > end)
    throw RangeError("Range");
  await sink.write("Number,CIDR\r\n");
  for (let i = start; i <= end;) {
    signal.throwIfAborted();
    let chunk = "";
    for (let n = 0; n < 1024 && i <= end; n++, i++)
      chunk += i + "," + series.at(i - 1n) + "\r\n";
    await sink.write(chunk);
    progress(i - start);
  }
  signal.throwIfAborted();
}
