import { useState } from "react";
import { GitFork, Merge, Download, Undo2 } from "lucide-react";
import { network, type Rows } from "../../net";
import { split } from "../../core/subnetting/calculation";
import { t, fmt } from "../../language";
import { download } from "../../report";
export function Tree({
  take,
  stage,
  initial,
}: {
  take: (cidr: string) => void;
  stage?: (base: string, blocks: Rows) => void;
  initial: string;
}) {
  const [base, setBase] = useState(initial),
    [root, start] = useState(base),
    [branches, set] = useState<string[]>([]),
    [error, warn] = useState("");
  const paths = new Set(branches);
  const leaves: Rows = [];
  function render(cidr: string, depth = 0): React.ReactNode {
    const a = network(cidr),
      children = split(cidr),
      open = paths.has(cidr);
    const canMerge = children.every((c) => !paths.has(c));
    if (!open)
      leaves.push([cidr, fmt(a.size) + " " + t("Adressen", "addresses")]);
    return (
      <div key={cidr}>
        <div
          className={"branch " + (open ? "parent" : "")}
          style={{ marginLeft: Math.min(depth, 5) * 14 }}
        >
          <code>{cidr}</code>
          <span>{fmt(a.size)} IPs</span>
          {!open && <button onClick={() => take(cidr)}>+ IPAM</button>}
          {children.length > 0 && (
            <button
              disabled={open && !canMerge}
              onClick={() =>
                set(
                  open
                    ? branches.filter((c) => c !== cidr)
                    : [...branches, cidr],
                )
              }
            >
              {open ? (
                <>
                  <Merge />
                  {t("Vereinen", "Merge")}
                </>
              ) : (
                <>
                  <GitFork />
                  {t("Teilen", "Split")}
                </>
              )}
            </button>
          )}
        </div>
        {open && children.map((c) => render(c, depth + 1))}
      </div>
    );
  }
  const view = render(root);
  return (
    <div className="tree-work">
      <section className="form">
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const n = network(base);
              start(n.cidr);
              set([]);
              warn("");
            } catch (e) {
              warn((e as Error).message);
            }
          }}
        >
          <label>
            {t("Ausgangsnetz", "Parent network")}
            <input value={base} onChange={(e) => setBase(e.target.value)} />
          </label>
          <button className="primary">
            {t("Baum erstellen", "Create tree")}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
      <section className="planner">
        <h2>
          <GitFork />
          {leaves.length}{" "}
          {leaves.length === 1
            ? t("Teilnetz", "Subnet")
            : t("Teilnetze", "Subnets")}
        </h2>
        <div className="actions">
          <button
            disabled={!branches.length}
            onClick={() => set(branches.slice(0, -1))}
          >
            <Undo2 />
            {t("Letzte Teilung entfernen", "Remove last split")}
          </button>
          {stage && (
            <button
              onClick={() =>
                stage(
                  root,
                  leaves.map(([cidr], i) => [
                    t("Teilnetz ", "Subnet ") + (i + 1),
                    cidr,
                  ]),
                )
              }
            >
              {t("In Planung übernehmen", "Send to planning")}
            </button>
          )}
          {["pdf", "csv", "json"].map((f) => (
            <button
              key={f}
              onClick={() =>
                download(leaves, t("Subnetzbaum", "Subnet tree"), f, [
                  [t("Ausgangsnetz", "Parent network"), root],
                ])
              }
            >
              <Download />
              {f.toUpperCase()}
            </button>
          ))}
        </div>
        {view}
      </section>
    </div>
  );
}
