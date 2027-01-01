import { createReadStream } from "node:fs";
import { open, readFile } from "node:fs/promises";
import {
  equalRange,
  variableRange,
  readRanges,
  manifest,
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
  base === "--ranges"
    ? readRanges(await readFile(target, "utf8"))
    : base.startsWith("--vlsm=")
      ? await variableRange(
          base.slice(7),
          createReadStream(target, { encoding: "utf8" }),
        )
      : base === "--plan"
        ? await (async () => {
            const input = JSON.parse(await readFile(target, "utf8"));
            return planRanges(
              { ...initial, ...input.config },
              validate(input.plan ?? { version: 1, nets: [] }).nets,
            );
          })()
        : equalRange(base, Number(target.replace(/^\//, "")));
const start = BigInt(first),
  end = last === "all" ? series.total : BigInt(last);
if (start < 1n || end < start || end > series.total)
  throw RangeError("1 … " + series.total);
const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
const out = await open(path, "wx");
try {
  if (path.endsWith(".nkr")) {
    if (start !== 1n || end !== series.total) throw Error("Use 1 all for .nkr");
    await out.writeFile(manifest(series));
  } else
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
