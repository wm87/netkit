import { Directory } from "./features/subnetting/Directory";
import { RangeView } from "./features/subnetting/RangeView";
import { equalRange } from "./core/subnetting/ranges";
import { useRef, memo, useState, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Network,
  Layers,
  Boxes,
  Merge,
  ArrowLeftRight,
  GitCompareArrows,
  Binary,
  Cpu,
  Gauge,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Download,
  Moon,
  Sun,
  RotateCcw,
  ArrowRight,
  ChartPie,
  List,
  ShieldCheck,
  PanelLeft,
  History,
  Trash2,
  Globe,
  Menu,
  X,
  BookOpen,
} from "lucide-react";
import { network, calculate, fmt, type Rows } from "./net";
import "./style.css";
import "./planner.css";
import {
  GitFork,
  Database,
  Waypoints,
  Router,
  ArrowRightLeft,
  Ruler,
  Cable,
} from "lucide-react";
import { language, english, t } from "./language";
import { Tree, type TreeHandle } from "./features/subnetting/SubnetTree";
import {
  Workspace,
  suiteView,
  type Handoff,
  type DraftCache,
  type Navigation,
  type View,
} from "./features/subnetting/Workspace";
import { flsm, pageSize } from "./core/subnetting/calculation";
import { useAccount } from "./Team";
import { Inventory } from "./Inventory";
import { Pwa } from "./Pwa";
import { Account, demo, team, TeamGate, sandbox, Reset } from "./Team";
import "./team.css";
import { download } from "./report";
import { transition, mtu, tunnels, fiber } from "./engineering";
if (english) language(true);
function compute(id: number, values: string[]) {
  if (id === 13) return transition(values[0], values[1]);
  if (id === 14) return mtu(values);
  if (id === 15) return fiber(values);
  return calculate(id, values);
}

