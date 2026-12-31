import { useEffect, useState } from "react";
import { api, team } from "./Team";
import type { Plan } from "./plan";
import { t } from "./language";
type Entry = { seq: string; entry: NonNullable<Plan["changes"]>[number] };
export function Journal({ plan }: { plan: Plan }) {
  const [pages, set] = useState<string[]>([]),
    [list, show] = useState<Entry[]>([]),
    [error, warn] = useState("");
  const cursor = pages.at(-1);
  useEffect(() => {
    let live = true;
    if (team)
      api<Entry[]>("history" + (cursor ? "?before=" + cursor : ""))
        .then((rows) => {
          if (live) show(rows);
        })
        .catch((e) => {
          if (live) warn(e.message);
        });
    return () => {
      live = false;
    };
  }, [cursor]);
  const changes = plan.changes ?? [],
    end = cursor ? Number(cursor) - 1 : changes.length;
  const rows = team
    ? list
    : changes
        .slice(Math.max(0, end - 100), end)
        .reverse()
        .map((entry, i) => ({ entry, seq: String(end - i) }));
  return (
    <section>
      <h2>
        {t("Netzänderungen", "Prefix history")} · {pages.length + 1}
      </h2>
      {error && <p role="alert">{error}</p>}
      <div className="line">
        <button
          disabled={!pages.length}
          onClick={() => set(pages.slice(0, -1))}
        >
          {t("Neuere", "Newer")}
        </button>
        <button
          disabled={rows.length < 100 || (!team && end <= 100)}
          onClick={() => set([...pages, rows.at(-1)!.seq])}
        >
          {t("Ältere", "Older")}
        </button>
      </div>
      {rows.map(({ seq, entry: h }) => (
        <details key={seq}>
          <summary>
            #{seq} · {new Date(h.at).toLocaleString()} · {h.by} ·{" "}
            {(h.to || h.from).split(" · ")[0]}
          </summary>
          <p>
            {h.from || "–"} → {h.to || "–"}
          </p>
        </details>
      ))}
    </section>
  );
}
