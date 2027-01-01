import { open, readFile } from "node:fs/promises";
import {
  equalRange,
  planRanges,
  writeRange,
} from "../src/core/subnetting/ranges.ts";
import { initial } from "../src/subnets.ts";
import { validate } from "../src/plan.ts";

const [base, target, first, last, path] = process.argv.slice(2);
if (!path)
  throw Error(
    "npm run range -- <CIDR> <prefix> <first> <last> <output.csv> | --plan <config.json> <first> <last> <output.csv>",
  );
const series =
  base === "--plan"
    ? await (async () => {
        const input = JSON.parse(await readFile(target, "utf8"));
        return planRanges(
          { ...initial, ...input.config },
          validate(input.plan ?? { version: 1, nets: [] }).nets,
        );
      })()
    : equalRange(base, Number(target.replace(/^\//, "")));
const start = BigInt(first),
  end = BigInt(last);
if (start < 1n || end < start || end > series.total)
  throw RangeError("1 … " + series.total);
const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
const out = await open(path, "wx");
try {
  await writeRange(
    series,
    start,
    end,
    { write: (chunk) => out.writeFile(chunk) },
    controller.signal,
    () => {},
  );
  await out.sync();
  console.log(String(end - start + 1n) + " CIDR");
} finally {
  await out.close();
}