function catalogue() {
  return [
    [
      t("IP-Rechner", "IP calculator"),
      Network,
      t(
        "Berechne Netzwerkadressen, Subnetzmasken und Hostbereiche.",
        "Calculate network addresses, subnet masks and host ranges.",
      ),
      [t("IP-Adresse", "IP address")],
      ["192.168.1.42/24"],
    ],
    [
      t("Schnellberechnung · FLSM", "Quick calculation · FLSM"),
      Layers,
      t(
        "Teile ein Netz in gleich große Teilnetze auf. Angezeigt werden bis zu 256 ab der Startnummer.",
        "Divide a network into equal subnets. Shows up to 256 from the start index.",
      ),
      [
        t("Ausgangsnetz", "Parent network"),
        t("Zielpräfix", "Target prefix"),
        t("Startnummer ab 1", "Start number from 1"),
      ],
      ["10.0.0.0/16", "24", "1"],
    ],
    [
      t("VLSM-Rechner", "VLSM calculator"),
      Boxes,
      t(
        "IPv4 oder IPv6 nach Hostbedarf und festen Präfixen aufteilen, z. B. 100, 2, /28 oder /64, /80, 2.",
        "Split IPv4 or IPv6 by host counts and prefixes, e.g. 100, 2, /28 or /64, /80, 2.",
      ),
      [
        t("IPv4-/IPv6-Netz", "IPv4/IPv6 network"),
        t(
          "Hosts je Netz oder /Präfix, durch Komma getrennt",
          "Hosts per subnet or /prefix, comma-separated",
        ),
      ],
      ["192.168.0.0/24", "100, 50, 20, 10"],
    ],
    [
      t("CIDR-Aggregation", "CIDR aggregation"),
      Merge,
      t(
        "Fasse Adressen und Netze derselben IP-Version lückenlos zusammen.",
        "Combine addresses and networks of one IP family without adding gaps.",
      ),
      [
        t(
          "Adressen oder CIDR-Netze, eines pro Zeile",
          "Addresses or CIDR networks, one per line",
        ),
      ],
      ["10.0.0.0/24\n10.0.1.0/24\n10.0.4.0/23"],
    ],
    [
      t("Bereich zu CIDR", "Range to CIDR"),
      ArrowLeftRight,
      t(
        "Zerlege einen inklusiven IP-Bereich in die kleinstmögliche Anzahl von CIDR-Blöcken.",
        "Convert an inclusive IP range into the smallest set of CIDR blocks.",
      ),
      [t("Startadresse", "First address"), t("Endadresse", "Last address")],
      ["192.168.1.10", "192.168.1.100"],
    ],
    [
      t("Netzvergleich", "Compare networks"),
      GitCompareArrows,
      t(
        "Prüfe, ob sich zwei Netze überschneiden oder eine Adresse in einem Netz liegt.",
        "Check overlap or membership of an address within a network.",
      ),
      [
        t("Netz A", "Network A"),
        t("Netz oder Adresse B", "Network or address B"),
      ],
      ["10.0.0.0/8", "10.1.0.0/16"],
    ],
    [
      t("IP-Konverter", "IP converter"),
      Binary,
      t(
        "Wandle IP-Adressen in Binär-, Dezimal-, Hex- und Reverse-DNS-Notation um.",
        "Convert IP addresses to binary, decimal, hexadecimal and reverse DNS.",
      ),
      [t("IP-Adresse", "IP address")],
      ["2001:db8::1"],
    ],
    [
      t("MAC & EUI-64", "MAC & EUI-64"),
      Cpu,
      t(
        "Analysiere eine MAC-Adresse und leite eine IPv6-Link-Local-Adresse für Unicast ab.",
        "Analyse a MAC address and derive an IPv6 link-local address for unicast.",
      ),
      [t("MAC-Adresse", "MAC address")],
      ["00:1A:2B:3C:4D:5E"],
    ],
    [
      t("Bandbreite", "Bandwidth"),
      Gauge,
      t(
        "Schätze die Übertragungszeit bei konstanter Datenrate mit dezimalen Einheiten.",
        "Estimate transfer time at a constant rate using decimal units.",
      ),
      [
        t("Datenmenge (GB)", "Data size (GB)"),
        t("Datenrate (Mbit/s)", "Data rate (Mbit/s)"),
        t("Overhead (%)", "Overhead (%)"),
      ],
      ["10", "100", "5"],
    ],

    [
      t("Subnetzbaum", "Subnet tree"),
      GitFork,
      t(
        "Teile IPv4- und IPv6-Netze. Vereine benachbarte Geschwisternetze oder übernimm ein Teilnetz ins IPAM.",
        "Split IPv4 and IPv6 networks. Merge sibling networks or send a subnet to IPAM.",
      ),
      [],
      [""],
    ],
    [
      "IPAM",
      Database,
      t(
        "Verwalte Standorte, Netze, Geräte und Reservierungen.",
        "Manage sites, networks, devices and reservations.",
      ),
      [],
      [""],
    ],
    [
      t("VLAN-Planer", "VLAN planner"),
      Waypoints,
      t(
        "Vergib VLAN-IDs von 1 bis 4094 pro Standort. Pro VLAN ist ein Netz je IP-Version möglich.",
        "Assign VLAN IDs from 1 to 4094 per site. Each VLAN supports one network per IP family.",
      ),
      [],
      [""],
    ],
    [
      t("DHCP-Planer", "DHCP planner"),
      Router,
      t(
        "Plane DHCPv4-Pools. Gateway, Vergaben, Reservierungen und Ausschlüsse werden automatisch abgezogen.",
        "Plan DHCPv4 pools. Gateway, assignments, reservations and exclusions are deducted automatically.",
      ),
      [],
      [""],
    ],
    [
      t("IPv6-Übergänge", "IPv6 transition"),
      ArrowRightLeft,
      t(
        "IPv4 einbetten oder IPv6 dekodieren. NAT64 nach RFC 6052, IPv4-Mapped und historisches 6to4.",
        "Embed IPv4 or decode IPv6. RFC 6052 NAT64, IPv4-mapped and legacy 6to4.",
      ),
      ["IPv4 / IPv6", t("NAT64-Präfix", "NAT64 prefix")],
      ["192.0.2.33", "64:ff9b::/96"],
    ],
    [
      "MTU & MSS",
      Ruler,
      t(
        "Die äußere IP-MTU enthält bereits den Abzug für Ethernet. Tunnelwerte verwenden Basisheader ohne variable Optionen.",
        "Outer IP MTU already accounts for Ethernet. Tunnel sizes use base headers without variable options.",
      ),
      [
        t("Ausgangs-MTU (B)", "Base MTU (B)"),
        t("Innere IP-Version", "Inner IP family"),
        t("Kapselung", "Encapsulation"),
        t("Zusätzlicher Overhead (B)", "Extra overhead (B)"),
        t("TCP-Optionen (B)", "TCP options (B)"),
      ],
      ["1500", "IPv4", "IP", "0", "0"],
    ],
    [
      t("Glasfaser", "Fiber optics"),
      Cable,
      t(
        "Berechne die Dämpfung einer Richtung. Die maximale Länge berücksichtigt nur das Leistungsbudget, keine Dispersion oder Modulgrenzen.",
        "Calculate loss in one direction. Distance is power-limited and excludes dispersion and module limits.",
      ),
      [
        t("Min. Sendeleistung (dBm)", "Minimum TX (dBm)"),
        t("Empfindlichkeit (dBm)", "Sensitivity (dBm)"),
        t("Strecke (km)", "Distance (km)"),
        t("Faserdämpfung (dB/km)", "Fiber loss (dB/km)"),
        t("Steckverbindungen", "Connector pairs"),
        t("Je Verbindung (dB)", "Per pair (dB)"),
        t("Spleiße", "Splices"),
        t("Je Spleiß (dB)", "Per splice (dB)"),
        t("Sonstige Verluste (dB)", "Other losses (dB)"),
        t("Reserve (dB)", "Margin (dB)"),
      ],
      ["-3", "-24", "20", "0.35", "2", "0.5", "4", "0.1", "0", "3"],
    ],
    [
      "Subnetting Suite",
      Network,
      t(
        "IPv4 und IPv6 gemeinsam planen, vergleichen und ins IPAM übernehmen.",
        "Plan and compare IPv4 and IPv6 networks and save them in IPAM.",
      ),
      [],
      [],
    ],
  ] satisfies [string, typeof Network, string, string[], string[]][];
}
const examples = ["192.168.1.42/24", "2001:db8:abcd:12::1/64"];
function Btn({
  label,
  children,
  run,
}: {
  label: string;
  children: ReactNode;
  run: () => void;
}) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      onClick={run}
    >
      {children}
    </button>
  );
}
const Table = memo(function Table({ rows }: { rows: Rows }) {
  const [status, set] = useState(-1);
  async function copy(value: string, i: number) {
    try {
      await navigator.clipboard.writeText(value);
      set(i);
    } catch {
      window.prompt(t("Wert kopieren", "Copy value"), value);
    }
    setTimeout(() => set(-1), 1500);
  }
  return (
    <div className="table">
      {rows.map(([k, v], i) => (
        <div className="row" key={i}>
          <span>{k}</span>
          <code>{v}</code>
          <Btn label={k + t(" kopieren", " copy")} run={() => copy(v, i)}>
            {i === status ? <Check color="teal" /> : <Copy />}
          </Btn>
        </div>
      ))}
    </div>
  );
});
function Heading({ children }: { children: ReactNode }) {
  return <h2>{children}</h2>;
}
function Results({ a }: { a: ReturnType<typeof network> }) {
  const host = a.bits - a.p;
  return (
    <>
      <div className="results">
        <section>
          <Heading>
            <List />
            {t("Netzwerkdetails", "Network details")}{" "}
            <small
              title={t(
                "Typ der eingegebenen Adresse",
                "Type of entered address",
              )}
            >
              {a.kind}
            </small>
          </Heading>
          <Table rows={a.rows} />
        </section>
        <section className="space">
          <Heading>
            <ChartPie />
            {t("Adressraum", "Address space")}
          </Heading>
          <div
            className="ring"
            style={{
              background:
                "conic-gradient(var(--brand) " +
                (100 * a.p) / a.bits +
                "%,var(--mint) 0)",
            }}
          >
            <div>
              <strong>{a.bits}</strong>Bit
            </div>
          </div>
          <div className="legend">
            <span>
              {t("Netzanteil", "Network")} <b>{a.p} Bit</b>
            </span>
            <span>
              {t("Hostanteil", "Host")} <b>{host} Bit</b>
            </span>
          </div>
          <div className={a.v6 ? "stats ipv6" : "stats"}>
            <div>
              {t("Adressen gesamt", "Total addresses")}
              <strong>{fmt(a.size)}</strong>
            </div>
            <div>
              {a.v6
                ? t("Präfixlänge", "Prefix length")
                : t("Nutzbare Hosts", "Usable hosts")}
              <strong>{a.v6 ? "/" + a.p : fmt(a.usable)}</strong>
            </div>
          </div>
          {!a.v6 && a.p >= 31 && (
            <p>
              {a.p === 31
                ? t(
                    "Punkt-zu-Punkt gemäß RFC 3021",
                    "Point-to-point per RFC 3021",
                  )
                : t("Einzeladresse", "Single address")}
            </p>
          )}
        </section>
      </div>
      <section>
        <Heading>
          <Binary />
          {t("Binärdarstellung", "Binary representation")}
        </Heading>
        <div className="binary">
          {a.binary.match(/.{8}/g)!.map((chunk, i) => (
            <div key={i}>
              {[...chunk].map((bit, j) => (
                <code key={j} className={i * 8 + j < a.p ? "net" : "host"}>
                  {bit}
                </code>
              ))}
            </div>
          ))}
        </div>
      </section>
      <section>
        <Heading>
          <Globe />
          {t("Weitere Adressdaten", "More address details")}
        </Heading>
        <Table rows={a.extra} />
      </section>
    </>
  );
}
type Entry = { id: number; values: string[] };
function App() {
  const [lang, change] = useState(english);
  const tools = catalogue();
  const custom = (entryId: number) =>
    entryId === 16 || (entryId >= 9 && entryId <= 12);
  const tree = useRef<TreeHandle | null>(null);
  const cache = useRef<DraftCache | null>(null);
  useEffect(() => {
    if (team || demo) return;
    const protect = (event: BeforeUnloadEvent) => {
      if (cache.current?.preview?.result.length) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, []);
  const handoff = useRef<Handoff | null>(null);
  const account = useAccount();
  const canPlan = !team || !!account?.rights.includes("read");
  const [quick, keep] = useState<Record<number, string[]>>({});
  function destination(view: View): Entry {
    const id =
      view === "flsm" ? 1 : view === "vlsm" ? 2 : view === "tree" ? 9 : 16;
    return { id, values: id === 16 ? [view] : (quick[id] ?? tools[id][4]) };
  }
  const [entry, save] = useState<Entry>(() => {
    const route = suiteView(location.hash);
    return route ? destination(route) : { id: 0, values: [examples[0]] };
  });
  const { id, values } = entry;
  const isQuick = id === 1 || id === 2,
    inSuite = isQuick || id === 9 || id === 16;
  const view: View =
    id === 1
      ? "flsm"
      : id === 2
        ? "vlsm"
        : id === 9
          ? "tree"
          : (values[0] as View) || "plan";
  function go(view: View) {
    load(destination(view));
  }
  const navigation: Navigation = {
    view,
    go,
    handoff,
    cache,
    inventory: () => load({ id: 10, values: [""] }),
  };
  const [draft, edit] = useState(values);
  const [inlinePrefix, setInlinePrefix] = useState(false);
  const [dark, toggle] = useState(false),
    [menu, open] = useState(false),
    [modal, show] = useState("");
  const [history, remember] = useState<Entry[]>([]),
    [error, warn] = useState("");
  const [title, , desc, labels, defaults] = tools[id];
  const a = network(id === 0 ? values[0] : examples[0]);
  const counts: Rows = [
    [t("Adressen gesamt", "Total addresses"), String(a.size)],
    ...(a.v6
      ? []
      : [
          [t("Nutzbare Hosts", "Usable hosts"), String(a.usable)] as [
            string,
            string,
          ],
        ]),
  ];
  const page = id === 1 ? flsm(network(values[0]), values[1], values[2]) : null;
  const toolRows =
    page?.rows ?? (id && !custom(id) ? compute(id, values) : null);
  const rows = toolRows ?? [...a.rows, ...counts, ...a.extra];
  function load(e: Entry) {
    save(e);
    edit(e.values);
    if (e.id === 1 || e.id === 2) keep((old) => ({ ...old, [e.id]: e.values }));
    setInlinePrefix(false);
    warn("");
    show("");
    open(false);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const hash = inSuite ? (view === "plan" ? "#suite" : "#suite/" + view) : "";
    if (inSuite || suiteView(location.hash))
      window.history.replaceState(
        null,
        "",
        location.pathname + location.search + hash,
      );
  }, [inSuite, view]);
  useEffect(() => {
    function followLink() {
      const route = suiteView(location.hash);
      if (route) go(route);
      else if (demo && location.hash === "#team") location.reload();
      else if (!location.hash) load({ id: 0, values: [examples[0]] });
    }
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  });
  function submit(input = draft, record = true) {
    try {
      const result = id
        ? input
        : [
            (() => {
              const n = network(input[0], input[0].includes(":") ? 64 : 24);
              return n.show(n.n) + "/" + n.p;
            })(),
          ];
      if (id) compute(id, result);
      const e = { id, values: result };
      save(e);
      if (isQuick) keep((old) => ({ ...old, [id]: result }));
      edit(result);
      setInlinePrefix(false);
      warn("");
      if (record) {
        remember((h) =>
          [
            e,
            ...h.filter((r) => JSON.stringify(r) !== JSON.stringify(e)),
          ].slice(0, 30),
        );
        show("done");
      }
    } catch (e) {
      warn((e as Error).message);
    }
  }
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show("");
        open(false);
      }
    }
    window.addEventListener("keydown", close);
    const timer =
      modal === "done" ? setTimeout(() => show(""), 1600) : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", close);
    };
  }, [modal]);
  const modalTitle = t(
    modal,
    modal === "Verlauf"
      ? "History"
      : modal === "Exportieren"
        ? "Export"
        : "Help",
  );
  const [raw, pre] = (draft[0] ?? "").split("/");
  const v6 = raw.includes(":"),
    max = v6 ? 128 : 32;
  const p =
    pre !== undefined && /^\d+$/.test(pre) && +pre <= max ? +pre : v6 ? 64 : 24;
  function shift(value: string) {
    const next = [raw + "/" + value];
    edit(next);
    submit(next, false);
  }
  return (
    <div className={"app " + (dark ? "dark " : "") + (menu ? "menu" : "")}>
      {menu && (
        <button
          className="shade"
          aria-label={t("Menü schließen", "Close menu")}
          onClick={() => open(false)}
        />
      )}
      <aside>
        <div className="logo">
          <Layers />
          NetKit
          <Btn
            label={t("Menü schließen", "Close menu")}
            run={() => open(false)}
          >
            <X />
          </Btn>
        </div>
        <nav>
          {[0, 16, 3, 4, 5, 10, 11, 12, 6, 7, 8, 13, 14, 15].map((i) => {
            const [name, Icon] = tools[i];
            return (
              <div key={name}>
                {[0, 3, 10, 6, 8].includes(i) && (
                  <h3>
                    {i === 0
                      ? t("Netzwerkrechner", "Network calculators")
                      : i === 3
                        ? t("CIDR & Bereiche", "CIDR & ranges")
                        : i === 6
                          ? t("Konverter", "Converters")
                          : i === 10
                            ? t("Adressverwaltung", "Address management")
                            : t("Netzwerktechnik", "Network engineering")}
                  </h3>
                )}
                <button
                  aria-current={i === (inSuite ? 16 : id) ? "page" : undefined}
                  onClick={() =>
                    i === 16 ? go("plan") : load({ id: i, values: tools[i][4] })
                  }
                >
                  <Icon />
                  {name}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="bottom">
          {team ? <Account /> : <Pwa />}
          <button onClick={() => show("Verlauf")}>
            <History />
            {t("Verlauf", "History")}
          </button>
          <button onClick={() => show("Hilfe")}>
            <BookOpen />
            {t("Hilfe & Hinweise", "Help")}
          </button>
        </div>
      </aside>
      <div className="body">
        <header>
          <Btn
            label={t("Navigation umschalten", "Toggle navigation")}
            run={() => open(!menu)}
          >
            <PanelLeft className="desktop" />
            <Menu className="mobile" />
          </Btn>
          <i />
          <span>{t("Werkzeuge", "Tools")}</span>
          <ChevronRight />
          {inSuite ? "Subnetting Suite" : title}
          {sandbox && <Reset />}
          <div className="local">
            <ShieldCheck />
            {demo
              ? "Live-Demo"
              : team
                ? "NetKit Team"
                : t("Lokal berechnet", "Calculated locally")}
          </div>
          <i />
          <button
            className="lang"
            aria-label={t("Sprache wechseln", "Change language")}
            onClick={() => {
              language(!lang);
              change(!lang);
              warn("");
            }}
          >
            {lang ? "DE" : "EN"}
          </button>
          <Btn
            label={t("Farbschema wechseln", "Toggle theme")}
            run={() => toggle(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </Btn>
        </header>
        <main>
          <div className="title">
            <div>
              <h1>{inSuite ? "Subnetting Suite" : title}</h1>
              <p>
                {id === 16 && view !== "plan"
                  ? t(
                      "Netzplanung, Bestand und Dokumentation im selben Arbeitsbereich.",
                      "Network plans, inventory and documentation in one workspace.",
                    )
                  : desc}
              </p>
            </div>
            {!custom(id) && (
              <button
                aria-label={t("Exportieren", "Export")}
                className="secondary"
                onClick={() => show("Exportieren")}
              >
                <Download />
                {t("Exportieren", "Export")}
                <ChevronDown />
              </button>
            )}
          </div>
          {inSuite && <Workspace view={view} go={go} />}
          <div hidden={id !== 9}>
            <Tree
              controller={tree}
              take={(cidr) => load({ id: 10, values: [cidr] })}
              stage={
                canPlan
                  ? (base, blocks) => handoff.current?.stage(base, blocks)
                  : undefined
              }
            />
          </div>
          {inSuite && (
            <div hidden={id !== 16}>
              {team && view === "directory" ? (
                canPlan ? (
                  <Directory />
                ) : (
                  <p>{t("Kein Leserecht.", "Read permission required.")}</p>
                )
              ) : (
                <Inventory id={16} seed="" navigation={navigation} />
              )}
            </div>
          )}
          {id === 9 || id === 16 ? null : custom(id) ? (
            <Inventory key={id + "-" + values[0]} id={id} seed={values[0]} />
          ) : (
            <>
              <section className="form">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <div className="toolbar">
                    {id === 0 ? (
                      <div className="tabs">
                        {examples.map((v, i) => (
                          <button
                            type="button"
                            key={v}
                            aria-pressed={v6 === !!i}
                            onClick={() => load({ id, values: [v] })}
                          >
                            {i ? "IPv6" : "IPv4"}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <b>{t("Eingabe", "Input")}</b>
                    )}
                    <button
                      type="button"
                      className="reset"
                      onClick={() =>
                        load({ id, values: id ? defaults : [examples[+v6]] })
                      }
                    >
                      <RotateCcw />
                      {t("Zurücksetzen", "Reset")}
                    </button>
                  </div>
                  <div className={id >= 14 ? "fields engineering" : "fields"}>
                    {id === 0 ? (
                      <>
                        <label>
                          {t("IP-Adresse", "IP address")}
                          <input
                            spellCheck={false}
                            value={inlinePrefix ? draft[0] : raw}
                            onChange={(e) => {
                              const v = e.target.value.trim();
                              setInlinePrefix(v.includes("/"));
                              edit([
                                v.includes("/")
                                  ? v
                                  : v +
                                    "/" +
                                    (v.includes(":") === v6
                                      ? p
                                      : v.includes(":")
                                        ? 64
                                        : 24),
                              ]);
                            }}
                          />
                        </label>
                        <label className="prefix">
                          {t("Präfix (CIDR)", "Prefix (CIDR)")}
                          <select
                            value={p}
                            onChange={(e) => shift(e.target.value)}
                          >
                            {Array.from({ length: max + 1 }, (_, i) => (
                              <option key={i} value={i}>
                                /{i}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    ) : (
                      labels.map((l, i) => {
                        const props = {
                          value: draft[i],
                          onChange: (
                            e: React.ChangeEvent<
                              HTMLInputElement | HTMLTextAreaElement
                            >,
                          ) =>
                            edit(
                              draft.map((v, j) =>
                                j === i ? e.target.value : v,
                              ),
                            ),
                        };
                        return (
                          <label key={l}>
                            {l}
                            {id === 14 && (i === 1 || i === 2) ? (
                              <select
                                value={draft[i]}
                                onChange={(e) =>
                                  edit(
                                    draft.map((v, j) =>
                                      i === j ? e.target.value : v,
                                    ),
                                  )
                                }
                              >
                                {(i === 1
                                  ? ["IPv4", "IPv6"]
                                  : Object.keys(tunnels)
                                ).map((x) => (
                                  <option key={x}>{x}</option>
                                ))}
                              </select>
                            ) : id === 3 ? (
                              <textarea rows={5} {...props} />
                            ) : (
                              <input {...props} />
                            )}
                          </label>
                        );
                      })
                    )}
                    <button className="primary">
                      {t("Berechnen", "Calculate")}
                      <ArrowRight />
                    </button>
                  </div>
                  {id === 0 && (
                    <div className="slider">
                      <input
                        aria-label={t(
                          t("Präfixlänge", "Prefix length"),
                          "Prefix length",
                        )}
                        type="range"
                        min={0}
                        max={max}
                        value={p}
                        style={{
                          background:
                            "linear-gradient(to right,var(--brand) " +
                            (100 * p) / max +
                            "%,var(--track) 0)",
                        }}
                        onChange={(e) => shift(e.target.value)}
                      />
                      <div>
                        {Array.from({ length: 9 }, (_, i) => (i * max) / 8).map(
                          (i) => (
                            <button
                              type="button"
                              key={i}
                              className={p === i ? "chosen" : ""}
                              onClick={() => shift(String(i))}
                            >
                              /{i}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}
                  {error && <p role="alert">{error}</p>}
                </form>
              </section>
              {error || draft.some((v, i) => v !== values[i]) ? (
                <p className="notice">
                  {t(
                    "Die Ergebnisse zeigen die letzte gültige Berechnung.",
                    "Results show the last valid calculation.",
                  )}
                </p>
              ) : null}
              {id ? (
                <section>
                  <Heading>
                    <List />
                    {t("Ergebnis", "Results")}
                  </Heading>
                  {isQuick && (
                    <div className="transfer">
                      {page && (
                        <>
                          <button
                            disabled={page.start === 1n}
                            onClick={() =>
                              submit([
                                values[0],
                                values[1],
                                String(
                                  page.start > pageSize
                                    ? page.start - pageSize
                                    : 1n,
                                ),
                              ])
                            }
                          >
                            ← {t("Zurück", "Previous")}
                          </button>
                          <button
                            disabled={page.start + pageSize > page.total}
                            onClick={() =>
                              submit([
                                values[0],
                                values[1],
                                String(page.start + pageSize),
                              ])
                            }
                          >
                            {t("Weiter", "Next")} →
                          </button>
                        </>
                      )}
                      {canPlan && (
                        <button
                          disabled={
                            !!error || draft.some((v, i) => v !== values[i])
                          }
                          onClick={() =>
                            handoff.current?.stage(
                              values[0],
                              rows.slice(id === 1 ? 2 : 0),
                              page && page.start + pageSize <= page.total
                                ? {
                                    base: values[0],
                                    prefix: page.p,
                                    next: page.start + pageSize,
                                    total: page.total,
                                  }
                                : undefined,
                            )
                          }
                        >
                          {t("In Planung übernehmen", "Send to planning")}
                        </button>
                      )}
                      <button
                        disabled={
                          !!error || draft.some((v, i) => v !== values[i])
                        }
                        onClick={() => {
                          if (
                            tree.current?.open(
                              values[0],
                              rows.slice(page ? 2 : 0).map((r) => r[1]),
                            )
                          )
                            go("tree");
                        }}
                      >
                        {t("Subnetzbaum öffnen", "Open subnet tree")}
                      </button>
                    </div>
                  )}
                  {page && !error && !draft.some((v, i) => v !== values[i]) && (
                    <RangeView
                      key={values.join("|")}
                      create={() => equalRange(values[0], page.p)}
                    />
                  )}
                  {id === 2 &&
                    !error &&
                    !draft.some((v, i) => v !== values[i]) && (
                      <RangeView key={values[0]} vlsmBase={values[0]} />
                    )}
                  <Table rows={rows} />
                </section>
              ) : (
                <Results a={a} />
              )}
            </>
          )}
          <footer className="license">
            <a
              href={import.meta.env.BASE_URL + "license.txt"}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t(
                "Nur für private Tests · Keine kommerzielle Nutzung",
                "Private testing only · No commercial use",
              )}
            </a>
            {import.meta.env.PROD && (
              <>
                <a
                  href={import.meta.env.BASE_URL + "third-party-licenses.txt"}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Drittlizenzen", "Third-party licenses")}
                </a>
                <a
                  href={import.meta.env.BASE_URL + "font-licenses.txt"}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Schriften", "Fonts")}
                </a>
              </>
            )}
          </footer>
        </main>
      </div>
      {modal === "done" ? (
        <div className="toast" role="status">
          <Check />
          {t(
            "Berechnet und im Verlauf gespeichert",
            "Calculated and added to history",
          )}
        </div>
      ) : (
        modal && (
          <div className="overlay" onClick={() => show("")}>
            <section
              role="dialog"
              aria-modal="true"
              aria-label={modalTitle}
              onClick={(e) => e.stopPropagation()}
            >
              <Heading>
                {modalTitle}
                <Btn label={t("Schließen", "Close")} run={() => show("")}>
                  <X />
                </Btn>
              </Heading>
              {modal === "Exportieren" ? (
                ["pdf", "csv", "json"].map((f) => (
                  <button
                    key={f}
                    onClick={() => {
                      void download(
                        rows,
                        title,
                        f,
                        labels.map((l, i) => [l, values[i]]),
                      ).catch(() =>
                        warn(t("Export fehlgeschlagen", "Export failed")),
                      );
                      show("");
                    }}
                  >
                    <Download />
                    {t("Ergebnis als", "Export as")} {f.toUpperCase()}
                  </button>
                ))
              ) : modal === "Verlauf" ? (
                <>
                  {!history.length ? (
                    <p>
                      {t(
                        "Noch keine gespeicherten Berechnungen.",
                        "No saved calculations yet.",
                      )}
                    </p>
                  ) : (
                    <button onClick={() => remember([])}>
                      <Trash2 />
                      {t("Verlauf leeren", "Clear history")}
                    </button>
                  )}
                  {history.map((e, i) => (
                    <button key={i} onClick={() => load(e)}>
                      {tools[e.id][0]} · {e.values.join(" · ")}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {lang ? (
                    <>
                      <p>
                        Enter an address, optionally with a prefix, e.g.
                        10.1.2.3/16 or 2001:db8::1/64. IPv4 accepts
                        /255.255.0.0. Moving the slider recalculates
                        immediately.
                      </p>
                      <p>
                        Calculate saves up to 30 entries until reload. Exports
                        use the last valid results.{" "}
                        {team
                          ? "The team inventory is stored in PostgreSQL."
                          : "IPAM, VLAN and DHCP share a persistent local inventory. Back it up before clearing browser data."}
                      </p>
                      <p>
                        Host counts are theoretical. Special address ranges and
                        reservations may restrict actual use. IPv6 has no
                        broadcast.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        {team
                          ? "IPAM, VLAN und DHCP nutzen den gemeinsamen PostgreSQL-Bestand."
                          : "IPAM, VLAN und DHCP teilen einen dauerhaften lokalen Bestand. Vor dem Löschen von Browserdaten sichern."}
                      </p>
                      <p>
                        Füge eine Adresse mit optionalem Präfix ein, etwa
                        10.1.2.3/16 oder 2001:db8::1/64. IPv4 akzeptiert auch
                        /255.255.0.0. Der Regler berechnet sofort.
                      </p>
                      <p>
                        „Berechnen“ speichert bis zu 30 Eingaben im aktuellen
                        Tab. Beim Neuladen wird der Verlauf gelöscht. Der Export
                        enthält die zuletzt berechneten Ergebnisse.
                      </p>
                      <p>
                        Hostzahlen sind rechnerische Kapazitäten. Sonderbereiche
                        und lokale Reservierungen können die tatsächliche
                        Nutzung einschränken. IPv6 kennt keinen Broadcast.
                      </p>
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        )
      )}
    </div>
  );
}
const primary = "https://wm87-netkit-team.hostless.app",
  secondary = "https://wm87-netkit-team.onrender.com";
function DemoEntry() {
  const [unavailable, show] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function ready(url: string) {
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(url === primary ? 8000 : 35000),
      ]);
      const response = await fetch(url + "/health", {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal,
      });
      if (!response.ok) throw Error("Unavailable");
      const data = await response.json();
      if (data.ready !== true || !(data.sandbox?.resetAt > Date.now() + 10000))
        throw Error("Reset");
      return url;
    }
    let attempt = 0,
      waiting = false,
      timer: number | undefined;
    function connect() {
      if (controller.signal.aborted || waiting) return;
      window.clearTimeout(timer);
      waiting = true;
      void Promise.any([ready(primary), ready(secondary)])
        .then((url) => {
          if (!controller.signal.aborted) {
            controller.abort();
            location.replace(url + "/#suite");
          }
        })
        .catch(() => {
          waiting = false;
          if (controller.signal.aborted) return;
          show(true);
          if (attempt < 2) {
            const delay = attempt++ === 0 ? 5000 : 15000;
            timer = window.setTimeout(() => {
              if (document.visibilityState === "visible") connect();
            }, delay);
          }
        });
    }
    function online() {
      if (document.visibilityState === "visible") connect();
    }
    window.addEventListener("online", online);
    connect();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, []);
  return (
    <div className="app">
      <main className="suite">
        <section>
          <h2>NetKit · Team-Demo</h2>
          <p role="status">
            {unavailable
              ? t(
                  "Beide Server sind momentan nicht erreichbar.",
                  "Both servers are currently unavailable.",
                )
              : t("Verfügbarkeit wird geprüft …", "Checking availability …")}
          </p>
          <p>
            {t(
              "Beide Demos haben unabhängige Testdaten. Nur fiktive Daten verwenden.",
              "Each demo has independent test data. Use fictional data only.",
            )}
          </p>
          {unavailable && (
            <div className="line">
              <button onClick={() => location.reload()}>
                {t("Erneut prüfen", "Retry")}
              </button>
              <a
                href="./#suite"
                onClick={(e) => {
                  e.preventDefault();
                  location.hash = "#suite";
                  location.reload();
                }}
              >
                {t("Lokal weiterplanen", "Continue locally")}
              </a>
            </div>
          )}
          <div className="line">
            <a href={primary + "/#suite"}>Hostless</a>
            <a href={secondary + "/#suite"}>Render</a>
            <a
              href="./"
              onClick={(e) => {
                e.preventDefault();
                location.replace(location.pathname);
                location.reload();
              }}
            >
              {t("Einzelplatz-Demo", "Single-user demo")}
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  demo && location.hash === "#team" ? (
    <DemoEntry />
  ) : (
    <TeamGate>
      <App />
    </TeamGate>
  ),
);
