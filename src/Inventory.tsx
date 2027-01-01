import type { Navigation } from "./features/subnetting/Workspace";
import { useEffect, useState } from "react";
import { get, update } from "idb-keyval";
import { Pencil, Trash2, Plus, Database, Download, Upload } from "lucide-react";
import {
  empty,
  hostStatus,
  inventoryRows,
  inspect,
  validate,
  type Segment,
  type Plan,
  type Pool,
  type Host,
} from "./plan";
import { t, fmt } from "./language";
import { download, saveFile } from "./report";
import { Vlans } from "./Vlans";
import { api, demo, team, useAccount } from "./Team";
import { example } from "./example";
import { Suite } from "./Suite";
import { transition } from "./plan";

type Snapshot = { revision: string; plan: Plan };
const key = "netkit.inventory.v1";
let sessionPlan: Snapshot | undefined;
type Editor = { kind: "net" | "host" | "pool"; index: number; tag?: string };
export function Inventory({
  id,
  seed,
  navigation,
}: {
  id: number;
  seed: string;
  navigation?: Navigation;
}) {
  const account = useAccount();
  const writable = !team || account?.rights.includes("write");
  const readable = !team || account?.rights.includes("read");
  const [snapshot, set] = useState<Snapshot>(),
    [active, pick] = useState(
      () => sessionStorage.getItem("netkit.active") ?? "",
    ),
    [error, warn] = useState(""),
    [query, search] = useState(""),
    [busy, lock] = useState(false);
  const [editor, edit] = useState<Editor | undefined>(
    seed && writable ? { kind: "net", index: -1 } : undefined,
  );
  const plan = snapshot?.plan ?? empty;
  const s = plan.nets.find((n) => n.id === active) ?? plan.nets[0];
  const info = s && inspect(s);
  useEffect(() => {
    if (s) sessionStorage.setItem("netkit.active", s.id);
  }, [s]);
  const vlan = id === 11,
    dhcp = id === 12;
  const paused = !!snapshot && (!!editor || busy);
  useEffect(() => {
    let alive = true;
    if (demo) {
      Promise.resolve().then(() => {
        if (alive)
          set(sessionPlan ?? { revision: "", plan: validate(example) });
      });
      return () => {
        alive = false;
      };
    }
    if (team) {
      if (paused || !readable) return;
      let counter = 0;
      let known = "";
      function sync() {
        const n = ++counter;
        api<{ revision: string; plan: Plan | null }>(
          "plan" + (known ? "?known=" + known : ""),
        )
          .then((value) => {
            const { revision, plan } = value;
            if (alive && n === counter && plan) {
              known = revision;
              set((old) =>
                old?.revision === revision ? old : { revision, plan },
              );
            }
          })
          .catch((e) => {
            if (alive) warn((e as Error).message);
          });
      }
      sync();
      window.addEventListener("inventory-change", sync);
      return () => {
        alive = false;
        window.removeEventListener("inventory-change", sync);
      };
    }
    get<Snapshot>(key)
      .then((value) => {
        if (alive)
          set(
            value
              ? { ...value, plan: validate(value.plan) }
              : { revision: "", plan: empty },
          );
      })
      .catch(() => warn(t("Datenbank nicht lesbar.", "Cannot read database.")));
    return () => {
      alive = false;
    };
  }, [paused, readable]);
  function start(next?: Editor) {
    if (next && !writable) return;
    edit(next);
    warn("");
  }
  async function commit(input: unknown, selected?: string) {
    if (!snapshot || busy) return;
    lock(true);
    try {
      const checked = validate(input);
      const next = {
        revision: crypto.randomUUID(),
        plan: team
          ? { ...checked, changes: undefined }
          : transition(plan, checked, "local", true),
      };
      if (demo) {
        sessionPlan = next;
        set(next);
      } else if (team) {
        const byId = new Map(plan.nets.map((n) => [n.id, n]));
        const upsert = checked.nets.filter((n) => {
          const before = byId.get(n.id);
          byId.delete(n.id);
          return !before || JSON.stringify(before) !== JSON.stringify(n);
        });
        const delta = { upsert, remove: [...byId.keys()] };
        if (JSON.stringify(delta).length < JSON.stringify(next.plan).length) {
          const result = await api<{
            revision: string;
            changes: Plan["changes"];
          }>("plan", "PUT", { revision: snapshot.revision, delta });
          set({
            revision: result.revision,
            plan: { ...next.plan, changes: result.changes },
          });
        } else
          set(
            await api<Snapshot>("plan", "PUT", {
              revision: snapshot.revision,
              plan: next.plan,
            }),
          );
      } else {
        await update<Snapshot>(key, (previous) => {
          if ((previous?.revision ?? "") !== snapshot.revision)
            throw Error(
              t(
                "Daten wurden in einem anderen Tab geändert. Seite neu laden.",
                "Changed in another tab. Reload this page.",
              ),
            );
          return next;
        });
        set(next);
      }
      if (selected) pick(selected);
      start();
      search("");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  function put(n: Segment) {
    const nets = plan.nets.some((x) => x.id === n.id)
      ? plan.nets.map((x) => (x.id === n.id ? n : x))
      : [...plan.nets, n];
    void commit({ ...plan, nets }, n.id);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editor) return;
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const { kind, index } = editor;
    if (kind === "net") {
      const prev =
        index < 0
          ? {
              id: crypto.randomUUID(),
              hosts: [],
              pools: [],
              ...(account &&
              !account.rights.includes("manage") &&
              (account.tenant || account.vrf)
                ? {
                    tenant: account.tenant,
                    vrf: account.vrf,
                    state: "pending" as const,
                  }
                : {}),
            }
          : s;
      put({
        ...prev,
        site: data.site,
        name: data.name,
        cidr: data.cidr,
        vlan: data.vlan,
        dns: data.dns,
        gateway: data.gateway,
      });
    } else if (kind === "host") {
      const hosts = [...s.hosts];
      hosts[index < 0 ? hosts.length : index] = {
        ip: data.ip,
        name: data.name,
        status: data.status as Host["status"],
        mac: data.mac,
      };
      put({ ...s, hosts });
    } else {
      const pools = [...s.pools];
      pools[index < 0 ? pools.length : index] = {
        first: data.first,
        last: data.last,
        exclude: data.exclude,
        lease: Number(data.lease),
      };
      put({ ...s, pools });
    }
  }
  function controls(kind: Editor["kind"], index: number) {
    return (
      <div className="controls">
        <button
          aria-label={t("Bearbeiten", "Edit")}
          onClick={() => start({ kind, index })}
        >
          <Pencil />
        </button>
        <button
          aria-label={t("Löschen", "Delete")}
          onClick={() => {
            if (
              !confirm(
                t(
                  "Eintrag mit allen zugehörigen Daten löschen?",
                  "Delete record and all related data?",
                ),
              )
            )
              return;
            if (kind === "net")
              void commit({
                ...plan,
                nets: plan.nets.filter((n) => n.id !== s.id),
              });
            else if (kind === "pool")
              put({ ...s, pools: s.pools.filter((_, i) => i !== index) });
            else put({ ...s, hosts: s.hosts.filter((_, i) => i !== index) });
          }}
        >
          <Trash2 />
        </button>
      </div>
    );
  }
  function field(
    name: string,
    label: string,
    value = "",
    required = true,
    placeholder = "",
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          defaultValue={value}
          required={required}
          maxLength={120}
          placeholder={placeholder}
        />
      </label>
    );
  }
  function form({ kind, index, tag }: Editor) {
    const n = index < 0 ? undefined : s,
      h: Host | undefined = n?.hosts[index],
      p: Pool | undefined = n?.pools[index];
    return (
      <form className="editor" key={kind + index + s?.id} onSubmit={submit}>
        <h2>
          {kind === "net"
            ? t("Netz & Standort", "Network & site")
            : kind === "host"
              ? t("Adressvergabe", "Address assignment")
              : "DHCPv4"}
        </h2>
        <div className="grid">
          {kind === "net" ? (
            <>
              {field(
                "site",
                t("Standort", "Site"),
                n?.site ?? s?.site ?? "",
                true,
                "Berlin",
              )}
              {field(
                "name",
                t("Netzname", "Network name"),
                n?.name,
                true,
                "LAN",
              )}
              {field("cidr", "CIDR", n?.cidr ?? seed, true, "192.168.1.0/24")}
              {field("vlan", "VLAN ID", n?.vlan ?? tag, vlan, "1 – 4094")}
              {field("gateway", "Gateway", n?.gateway, false)}
              {field("dns", "DNS", n?.dns, false, "1.1.1.1, 8.8.8.8")}
            </>
          ) : kind === "host" ? (
            <>
              {field(
                "name",
                t("Gerät / Eigentümer", "Device / owner"),
                h?.name,
              )}
              {field("ip", "IP", h?.ip ?? (dhcp ? "" : info.next))}
              <label>
                Status
                <select
                  name="status"
                  defaultValue={h?.status ?? (dhcp ? "dhcp" : "static")}
                >
                  <option value="static">{t("Statisch", "Static")}</option>
                  <option value="reserved">
                    {t("Reserviert", "Reserved")}
                  </option>
                  {!info.a.v6 && (
                    <option value="dhcp">
                      {t("DHCP-Reservierung", "DHCP reservation")}
                    </option>
                  )}
                </select>
              </label>
              {field("mac", "MAC", h?.mac, false, "00:11:22:33:44:55")}
            </>
          ) : (
            <>
              {field("first", t("Erste IP", "First IP"), p?.first)}
              {field("last", t("Letzte IP", "Last IP"), p?.last)}
              {field("lease", "Lease (min)", String(p?.lease ?? 1440))}
              <label>
                {t("Ausschlüsse", "Exclusions")}
                <textarea
                  name="exclude"
                  maxLength={4000}
                  defaultValue={p?.exclude}
                  placeholder="192.168.1.20-192.168.1.25, 192.168.1.30"
                />
              </label>
            </>
          )}
        </div>
        <div className="actions">
          <button disabled={busy} className="primary">
            {t("Speichern", "Save")}
          </button>
          <button type="button" onClick={() => start()}>
            {t("Abbrechen", "Cancel")}
          </button>
        </div>
      </form>
    );
  }
  if (!readable)
    return (
      <section>
        <p>
          {t("Kein Leserecht für den Bestand.", "Inventory access denied.")}
        </p>
      </section>
    );
  if (id === 16 && navigation)
    return (
      <>
        {error && <p role="alert">{error}</p>}
        <Suite
          navigation={navigation}
          plan={plan}
          revision={snapshot?.revision ?? ""}
          writable={!!writable && !!snapshot && !busy}
          manage={!team || !!account?.rights.includes("manage")}
          commit={commit}
        />
      </>
    );
  const rows = inventoryRows(plan);
  const sites = new Set(plan.nets.map((n) => n.site.toLowerCase())).size;
  return (
    <section className={writable ? "planner" : "planner readonly"}>
      <h2>
        <Database />
        {t("Netzbestand", "Inventory")}
        <small>
          {sites}{" "}
          {sites === 1 ? t("Standort", "Site") : t("Standorte", "Sites")} ·{" "}
          {plan.nets.length}{" "}
          {plan.nets.length === 1
            ? t("Netz", "Network")
            : t("Netze", "Networks")}
        </small>
      </h2>
      {snapshot && (
        <>
          <div className="actions">
            <button
              className="primary"
              onClick={() => start({ kind: "net", index: -1 })}
            >
              <Plus />
              {vlan
                ? t("VLAN anlegen", "Add VLAN")
                : t("Netz anlegen", "Add network")}
            </button>
            <button
              onClick={() =>
                saveFile(
                  new Blob([JSON.stringify(plan, null, 2)], {
                    type: "application/json",
                  }),
                  "NetKit-Backup.json",
                )
              }
            >
              <Download />
              {t("Sicherung", "Backup")}
            </button>
            <label className="restore">
              <Upload />
              {t("Einlesen", "Restore")}
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 128 * 1024 * 1024)
                      throw Error(t("Maximal 128 MiB.", "Maximum 128 MiB."));
                    const data = validate(JSON.parse(await file.text()));
                    if (
                      confirm(
                        t(
                          "Gesamten Bestand durch geprüfte Sicherung ersetzen?",
                          "Replace all inventory with validated backup?",
                        ),
                      )
                    )
                      await commit(data, "");
                  } catch {
                    warn(t("Ungültige Sicherung.", "Invalid backup."));
                  }
                }}
              />
            </label>
            {rows.length > 0 &&
              ["pdf", "csv"].map((f) => (
                <button
                  key={f}
                  onClick={() =>
                    download(rows, t("Netzbestand", "Inventory"), f).catch(() =>
                      warn(t("Export fehlgeschlagen", "Export failed")),
                    )
                  }
                >
                  {f.toUpperCase()}
                </button>
              ))}
          </div>
          <p>
            {demo
              ? t(
                  "Demo mit fiktiven Daten. Änderungen verfallen beim Neuladen. Bitte keine vertraulichen Netzdaten eingeben.",
                  "Fictional demo data. Reload to reset. Do not enter confidential data.",
                )
              : team
                ? t(
                    "Gemeinsamer Bestand · PostgreSQL. Die Live-Aktualisierung pausiert während der Bearbeitung.",
                    "Shared PostgreSQL inventory. Live refresh pauses during editing.",
                  )
                : t(
                    "Lokal in diesem Browser gespeichert. Vor dem Löschen von Websitedaten eine Sicherung erstellen.",
                    "Stored in this browser. Back up before clearing site data.",
                  )}
          </p>
          {editor ? (
            form(editor)
          ) : s ? (
            <div className="inventory">
              <div className="directory">
                <input
                  type="search"
                  aria-label={t("Suchen", "Search")}
                  placeholder={t(
                    "Standort, IP, VLAN, Gerät …",
                    "Site, IP, VLAN, device …",
                  )}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {plan.nets
                  .filter((n) =>
                    [
                      n.name,
                      n.site,
                      n.tenant,
                      n.vrf,
                      n.floor,
                      n.building,
                      n.delegate,
                      n.cidr,
                      n.vlan,
                      n.gateway,
                      ...n.hosts.flatMap((h) => [h.name, h.ip, h.mac]),
                    ]
                      .join(" ")
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .sort(
                    (a, b) =>
                      a.site.localeCompare(b.site) ||
                      Number(a.vlan) - Number(b.vlan),
                  )
                  .map((n) => (
                    <button
                      key={n.id}
                      aria-pressed={s.id === n.id}
                      onClick={() => {
                        pick(n.id);
                        warn("");
                      }}
                    >
                      {n.site} · {n.name}
                      <code>{n.cidr}</code>VLAN {n.vlan || "–"}
                      {n.state && (
                        <code>
                          {[n.tenant, n.vrf, n.state, n.until]
                            .filter(Boolean)
                            .join(" · ")}
                        </code>
                      )}
                    </button>
                  ))}
              </div>
              <div className="detail">
                <div className="item">
                  <div>
                    <b>
                      {s.site} · {s.name}
                    </b>
                    <p>
                      {s.cidr} · VLAN {s.vlan || "–"}
                    </p>
                  </div>
                  {controls("net", 0)}
                </div>
                <p>
                  Gateway {s.gateway || "–"} · DNS {s.dns || "–"}
                </p>
                {vlan && (
                  <Vlans
                    key={s.id}
                    nets={plan.nets}
                    current={s}
                    select={pick}
                    create={(tag) => start({ kind: "net", index: -1, tag })}
                  />
                )}
                <div className="metrics">
                  {[
                    [
                      t("Belegt inkl. Gateway", "Used incl. gateway"),
                      fmt(info.used),
                    ],
                    ["DHCP", fmt(info.dynamic)],
                    [
                      t(
                        "Nächste freie IP außerhalb der Pools",
                        "Next free IP outside pools",
                      ),
                      info.next || "–",
                    ],
                  ].map(([label, v]) => (
                    <div key={label}>
                      {label}
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
                {dhcp && (
                  <>
                    <h2>DHCPv4</h2>
                    {info.a.v6 || info.a.p > 30 ? (
                      <p>
                        {t(
                          "IPv4-Netz bis /30 wählen.",
                          "Select IPv4 network up to /30.",
                        )}
                      </p>
                    ) : (
                      <>
                        <button
                          className="secondary"
                          onClick={() => start({ kind: "pool", index: -1 })}
                        >
                          + {t("Pool anlegen", "Add pool")}
                        </button>
                        {s.pools.map((p, i) => (
                          <div className="item" key={i}>
                            <div>
                              <b>
                                {p.first} – {p.last}
                              </b>
                              <p>
                                {p.lease} min · {fmt(info.pools[i].free)}{" "}
                                {t("dynamisch", "dynamic")}
                              </p>
                              <p>
                                {t("Ausschlüsse", "Exclusions")}:{" "}
                                {p.exclude || "–"}
                              </p>
                              <code>{info.pools[i].ranges.join(", ")}</code>
                            </div>
                            {controls("pool", i)}
                          </div>
                        ))}
                      </>
                    )}
                  </>
                )}
                <h2>
                  {t("Vergaben & Reservierungen", "Assignments & reservations")}
                </h2>
                <button
                  className="secondary"
                  onClick={() => start({ kind: "host", index: -1 })}
                >
                  + {t("Adresse vergeben", "Assign address")}
                </button>
                {s.hosts.map((h, i) => (
                  <div key={i} className="item">
                    <div>
                      <b>
                        {h.name} · {h.ip}
                      </b>
                      <p>
                        {hostStatus(h)} {h.mac}
                      </p>
                    </div>
                    {controls("host", i)}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty">
              <Database />
              <h2>{t("Noch keine Netze", "No networks yet")}</h2>
              <p>
                {t(
                  "Lege ein Netz mit Standort und CIDR an oder importiere eine Sicherung.",
                  "Add a site and CIDR network or restore a backup.",
                )}
              </p>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
