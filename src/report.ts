import { t } from "./language";
import type { Rows } from "./net";
export function saveFile(data: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export async function download(
  rows: Rows,
  title: string,
  format: string,
  inputs: Rows = [],
) {
  const name = "NetKit-" + title.replaceAll("/", "-") + "." + format;
  if (format === "pdf") {
    const { report } = await import("./pdf");
    return saveFile(await report(title, inputs, rows), name);
  }
  const fields = t("Feld;Wert", "Field;Value");
  const csv = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            (/^\s*[=+\-@]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"',
        )
        .join(";"),
    )
    .join("\r\n");
  const json = JSON.stringify(
    rows.map(([feld, wert]) =>
      t("de", "en") === "de" ? { feld, wert } : { field: feld, value: wert },
    ),
    null,
    2,
  );
  saveFile(
    new Blob([format === "csv" ? "\uFEFF" + fields + "\r\n" + csv : json], {
      type: format === "csv" ? "text/csv" : "application/json",
    }),
    name,
  );
}
