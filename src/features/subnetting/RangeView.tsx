import { useEffect, useRef, useState } from "react";
import { saveFile } from "../../report";
import {
  manifest,
  readRanges,
  variableRange,
} from "../../core/subnetting/ranges";
import { type Series, writeRange } from "../../core/subnetting/ranges";
import { fmt, t } from "../../language";
type Picker = (options: {
  suggestedName: string;
}) => Promise<FileSystemFileHandle>;
async function* readText(file: File) {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
export function RangeView({
  create,
  vlsmBase,
}: {
  create?: () => Series;
  vlsmBase?: string;
}) {
  const [series, set] = useState<Series>(),
    [notice, status] = useState(""),
    [first, from] = useState("1"),
    [last, to] = useState(""),
    [busy, lock] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const start = /^\d{1,40}$/.test(first) ? BigInt(first) : 0n,
    end = /^\d{1,40}$/.test(last) ? BigInt(last) : 0n;
  const valid = series && start > 0n && start <= series.total;
  const picker = (window as Window & { showSaveFilePicker?: Picker })
    .showSaveFilePicker;
  function display(data: Series) {
    set(data);
    status("");
    from("1");
    to(String(data.total > 100000n ? 100000n : data.total));
  }
  async function load(file: File) {
    const abort = new AbortController();
    controller.current = abort;
    lock(true);
    status(t("Datei wird gelesen …", "Reading file …"));
    try {
      if (file.name.toLowerCase().endsWith(".nkr"))
        display(readRanges(await file.text()));
      else if (vlsmBase)
        display(await variableRange(vlsmBase, readText(file), abort.signal));
      else throw Error("NetKit .nkr");
    } catch (e) {
      set(undefined);
      status((e as Error).message);
    } finally {
      controller.current = null;
      lock(false);
    }
  }
  async function save() {
    if (!valid || end < start || end > series.total) return;
    const abort = new AbortController();
    controller.current = abort;
    let file: FileSystemWritableFileStream | undefined;
    let temporary: FileSystemDirectoryHandle | undefined;
    const name = crypto.randomUUID() + ".csv";
    lock(true);
    try {
      const parts: string[] = [];
      if (picker)
        file = await (
          await picker.call(window, { suggestedName: "NetKit-range.csv" })
        ).createWritable();
      else if (
        navigator.storage?.getDirectory &&
        typeof FileSystemFileHandle !== "undefined" &&
        "createWritable" in FileSystemFileHandle.prototype
      ) {
        temporary = await navigator.storage.getDirectory();
        file = await (
          await temporary.getFileHandle(name, { create: true })
        ).createWritable();
      } else if (end - start >= 100000n)
        throw Error(
          t(
            "Für größere Dateien die NetKit-CLI oder einen Browser mit direktem Dateizugriff nutzen.",
            "For larger files use NetKit CLI or a browser supporting direct file writes.",
          ),
        );
      await writeRange(
        series,
        start,
        end,
        file ?? {
          async write(chunk) {
            parts.push(chunk);
          },
        },
        abort.signal,
        (n) => status(fmt(n) + " / " + fmt(end - start + 1n)),
      );
      if (file) await file.close();
      if (!file || temporary) {
        const dir = temporary;
        const blob = dir
          ? await (await dir.getFileHandle(name)).getFile()
          : new Blob(parts, { type: "text/csv" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "NetKit-range.csv";
        a.click();
        setTimeout(() => {
          URL.revokeObjectURL(a.href);
          void dir?.removeEntry(name).catch(() => {});
        }, 60000);
      }
      status(t("CSV erstellt", "CSV created"));
    } catch (e) {
      await file?.abort().catch(() => {});
      await temporary?.removeEntry(name).catch(() => {});
      status((e as Error).message);
    } finally {
      lock(false);
      controller.current = null;
    }
  }
  return (
    <details className="range-panel">
      <summary>
        {t(
          "Gesamtbereich · Direktzugriff und CSV",
          "Entire range · random access and CSV",
        )}
      </summary>
      <p>
        {t(
          "Die Liste enthält nur Nummer und CIDR, zuerst IPv4, dann IPv6. Sie belegt keine Netze im IPAM.",
          "The list contains only number and CIDR, IPv4 followed by IPv6. It reserves no IPAM networks.",
        )}
      </p>
      {!vlsmBase && (
        <button
          disabled={busy}
          onClick={() => {
            try {
              if (create) display(create());
            } catch (e) {
              set(undefined);
              status((e as Error).message);
            }
          }}
        >
          {t("Gesamtbereich anzeigen", "Show entire range")}
        </button>
      )}
      <div className="line">
        <label>
          {vlsmBase
            ? t(
                "Bedarfsdatei (.txt) oder Bereich (.nkr)",
                "Demand file (.txt) or range (.nkr)",
              )
            : t("Bereich öffnen (.nkr)", "Open range (.nkr)")}
          <input
            type="file"
            disabled={busy}
            accept={vlsmBase ? ".txt,.csv,.nkr" : ".nkr"}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void load(file);
            }}
          />
        </label>
        {series && (
          <button
            disabled={busy}
            onClick={() =>
              saveFile(
                new Blob([manifest(series)], { type: "application/json" }),
                "NetKit.nkr",
              )
            }
          >
            {t("Gesamtliste kompakt speichern", "Save compact list")}
          </button>
        )}
        {busy && !series && (
          <button onClick={() => controller.current?.abort()}>
            {t("Abbrechen", "Cancel")}
          </button>
        )}
      </div>
      {vlsmBase && (
        <p>
          {t(
            "Hostzahlen oder /Präfixe, getrennt durch Leerzeichen, Kommas oder Zeilenumbrüche. Basisnetz",
            "Host counts or /prefixes separated by spaces, commas or newlines. Parent",
          )}{" "}
          {vlsmBase}
        </p>
      )}
      {series && (
        <>
          <p>
            {t("Netze gesamt", "Total networks")} · {fmt(series.total)}
          </p>
          <div className="line">
            <label>
              {t("Ab Zeile", "Start row")}
              <input
                disabled={busy}
                maxLength={40}
                value={first}
                onChange={(e) => from(e.target.value)}
              />
            </label>
            <button
              disabled={busy || !valid || start === 1n}
              onClick={() => from(String(start > 25n ? start - 25n : 1n))}
            >
              −25
            </button>
            <button
              disabled={busy || !valid || start + 25n > series.total}
              onClick={() => from(String(start + 25n))}
            >
              +25
            </button>
            <button disabled={busy} onClick={() => from(String(series.total))}>
              {t("Letzte Zeile", "Last row")}
            </button>
          </div>
          {valid ? (
            <div className="range-list">
              {Array.from(
                {
                  length: Number(
                    series.total - start >= 24n
                      ? 25n
                      : series.total - start + 1n,
                  ),
                },
                (_, i) => {
                  const index = start + BigInt(i);
                  return (
                    <div key={i}>
                      <span>{String(index)}</span>
                      <code>{series.at(index - 1n)}</code>
                    </div>
                  );
                },
              )}
            </div>
          ) : (
            <p>{t("Start prüfen", "Check start")}</p>
          )}
          <div className="line">
            <label>
              {t("CSV bis Zeile", "CSV through row")}
              <input
                disabled={busy}
                maxLength={40}
                value={last}
                onChange={(e) => to(e.target.value)}
              />
            </label>
            <button
              disabled={busy || !valid || end < start || end > series.total}
              onClick={save}
            >
              {t("Bereich als CSV", "Range as CSV")}
            </button>
            {busy && (
              <button onClick={() => controller.current?.abort()}>
                {t("Abbrechen", "Cancel")}
              </button>
            )}
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
