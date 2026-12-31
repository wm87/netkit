import { useState } from "react";
import { network } from "./net";
import { t, fmt } from "./language";
import { type Segment } from "./plan";
import {
  inventory,
  gaps,
  stats,
  overlaps,
  compact,
  blocks,
  type Net,
  type Config,
} from "./subnets";
export function Space({
  base,
  c,
  nets,
  draft,
  move,
  apply,
}: {
  base: string;
  c: Config;
  nets: Segment[];
  draft: Segment[];
  move: (id: string, cidr: string) => void;
  apply?: (moves: ReturnType<typeof compact>["moves"]) => void;
}) {
  const [zoom, focus] = useState(base),
    [id, choose] = useState(""),
    [resize, setSize] = useState("");
  const root = network(zoom),
    drafts = new Set(draft),
    stored = inventory(nets, c, root),
    planned = inventory(draft, c, root),
    items = [...stored, ...planned].sort((a, b) =>
      Number(a.a.start - b.a.start),
    );
  const free = gaps(
      root,
      items.map((i) => i.a),
    ),
    before = stats(
      gaps(
        root,
        stored.map((i) => i.a),
      ),
    ),
    after = stats(free),
    selected = planned.find((i) => i.s.id === id) ?? planned[0],
    entry = selected ?? stored[0];
  const ranges = blocks(free, root);
  const percent = (n: bigint) => Number((n * 10000n) / root.size) / 100;
  function drill(cidr: string) {
    focus(cidr);
    setSize("");
    choose("");
  }
  function assign(source: string, target: Net) {
    const item = planned.find((i) => i.s.id === source);
    if (item && target.p <= item.a.p)
      move(source, target.show(target.start) + "/" + item.a.p);
  }
  function simulation(a: Net) {
    const p = resize === "" ? a.p : Number(resize),
      b = network(a.show(a.start) + "/" + p);
    const ok =
      b.start >= root.start &&
      b.end <= root.end &&
      !items.some((i) => i !== entry && overlaps(i.a, b));
    return (
      <div className="sim">
        <label>
          {t("Größe simulieren", "Simulate size")} /{p}
          <input
            type="range"
            min={root.p}
            max={a.bits}
            value={p}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
        <strong>{b.cidr}</strong> · {fmt(a.usable)} → {fmt(b.usable)} ·{" "}
        {ok ? "OK" : t("Konflikt", "Conflict")}
        <div className="bits">
          <b>{b.binary.slice(0, p)}</b>
          {b.binary.slice(p)}
        </div>
      </div>
    );
  }
  function optimize() {
    try {
      const result = compact(root, stored),
        next = stats(result.free);
      return result.moves.length && next.largest > before.largest ? (
        <>
          {t("Größte Lücke", "Largest gap")} {fmt(before.largest)} →{" "}
          {fmt(next.largest)}
          {result.moves.map((m) => (
            <p key={m.s.id}>
              {m.s.name} · {m.s.cidr} → {m.cidr}
            </p>
          ))}
          {apply && (
            <button className="run" onClick={() => apply(result.moves)}>
              {t("Verschiebungen übernehmen", "Apply relocations")}
            </button>
          )}
        </>
      ) : (
        t(
          "Keine Verbesserung durch kompaktes Packen.",
          "No improvement from compaction.",
        )
      );
    } catch {
      return t(
        "Kein passender Block zum Verschieben.",
        "No suitable space to relocate.",
      );
    }
  }
  const children =
    root.p < root.bits
      ? [root.start, root.start + root.size / 2n].map((n) =>
          network(root.show(n) + "/" + (root.p + 1)),
        )
      : [];
  return (
    <section>
      <div className="line">
        <h2>{root.cidr}</h2>
        <button
          disabled={base === zoom}
          onClick={() =>
            drill(network(root.show(root.start) + "/" + (root.p - 1)).cidr)
          }
        >
          − Zoom
        </button>
        <button onClick={() => drill(base)}>Reset</button>
      </div>
      <div className="line">
        {children.map((a) => (
          <button key={a.cidr} onClick={() => drill(a.cidr)}>
            + {a.cidr} · {items.filter((i) => overlaps(a, i.a)).length}
          </button>
        ))}
      </div>
      <div className="bar" aria-label={t("Adressraum", "Address space")}>
        {items.map(({ s, a }) => (
          <button
            title={s.name + " · " + s.cidr}
            aria-label={s.cidr}
            key={s.id}
            className={drafts.has(s) ? "new" : "used"}
            style={{
              left: percent(a.start - root.start) + "%",
              width:
                Math.max((Number(a.size) / Number(root.size)) * 100, 0.2) + "%",
            }}
            onClick={() => {
              if (a.p > root.p) drill(a.cidr);
            }}
          />
        ))}
      </div>
      <div className="line">
        <strong>
          {t("Bestand", "Inventory")} {fmt(root.size - before.total)}
        </strong>
        <b>
          {t("Entwurf", "Draft")} {fmt(before.total - after.total)}
        </b>
        <em>
          {t("Frei", "Free")} {fmt(after.total)} · {percent(after.total)}%
        </em>
      </div>
      <p>
        {free.length} {t("Lücken", "gaps")} · {t("Größte Lücke", "Largest gap")}{" "}
        {fmt(after.largest)} · {t("Fragmentierung", "Fragmentation")}{" "}
        {before.fragmentation}% → {after.fragmentation}%
      </p>
      {entry && simulation(entry.a)}
      {planned.length > 0 && (
        <>
          <p>
            {t(
              "Entwurf wählen oder auf einen passenden freien Block ziehen.",
              "Choose a draft or drag it to a fitting free block.",
            )}
          </p>
          <div className="chips">
            {planned.map(({ s }) => (
              <button
                draggable
                key={s.id}
                aria-pressed={s === selected.s}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)}
                onClick={() => {
                  choose(s.id);
                  setSize("");
                }}
              >
                {s.name} · {s.cidr}
              </button>
            ))}
          </div>
        </>
      )}
      <details open={!!selected}>
        <summary>
          {t("Freie CIDR-Blöcke", "Free CIDR blocks")} · {ranges.length}
        </summary>
        <div className="chips">
          {ranges.map((x) => {
            const target = network(x);
            return (
              <button
                key={x}
                className="gap"
                disabled={!selected}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  assign(e.dataTransfer.getData("text/plain"), target);
                }}
                onClick={() => assign(selected.s.id, target)}
              >
                {selected && target.p <= selected.a.p ? "↳ " : ""}
                {x}
              </button>
            );
          })}
        </div>
      </details>
      <details>
        <summary>{t("Bestand defragmentieren", "Compact inventory")}</summary>
        {optimize()}
      </details>
    </section>
  );
}
