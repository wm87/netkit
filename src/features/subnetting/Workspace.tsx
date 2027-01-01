import { Calculator, Layers, GitFork, Database, Files } from "lucide-react";
import { t } from "../../language";
import type { RefObject } from "react";
import type { Rows } from "../../net";
import "./workspace.css";

export type View =
  | "flsm"
  | "vlsm"
  | "plan"
  | "tree"
  | "space"
  | "directory"
  | "inventory"
  | "approvals"
  | "changes"
  | "connectors"
  | "docs";
import type { Config, design } from "../../subnets";
export type Continuation = {
  base: string;
  prefix: number;
  next: bigint;
  total: bigint;
};
export type DraftCache = {
  original?: Config;
  config: Config;
  preview?: ReturnType<typeof design>;
  transferred: boolean;
  dirty: boolean;
  continuation?: Continuation;
};
export type Handoff = {
  stage: (base: string, blocks: Rows, more?: Continuation) => void;
};
export type Navigation = {
  view: View;
  go: (v: View) => void;
  cache: RefObject<DraftCache | null>;
  handoff: RefObject<Handoff | null>;
  inventory: () => void;
};
export function suiteView(hash: string): View | undefined {
  const name = hash.toLowerCase().replace(/^#(suite\/)?/, "");
  return new Map<string, View>([
    ["suite", "plan"],
    ["plan", "plan"],
    ["flsm", "flsm"],
    ["subnetzplaner", "flsm"],
    ["planner", "flsm"],
    ["vlsm", "vlsm"],
    ["vlsm-rechner", "vlsm"],
    ["tree", "tree"],
    ["subnetzbaum", "tree"],
    ["space", "space"],
    ["docs", "docs"],
    ["directory", "directory"],
    ["inventory", "inventory"],
    ["approvals", "approvals"],
    ["changes", "changes"],
    ["connectors", "connectors"],
  ]).get(name);
}
export function Workspace({ view, go }: Pick<Navigation, "view" | "go">) {
  const groups: [string, typeof Calculator, [View, string][]][] = [
    [
      t("Berechnung", "Calculation"),
      Calculator,
      [
        ["flsm", t("Schnellberechnung · FLSM", "Quick calculation · FLSM")],
        ["vlsm", "VLSM"],
      ],
    ],
    [t("Planung", "Planning"), Layers, [["plan", "Dual Stack"]]],
    [
      t("Visualisierung", "Visualization"),
      GitFork,
      [
        ["tree", t("Subnetzbaum", "Subnet tree")],
        ["space", t("Adressraum & Simulation", "Address space & simulation")],
      ],
    ],
    [
      "IPAM",
      Database,
      [
        ["inventory", t("Bestand", "Inventory")],
        ["directory", t("Netzverzeichnis", "Network directory")],
        ["approvals", t("Freigaben", "Approvals")],
        ["changes", t("Änderungen", "Changes")],
        ["connectors", t("Schnittstellen", "Connectors")],
      ],
    ],
    [
      t("Dokumentation", "Documentation"),
      Files,
      [["docs", t("Tabelle & Export", "Table & export")]],
    ],
  ];
  const active = groups.find(([, , options]) =>
    options.some(([v]) => v === view),
  )!;
  return (
    <div className="workbar" role="group" aria-label="Subnetting Suite">
      <div>
        {groups.map(([label, Icon, options]) => (
          <button
            type="button"
            key={label}
            aria-pressed={options === active[2]}
            onClick={() => go(options[0][0])}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {active[2].length > 1 && (
        <div>
          {active[2].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={view === key}
              onClick={() => go(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
