import { networks, slices } from "../../network-lines";
import { useEffect, useRef, useState } from "react";
import { api } from "../../Team";
import { t, fmt } from "../../language";
import type { Segment } from "../../plan";
import { saveFile } from "../../report";

type Page = {
  revision: string;
  total: number;
  next: number | null;
  nets: Segment[];
};
type Query = { q: string; start: number; limit: number; revision?: string };
const first: Query = { q: "", start: 0, limit: 50 };

async function pageOf(query: Query, local?: Segment[]): Promise<Page> {
  const { q, start, limit, revision } = query;
  if (local) {
    const list = local.filter((n) =>
      [n.name, n.site, n.tenant, n.vrf, n.cidr, n.vlan]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
    );
    return {
      revision: "local",
      total: list.length,
      next: start + limit < list.length ? start + limit : null,
      nets: list.slice(start, start + limit),
    };
  }
  const params = new URLSearchParams({
    q,
    start: String(start),
    limit: String(limit),
  });
  if (revision) params.set("revision", revision);
  return api<Page>("networks?" + params);
}

type Picker = (options: {
  suggestedName: string;
}) => Promise<FileSystemFileHandle>;
export function Directory({ local }: { local?: Segment[] }) {
  const [query, request] = useState(first),
    [search, enter] = useState(""),
    [page, set] = useState<Page>(),
    [error, warn] = useState(""),
    [status, report] = useState(""),
    [busy, lock] = useState(false);
  const current = useRef<AbortController | null>(null);
  const picker = (window as Window & { showSaveFilePicker?: Picker })
    .showSaveFilePicker;
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    let active = true;
    pageOf(query, local)
      .then((data) => {
        if (active) set(data);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [query, local]);
  function load(q: Query) {
    set(undefined);
    warn("");
    report("");
    request(q);
  }
  useEffect(() => {
    function changed() {
      if (!busy) load({ ...query, start: 0, revision: undefined });
    }
    window.addEventListener("inventory-change", changed);
    return () => window.removeEventListener("inventory-change", changed);
  }, [query, busy]);
  async function stream(lines = false) {
    if (!page || !picker) return;
    lock(true);
    warn("");
    report("");
    const controller = new AbortController();
    current.current = controller;
    let file: FileSystemWritableFileStream | undefined;
    try {
      file = await (
        await picker.call(window, {
          suggestedName: lines
            ? "NetKit-inventory.ndjson"
            : "NetKit-inventory.json",
        })
      ).createWritable();
      const revision = page.revision;
      if (!lines) await file.write('{"version":1,"nets":[');
      let start: number | null = 0,
        count = 0;
      while (start !== null) {
        controller.signal.throwIfAborted();
        const batch: Page = await pageOf(
          { ...query, revision, start, limit: 500 },
          local,
        );
        if (batch.revision !== revision || batch.total !== page.total)
          throw Error(
            t(
              "Bestand geändert. Erneut exportieren.",
              "Inventory changed. Restart export.",
            ),
          );
        controller.signal.throwIfAborted();
        await file.write(
          lines
            ? batch.nets.map((n) => JSON.stringify(n) + "\n").join("")
            : (count ? "," : "") +
                batch.nets.map((n) => JSON.stringify(n)).join(","),
        );
        count += batch.nets.length;
        start = batch.next;
        report(fmt(count) + " / " + fmt(page.total));
      }
      if (count !== page.total) throw Error("Incomplete export");
      if (!lines) await file.write("]}");
      controller.signal.throwIfAborted();
      await file.close();
      report(t("Export abgeschlossen", "Export complete"));
    } catch (e) {
      await file?.abort().catch(() => {});
      warn((e as Error).message);
      report("");
    } finally {
      lock(false);
      current.current = null;
    }
  }
  return (
    <section className="suite net-directory">
      <h2>
        {t("Netzverzeichnis", "Network directory")}{" "}
        {page && " · " + fmt(page.total)}
      </h2>
      <p>
        {t(
          "Suche nach Netz, Name, Standort, Mandant, VRF oder VLAN. JSON-Dateien enthalten Geräte und Pools im Klartext.",
          "Search by prefix, name, site, tenant, VRF or VLAN. JSON includes devices and pools in plain text.",
        )}
      </p>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) load({ q: search.trim(), start: 0, limit: query.limit });
        }}
      >
        <label>
          {t("Netze durchsuchen", "Search networks")}
          <input
            type="search"
            maxLength={120}
            value={search}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        <button className="run" disabled={busy}>
          {t("Suchen", "Search")}
        </button>
        <label>
          {t("Netze pro Seite", "Networks per page")}
          <select
            disabled={busy}
            value={query.limit}
            onChange={(e) =>
              load({ q: query.q, start: 0, limit: Number(e.target.value) })
            }
          >
            {[25, 50, 100, 250, 500].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </form>
      {error && <p role="alert">{error}</p>}
      {!page && !error && (
        <p role="status">{t("Lade Netze …", "Loading networks …")}</p>
      )}
      {page && (
        <>
          <div className="net-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "CIDR",
                    t("Name", "Name"),
                    t("Standort", "Site"),
                    t("Mandant", "Tenant"),
                    "VRF",
                    "VLAN",
                    "Hosts",
                    "Pools",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.nets.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <code>{n.cidr}</code>
                    </td>
                    <td>{n.name}</td>
                    <td>{n.site}</td>
                    <td>{n.tenant}</td>
                    <td>{n.vrf}</td>
                    <td>{n.vlan}</td>
                    <td>{n.hosts.length}</td>
                    <td>{n.pools.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="line">
            <button
              disabled={busy || !query.start}
              onClick={() =>
                load({
                  ...query,
                  revision: page.revision,
                  start: Math.max(0, query.start - query.limit),
                })
              }
            >
              ← {t("Zurück", "Previous")}
            </button>
            <strong>
              {page.total ? query.start + 1 : 0}–
              {query.start + page.nets.length} / {fmt(page.total)}
            </strong>
            <button
              disabled={busy || page.next === null}
              onClick={() =>
                load({ ...query, revision: page.revision, start: page.next! })
              }
            >
              {t("Weiter", "Next")} →
            </button>
            <button
              disabled={busy || !page.nets.length}
              onClick={() =>
                saveFile(
                  new Blob([JSON.stringify({ version: 1, nets: page.nets })], {
                    type: "application/json",
                  }),
                  "NetKit-page.json",
                )
              }
            >
              {t("Seite als JSON", "Page as JSON")}
            </button>
            {picker && (
              <button disabled={busy || !page.total} onClick={() => stream()}>
                {t("Alle Treffer als JSON", "All matches as JSON")}
              </button>
            )}
            {picker && (
              <button
                disabled={busy || !page.total}
                onClick={() => stream(true)}
              >
                {t("Alle Treffer als NDJSON", "All matches as NDJSON")}
              </button>
            )}
            {busy && (
              <button onClick={() => current.current?.abort()}>
                {t("Abbrechen", "Cancel")}
              </button>
            )}
          </div>
          <span role="status">{status}</span>
        </>
      )}
      <FileSearch />
    </section>
  );
}

