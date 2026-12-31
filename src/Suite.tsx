import type { Navigation } from "./features/subnetting/Workspace";
import { useState, useImperativeHandle } from "react";
import {
  initial,
  design,
  stats,
  gaps,
  inventory,
  type Config,
} from "./subnets";
import { validate, type Plan, type Segment, expired } from "./plan";
import { network } from "./net";
import { t, fmt } from "./language";
import { readExchange } from "./exchange";
import { Space } from "./Space";
import { Documents } from "./Documents";
import "./suite.css";
import { useAccount, team } from "./Team";
import { Journal } from "./Journal";
import { Provision } from "./ProvisionPanel";

export function Suite({
  navigation,
  revision,
  plan,
  writable,
  manage,
  commit,
}: {
  navigation: Navigation;
  revision: string;
  plan: Plan;
  writable: boolean;
  manage: boolean;
  commit: (p: Plan) => Promise<void>;
}) {
  const user = useAccount(),
    defaults = manage
      ? initial
      : { ...initial, tenant: user?.tenant ?? "", vrf: user?.vrf ?? "" };
  const [startNumber, setStartNumber] = useState("1");
  const [c, set] = useState(defaults),
    [transferred, setTransferred] = useState(false),
    [preview, show] = useState<ReturnType<typeof design>>(),
    [message, warn] = useState(""),
    [comparison, compare] = useState<string[]>([]),
    [source, select] = useState<"draft" | "stored">("draft");
  const { go, view } = navigation;
  const stored = plan.nets,
    ids = new Set(stored.map((s) => s.id)),
    draft = preview?.result.filter((s) => !ids.has(s.id)) ?? [],
    all = [...stored, ...draft];
  useImperativeHandle(navigation.handoff, () => ({
    stage(base, blocks) {
      if (
        draft.length &&
        !confirm(t("Aktuellen Entwurf ersetzen?", "Replace current draft?"))
      )
        return;
      const a = network(base);
      const result: Segment[] = blocks.map(([name, cidr]) => ({
        id: crypto.randomUUID(),
        site: c.site.trim() || defaults.site,
        name,
        cidr,
        tenant: c.tenant,
        vrf: c.vrf,
        building: c.building,
        floor: c.floor,
        vlan: "",
        gateway: "",
        dns: "",
        delegate: "",
        hosts: [],
        pools: [],
        state: "pending",
      }));
      setStartNumber("1");
      set({
        ...c,
        mode: "mixed",
        nibble: false,
        growth: "0",
        delegate: "",
        until: "",
        offset: "0",
        family: a.v6 ? "IPv6" : "IPv4",
        [a.v6 ? "v6" : "v4"]: a.cidr,
        lines: result
          .map((n) =>
            [
              n.name,
              a.v6 ? "" : "/" + network(n.cidr).p,
              a.v6 ? "/" + network(n.cidr).p : "",
            ].join(";"),
          )
          .join("\n"),
      });
      setTransferred(true);
      show({ result, hierarchy: [], sizes: new Map(), total: 0n });
      select("draft");
      warn("");
      compare([]);
      go("plan");
    },
  }));
  const modes = {
    hosts: t("Hosts IPv4 · Präfix IPv6", "IPv4 hosts · IPv6 prefix"),
    addresses: t("Hosts für beide IP-Versionen", "Hosts for both IP families"),
    count: t("Anzahl Netze", "Subnet count"),
    prefix: t("Präfixlänge", "Prefix length"),
    net: t("Netzwerkbits", "Network bits"),
    bits: t("Hostbits", "Host bits"),
    lan: t("Hosts IPv4 · /64-Netze", "IPv4 hosts · /64 networks"),
    mixed: t("Hierarchie & VLSM", "Hierarchy & VLSM"),
  };
  const four = c.family !== "IPv6",
    six = c.family !== "IPv4",
    mixed = c.mode === "mixed";
  function update(p: Partial<Config>) {
    if (p.offset !== undefined)
      setStartNumber(p.offset === "" ? "" : String(BigInt(p.offset) + 1n));
    set({ ...c, ...p });
    setTransferred(false);
    show(undefined);
    warn("");
    compare([]);
  }
  function input(k: keyof Config, label: string, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          disabled={team && !manage && (k === "tenant" || k === "vrf")}
          value={String(c[k])}
          maxLength={120}
          onChange={(e) => update({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function options(
    k: "mode" | "family" | "fit",
    label: string,
    values: Record<string, string>,
  ) {
    return (
      <label>
        {label}
        <select
          value={c[k]}
          onChange={(e) => {
            const value = e.target.value;
            if (k !== "mode") return update({ [k]: value });
            const [four, six] = {
              addresses: ["120", "1000"],
              count: ["4", "4"],
              net: ["24", "64"],
              bits: ["8", "64"],
              prefix: ["24", "64"],
              lan: ["120", "16"],
            }[value] ?? ["120", "64"];
            update({ mode: value, four, six, growth: "0", offset: "0" });
          }}
        >
          {Object.entries(values).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const roots = [...(four ? [c.v4] : []), ...(six ? [c.v6] : [])].filter(
    (x) => {
      try {
        return network(x).start === network(x).n;
      } catch {
        return false;
      }
    },
  );
  function calculate() {
    warn("");
    setTransferred(false);
    show(undefined);
    compare([]);
    try {
      const value = design(c, stored);
      show(value);
      select("draft");
      compare(
        (["First Fit", "Best Fit"] as const).map((fit) => {
          try {
            const list =
              fit === c.fit
                ? value.result
                : design({ ...c, fit }, stored).result;
            return (
              fit +
              " · " +
              roots
                .map((x) => {
                  const a = network(x),
                    items = inventory([...stored, ...list], c, a),
                    free = gaps(
                      a,
                      items.map((i) => i.a),
                    );
                  return (
                    (a.v6 ? "IPv6" : "IPv4") +
                    " " +
                    (list.find((s) => s.cidr.includes(":") === a.v6)?.cidr ??
                      "–") +
                    " · " +
                    free.length +
                    " " +
                    t("Lücken", "gaps") +
                    " · " +
                    stats(free).fragmentation +
                    "%"
                  );
                })
                .join(" | ")
            );
          } catch (e) {
            return fit + " · " + (e as Error).message;
          }
        }),
      );
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function move(id: string, cidr: string) {
    if (!preview) return;
    const result = draft.map((s) => (s.id === id ? { ...s, cidr } : s));
    try {
      validate({ version: 1, nets: [...stored, ...result] });
      show({ ...preview, result, hierarchy: [] });
      compare([]);
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function load(file: File) {
    try {
      if (file.size > 128 * 1024 * 1024) throw Error("128 MiB");
      const data = readExchange(JSON.parse(await file.text()), c.site);
      select("draft");
      show({
        result: data.nets.map((s) => ({
          ...s,
          id: crypto.randomUUID(),
          state: "pending",
        })),
        sizes: new Map(),
        total: 0n,
        hierarchy: [],
      });
      warn("");
      compare([]);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function save(nets: Segment[]) {
    try {
      const next = validate({ ...plan, nets });
      warn("");
      void commit(next);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  const pending = stored.filter((s) => s.state === "pending" && !expired(s));
  function review(ids: string[], approve: boolean) {
    if (
      !approve &&
      !confirm(
        t("Antrag ablehnen und entfernen?", "Reject and remove request?"),
      )
    )
      return;
    save(
      stored.flatMap((s) =>
        !ids.includes(s.id)
          ? [s]
          : approve
            ? [{ ...s, state: "approved" as const }]
            : [],
      ),
    );
  }
  let conflict = "";
  if (draft.length)
    try {
      validate({ version: 1, nets: all });
    } catch (e) {
      conflict = (e as Error).message;
    }
  return (
    <div className="suite">
      {view === "plan" && (
        <div className="line summary-line">
          <button onClick={() => go("inventory")}>
            {t("Bestand", "Inventory")} · {stored.length}
          </button>
          <button onClick={() => go("approvals")}>
            {t("Freigaben", "Approvals")} · {pending.length}
          </button>
          <button onClick={() => go("space")}>
            {t("Adressraum & Simulation", "Address space & simulation")}
          </button>
          <button onClick={() => go("docs")}>
            {t("Tabelle & Export", "Table & export")}
          </button>
        </div>
      )}
      {message && <p role="alert">{message}</p>}
      {view === "plan" && (
        <>
          <section>
            {transferred && draft.length > 0 && (
              <p role="status">
                {t(
                  "Die Vorschau enthält die übernommenen Netze. Unter Dokumentation kannst du sie direkt exportieren. Eine neue Berechnung vergibt die Adressen neu.",
                  "The preview contains the transferred networks. Export them directly under Documentation. Recalculating reallocates the addresses.",
                )}
              </p>
            )}
            <h2>{t("Adressbedarf", "Address demand")}</h2>
            <div className="inputs">
              {options("family", t("IP-Version", "IP family"), {
                "Dual Stack": "Dual Stack",
                IPv4: "IPv4",
                IPv6: "IPv6",
              })}
              {four && input("v4", t("IPv4-Basisnetz", "IPv4 parent"))}
              {six && input("v6", t("IPv6-Basisnetz", "IPv6 parent"))}
              {options("fit", t("Vergabe", "Allocation"), {
                "First Fit": "First Fit",
                "Best Fit": "Best Fit",
              })}
              {options("mode", t("Berechnen nach", "Calculate by"), modes)}
              {!mixed &&
                four &&
                input(
                  "four",
                  c.mode === "hosts" || c.mode === "lan"
                    ? "IPv4 Hosts"
                    : "IPv4",
                )}
              {!mixed &&
                six &&
                input(
                  "six",
                  c.mode === "hosts"
                    ? t("IPv6-Präfix", "IPv6 prefix")
                    : c.mode === "lan"
                      ? "IPv6 × /64"
                      : "IPv6",
                )}
              {!mixed &&
                c.mode !== "count" &&
                input("repeat", t("Wiederholungen", "Repeat"))}
              {["hosts", "addresses", "count", "lan", "mixed"].includes(
                c.mode,
              ) && input("growth", t("Wachstum (%)", "Growth (%)"))}
              {!mixed && (
                <label>
                  {t("Startnummer ab 1", "Start number from 1")}
                  <input
                    value={startNumber}
                    inputMode="numeric"
                    maxLength={39}
                    onChange={(e) => {
                      const x = e.target.value;
                      update({
                        offset:
                          /^\d+$/.test(x) && BigInt(x) > 0n
                            ? String(BigInt(x) - 1n)
                            : "",
                      });
                      setStartNumber(x);
                    }}
                  />
                </label>
              )}
            </div>
            {!mixed && (
              <p>
                {t(
                  "Je Durchlauf bis zu 4.096 Blöcke pro Familie ab Startnummer. Für große Bereiche die erste VLAN-ID leeren.",
                  "Up to 4,096 blocks per family from the start number. Clear the first VLAN ID for large ranges.",
                )}
              </p>
            )}
            {mixed && (
              <label>
                {t(
                  "Name; IPv4-Hosts oder /Präfix; IPv6; Standort; Gebäude; Etage; VLAN; Delegation",
                  "Name; IPv4 hosts or /prefix; IPv6; site; building; floor; VLAN; delegation",
                )}
                <textarea
                  value={c.lines}
                  onChange={(e) => update({ lines: e.target.value })}
                />
              </label>
            )}
            {six && (
              <label className="tick">
                <input
                  type="checkbox"
                  checked={c.nibble}
                  onChange={(e) => update({ nibble: e.target.checked })}
                />
                {t(
                  "IPv6 auf volle Hex-Ziffern erweitern (außer /127 und /128)",
                  "Round IPv6 to nibble boundaries (except /127 and /128)",
                )}
              </label>
            )}
            <div className="inputs">
              {input("site", t("Standort", "Site"))}
              {!mixed && input("name", t("Netzname", "Name"))}
              {!mixed && input("vlan", t("Erste VLAN-ID", "First VLAN ID"))}
              {input(
                "until",
                t("Reserviert bis (UTC)", "Reserved until (UTC)"),
                "date",
              )}
            </div>
            <details>
              <summary>
                {t(
                  "Mandant, VRF, Gebäude und Delegation",
                  "Tenant, VRF, building and delegation",
                )}
              </summary>
              <div className="inputs">
                {input("tenant", t("Mandant", "Tenant"))}
                {input("vrf", "VRF")}
                {input("building", t("Gebäude", "Building"))}
                {input("floor", t("Etage", "Floor"))}
                {six &&
                  input(
                    "delegate",
                    t("IPv6 delegieren an", "Delegate IPv6 to"),
                  )}
              </div>
            </details>
            <div className="line">
              <button className="run" onClick={calculate}>
                {t("Plan berechnen", "Calculate plan")}
              </button>
              <button onClick={() => update(defaults)}>
                {t("Beispiel laden", "Load example")}
              </button>
              <label className="import">
                JSON · NetKit / NetBox / phpIPAM
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void load(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </section>
          {draft.length > 0 && (
            <>
              <section>
                <h2>
                  {t("Vorschau", "Preview")} · {draft.length}
                </h2>
                {preview?.hierarchy.length ? (
                  <details open>
                    <summary>
                      {t(
                        "IPv6-Planung nach Standort, Gebäude und Etage",
                        "IPv6 allocation by site, building and floor",
                      )}
                    </summary>
                    {preview.hierarchy.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </details>
                ) : null}
                {preview && preview.total > 4096n && (
                  <p>
                    {t(
                      "Gesamtbedarf je größter Familie",
                      "Largest family count",
                    )}{" "}
                    · {fmt(preview.total)} ·{" "}
                    {BigInt(c.offset) > 0n && (
                      <button
                        onClick={() =>
                          update({
                            offset: String(
                              BigInt(c.offset) > 4096n
                                ? BigInt(c.offset) - 4096n
                                : 0n,
                            ),
                          })
                        }
                      >
                        {t("Vorheriger Bereich", "Previous range")}
                      </button>
                    )}
                    {BigInt(c.offset) + 4096n < preview.total && (
                      <button
                        onClick={() =>
                          update({ offset: String(BigInt(c.offset) + 4096n) })
                        }
                      >
                        {t("Nächste Startnummer", "Next number")}{" "}
                        {String(BigInt(c.offset) + 4097n)}
                      </button>
                    )}
                  </p>
                )}
                {comparison.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p>
                  {t(
                    "Bedarf inkl. Reserve / Kapazität · bei festen Präfixen nur Kapazität",
                    "Demand including growth / capacity · fixed prefixes show capacity only",
                  )}
                </p>
                <div className="chips">
                  {draft.map((s) => {
                    const d = preview?.sizes.get(s.id);
                    return (
                      <div className="need" key={s.id}>
                        <strong>
                          {[s.site, s.building, s.floor, s.name, s.vlan]
                            .filter(Boolean)
                            .join(" / ")}
                        </strong>{" "}
                        · {s.cidr}{" "}
                        {d && (
                          <>
                            · {d.need > 0n ? fmt(d.need) + " / " : ""}
                            {fmt(d.capacity)} {d.unit}
                            <progress
                              value={
                                d.need ? Number(d.need) / Number(d.capacity) : 1
                              }
                              max={1}
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                {conflict && <p role="alert">{conflict}</p>}
                <div className="line">
                  <button
                    className="run"
                    disabled={!writable || !!conflict}
                    onClick={() => save(all)}
                  >
                    {t("Freigabe beantragen", "Request approval")}
                  </button>
                  {manage && (
                    <button
                      disabled={!writable || !!conflict}
                      onClick={() =>
                        save([
                          ...stored,
                          ...draft.map((s) => ({
                            ...s,
                            state: "approved" as const,
                          })),
                        ])
                      }
                    >
                      {t("Direkt freigeben", "Approve now")}
                    </button>
                  )}
                </div>
              </section>
              <div className="line">
                <button
                  onClick={() => {
                    select("draft");
                    go("docs");
                  }}
                >
                  {t("Entwurf exportieren", "Export draft")}
                </button>
                <button onClick={() => go("space")}>
                  {t("Im Adressraum anzeigen", "View address space")}
                </button>
              </div>
            </>
          )}
          {preview && !draft.length && (
            <p role="status">
              {t("Plan im IPAM gespeichert.", "Plan saved to IPAM.")}
            </p>
          )}
        </>
      )}
      {view === "space" && (
        <>
          <div className="line">
            <button onClick={() => go("plan")}>
              {t("Zur Planung", "Back to planning")}
            </button>
            <button onClick={() => go("docs")}>
              {t("Tabelle & Export", "Table & export")}
            </button>
          </div>
          {!roots.length && (
            <p role="alert">
              {t(
                "Basisnetz in der Planung prüfen.",
                "Check planning parent network.",
              )}
            </p>
          )}
          {roots.map((x) => (
            <Space
              key={x}
              base={x}
              c={c}
              nets={stored}
              draft={draft}
              move={move}
              apply={
                manage && writable && !draft.length
                  ? (moves) => {
                      if (
                        !confirm(
                          t(
                            "Diese Änderungen im IPAM verbindlich speichern?",
                            "Commit these changes to IPAM?",
                          ),
                        )
                      )
                        return;
                      const byId = new Map(moves.map((m) => [m.s.id, m.cidr]));
                      save(
                        stored.map((s) => ({
                          ...s,
                          cidr: byId.get(s.id) ?? s.cidr,
                        })),
                      );
                    }
                  : undefined
              }
            />
          ))}
        </>
      )}
      {view === "inventory" && (
        <section>
          <h2>
            {t("Bestand", "Inventory")} · {stored.length}
          </h2>
          <p>
            {t(
              "Netze, Hosts und Pools im gemeinsamen IPAM verwalten oder die Subnetztabelle öffnen.",
              "Manage networks, hosts and pools in IPAM or open the subnet table.",
            )}
          </p>
          <div className="line">
            <button className="run" onClick={navigation.inventory}>
              {t("IPAM öffnen", "Open IPAM")}
            </button>
            <button
              onClick={() => {
                select("stored");
                go("docs");
              }}
            >
              {t("Bestand exportieren", "Export inventory")}
            </button>
            <button onClick={() => go("approvals")}>
              {t("Offene Anträge", "Pending requests")} · {pending.length}
            </button>
          </div>
        </section>
      )}
      {view === "docs" && (
        <>
          <div className="line">
            <button
              disabled={!draft.length}
              aria-pressed={source === "draft" && !!draft.length}
              onClick={() => select("draft")}
            >
              {t("Entwurf", "Draft")} · {draft.length}
            </button>
            <button
              aria-pressed={source === "stored" || !draft.length}
              onClick={() => select("stored")}
            >
              {t("Bestand", "Inventory")} · {stored.length}
            </button>
          </div>
          {source === "draft" && draft.length ? (
            <Documents
              key="draft"
              nets={draft}
              all={all}
              plan={{ version: 1, nets: draft }}
            />
          ) : (
            <Documents key="stored" nets={stored} all={stored} plan={plan} />
          )}
        </>
      )}
      {view === "approvals" && (
        <section>
          <h2>
            {t("Offene Anträge", "Pending requests")} · {pending.length}
          </h2>
          {manage && pending.length > 1 && (
            <button
              disabled={!writable}
              onClick={() =>
                review(
                  pending.map((n) => n.id),
                  true,
                )
              }
            >
              {t("Alle freigeben", "Approve all")}
            </button>
          )}
          {pending.map((s) => (
            <div className="line" key={s.id}>
              <strong>{s.cidr}</strong>
              {[s.name, s.site, s.tenant, s.vrf, s.vlan, s.until, s.delegate]
                .filter(Boolean)
                .join(" · ")}
              {manage && (
                <>
                  <button
                    disabled={!writable}
                    onClick={() => review([s.id], true)}
                  >
                    {t("Freigeben", "Approve")}
                  </button>
                  <button
                    disabled={!writable}
                    onClick={() => review([s.id], false)}
                  >
                    {t("Ablehnen", "Reject")}
                  </button>
                </>
              )}
            </div>
          ))}
        </section>
      )}
      {view === "changes" && <Journal key={revision} plan={plan} />}
      {view === "connectors" && <Provision nets={stored} />}
    </div>
  );
}
