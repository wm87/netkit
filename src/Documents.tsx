import { useState } from "react";
import { csv, external, headings, table, workbook } from "./exchange";
import { type Segment, inventoryRows, type Plan } from "./plan";
import { saveFile, download } from "./report";
import { t } from "./language";
import { zipSync } from "fflate";
import type { Rows } from "./net";
export function Documents({
  nets,
  all,
  plan,
}: {
  nets: Segment[];
  all: Segment[];
  plan: Plan;
}) {
  const [site, select] = useState(""),
    [hidden, hide] = useState<number[]>([]),
    [section, change] = useState("1"),
    [page, go] = useState(0),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  const filtered = nets.filter((s) => !site || s.site === site),
    cols = headings(),
    sites = [...new Set(nets.map((s) => s.site))],
    offset =
      Math.min(page, Math.max(0, Math.ceil(filtered.length / 50) - 1)) * 50;
  const doc = (rows: string[][], subset: Segment[]): Rows => [
    ...rows.flatMap((row) =>
      row
        .map((v, i): [string, string] => [cols[i], v])
        .filter((pair) => pair[1]),
    ),
    ...inventoryRows({ version: 1, nets: subset }),
  ];
  async function output(format: string) {
    warn("");
    lock(true);
    try {
      const items = ["PDF", "CSV", "XLSX"].includes(format)
        ? table(filtered, all)
        : [];
      const rows = [cols, ...items];
      if (format === "PDF")
        return await download(doc(items, filtered), "Subnetting", "pdf", [
          [t("Standort", "Site"), site || "*"],
          [t("Netze", "Networks"), String(filtered.length)],
        ]);
      if (format === "ZIP") {
        const { report } = await import("./pdf");
        const files: Record<string, Uint8Array> = {};
        for (const [i, s] of sites.entries()) {
          const subset = nets.filter((n) => n.site === s);
          const pdf = await report(
            "NetKit IPAM",
            [[t("Standort", "Site"), s]],
            doc(table(subset, all), subset),
          );
          files[i + 1 + "-" + s.replace(/[^\p{L}\d_-]/gu, "_") + ".pdf"] =
            new Uint8Array(await pdf.arrayBuffer());
        }
        return saveFile(
          new Blob([new Uint8Array(zipSync(files))]),
          "NetKit-Sites.zip",
        );
      }
      if (format === "XLSX")
        return saveFile(
          new Blob([new Uint8Array(workbook(rows))], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
          "NetKit.xlsx",
        );
      if (format === "CSV")
        return saveFile(
          new Blob(
            [csv(rows.map((row) => row.filter((_, i) => !hidden.includes(i))))],
            { type: "text/csv" },
          ),
          "NetKit.csv",
        );
      const yaml = format === "YAML",
        object =
          format === "JSON" || yaml
            ? { ...plan, nets: filtered }
            : external(filtered, format, section);
      saveFile(
        new Blob(
          [
            (yaml ? "%YAML 1.2\n---\n" : "") +
              JSON.stringify(object, null, 2) +
              "\n",
          ],
          { type: yaml ? "application/yaml" : "application/json" },
        ),
        "NetKit-" + format + (yaml ? ".yaml" : ".json"),
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <section>
      <div className="line">
        <h2>
          {t("Subnetztabelle", "Subnet table")} · {filtered.length}
        </h2>
        <label>
          <select
            aria-label={t("Standortfilter", "Site filter")}
            value={site}
            onChange={(e) => {
              select(e.target.value);
              go(0);
            }}
          >
            <option value="">{t("Alle Standorte", "All sites")}</option>
            {sites.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table(filtered.slice(offset, offset + 50), all, offset).map(
              (row) => (
                <tr key={row[0]}>
                  {row.map((v, i) => (
                    <td key={i}>{v || "–"}</td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {filtered.length > 50 && (
        <div className="line">
          <button disabled={!offset} onClick={() => go(offset / 50 - 1)}>
            ←
          </button>
          {offset + 1}–{Math.min(filtered.length, offset + 50)} /{" "}
          {filtered.length}
          <button
            disabled={offset + 50 >= filtered.length}
            onClick={() => go(offset / 50 + 1)}
          >
            →
          </button>
        </div>
      )}
      <details>
        <summary>
          {t("CSV-Spalten und Zielsystem", "CSV columns and target")}
        </summary>
        <div className="chips">
          {cols.map((h, i) => (
            <button
              key={h}
              aria-pressed={!hidden.includes(i)}
              onClick={() =>
                hide(
                  hidden.includes(i)
                    ? hidden.filter((x) => x !== i)
                    : [...hidden, i],
                )
              }
            >
              {h}
            </button>
          ))}
        </div>
        <label>
          phpIPAM sectionId
          <input value={section} onChange={(e) => change(e.target.value)} />
        </label>
        <p>
          {t(
            "Ziel-IDs für Mandant, VRF und VLAN vor API-Import zuordnen. ZIP enthält alle Standorte.",
            "Map tenant, VRF and VLAN IDs before API import. ZIP includes all sites.",
          )}
        </p>
      </details>
      <div className="line">
        {["XLSX", "PDF", "CSV", "JSON", "YAML", "NetBox", "phpIPAM", "ZIP"].map(
          (f) => (
            <button
              key={f}
              disabled={
                busy ||
                !filtered.length ||
                (f === "CSV" && hidden.length === cols.length)
              }
              onClick={() => void output(f)}
            >
              {f === "ZIP" ? t("Standort-PDFs · ZIP", "Site PDFs · ZIP") : f}
            </button>
          ),
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