function FileSearch() {
  const [busy, lock] = useState(false),
    [message, report] = useState(""),
    [hits, show] = useState<string[]>([]);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  return (
    <details>
      <summary>
        {t("Große NDJSON-Datei durchsuchen", "Search a large NDJSON file")}
      </summary>
      <p>
        {t(
          "Lokal und schreibgeschützt. Jedes Netz wird einzeln geprüft. Die ersten 25 Treffer erscheinen hier. Konflikte zwischen Netzen prüft der Serverimport.",
          "Local, read-only scan. Checks individual records and displays the first 25 matches. Server import checks conflicts across records.",
        )}
      </p>
      <form
        className="line"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            file = data.get("file") as File;
          const query = String(data.get("query")).trim().toLowerCase();
          const controller = new AbortController();
          control.current = controller;
          lock(true);
          report("");
          show([]);
          let count = 0,
            total = 0;
          const results: string[] = [];
          try {
            for await (const n of networks(slices(file, controller.signal))) {
              count++;
              const row = [
                n.cidr,
                n.name,
                n.site,
                n.tenant,
                n.vrf,
                n.vlan,
              ].join(" ");
              if (row.toLowerCase().includes(query)) {
                if (total < 25) results.push(row);
                total++;
              }
              if (count % 1000 === 0) report(fmt(count));
            }
            controller.signal.throwIfAborted();
            show(results);
            report(
              t("Treffer", "Matches") + " · " + fmt(total) + " / " + fmt(count),
            );
          } catch (e) {
            report(
              controller.signal.aborted
                ? t("Abgebrochen", "Cancelled")
                : (e as Error).message,
            );
          } finally {
            lock(false);
          }
        }}
      >
        <label>
          NDJSON
          <input
            style={{ maxWidth: "100%", width: "15em" }}
            type="file"
            name="file"
            accept=".ndjson,.jsonl"
            required
            disabled={busy}
          />
        </label>
        <label>
          {t("Dateifilter", "File filter")}
          <input name="query" disabled={busy} />
        </label>
        <button disabled={busy}>{t("Datei prüfen", "Scan file")}</button>
        {busy && (
          <button type="button" onClick={() => control.current?.abort()}>
            {t("Abbrechen", "Cancel")}
          </button>
        )}
      </form>
      <p role="status">{message}</p>
      <ol style={{ overflowWrap: "anywhere" }}>
        {hits.map((row, i) => (
          <li key={i}>{row}</li>
        ))}
      </ol>
    </details>
  );
}
