import { useState, useImperativeHandle, type RefObject } from "react";
import { GitFork, Merge, Download, Undo2 } from "lucide-react";
import { network, type Rows } from "../../net";
import { split, treeLayout } from "../../core/subnetting/calculation";
import { t, fmt } from "../../language";
import { download } from "../../report";
export type TreeHandle = { open: (base: string, blocks: string[]) => boolean };
type Layout = ReturnType<typeof treeLayout>;
export function Tree({
  take,
  stage,
  controller,
}: {
  take: (cidr: string) => void;
  stage?: (base: string, blocks: Rows) => void;
  controller: RefObject<TreeHandle | null>;
}) {
  const [base, setBase] = useState("192.168.1.0/24");
  const [layout, display] = useState<Layout>({
    root: base,
    branches: [],
    free: [],
  });
  const [past, back] = useState<Layout[]>([]),
    [future, forward] = useState<Layout[]>([]);
  const [error, warn] = useState("");
  const { root, branches, free } = layout;
  const paths = new Set(branches),
    unused = new Set(free);
  const leaves: Rows = [];
  function apply(next: Layout) {
    back([...past.slice(-49), layout]);
    forward([]);
    display(next);
    warn("");
  }
  function openTree(parent: string, blocks: string[]) {
    const next = treeLayout(parent, blocks);
    if (
      (branches.length || free.length) &&
      !confirm(t("Aktuellen Baum ersetzen?", "Replace current tree?"))
    )
      return false;
    apply(next);
    setBase(next.root);
    return true;
  }
  useImperativeHandle(controller, () => ({ open: openTree }));
  function render(cidr: string, depth = 0): React.ReactNode {
    const a = network(cidr),
      children = split(cidr),
      open = paths.has(cidr);
    const available = unused.has(cidr);
    const canMerge = children.every((c) => !paths.has(c) && !unused.has(c));
    if (!open && !available)
      leaves.push([cidr, fmt(a.size) + " " + t("Adressen", "addresses")]);
    return (
      <div key={cidr}>
        <div
          className={"branch " + (open ? "parent" : "")}
          style={{ marginLeft: Math.min(depth, 5) * 14 }}
        >
          <code>{cidr}</code>
          <span>{fmt(a.size)} IPs</span>
          {available && (
            <button
              onClick={() =>
                apply({ ...layout, free: free.filter((c) => c !== cidr) })
              }
            >
              {t("Frei · aufnehmen", "Free · include")}
            </button>
          )}
          {!open && !available && (
            <button onClick={() => take(cidr)}>+ IPAM</button>
          )}
          {!available && children.length > 0 && (
            <button
              disabled={open && !canMerge}
              onClick={() =>
                apply({
                  ...layout,
                  branches: open
                    ? branches.filter((c) => c !== cidr)
                    : [...branches, cidr],
                })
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
              openTree(n.cidr, [n.cidr]);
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
            disabled={!past.length}
            onClick={() => {
              const next = past.at(-1)!;
              back(past.slice(0, -1));
              forward([...future, layout]);
              display(next);
              setBase(next.root);
              warn("");
            }}
          >
            <Undo2 />
            {t("Rückgängig", "Undo")}
          </button>
          <button
            disabled={!future.length}
            onClick={() => {
              const next = future.at(-1)!;
              forward(future.slice(0, -1));
              back([...past, layout]);
              display(next);
              setBase(next.root);
              warn("");
            }}
          >
            {t("Wiederholen", "Redo")}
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
