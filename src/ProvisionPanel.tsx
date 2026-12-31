import { useState } from "react";
import { scope, type Segment } from "./plan";
import { ready, reservations, vrfCommands } from "./provision";
import { saveFile } from "./report";
import { t } from "./language";
export function Provision({ nets }: { nets: Segment[] }) {
  const [tenant, setTenant] = useState(""),
    [vrf, setVrf] = useState(""),
    [device, setDevice] = useState("vrf-lab"),
    [table, setTable] = useState("1100"),
    [links, setLinks] = useState(""),
    [subnet, setSubnet] = useState("1");
  const domain = { tenant, vrf };
  const list = ready(nets, domain);
  let payload,
    commands,
    error = "";
  try {
    commands = vrfCommands(
      device,
      Number(table),
      links.trim().split(/[ ,]+/).filter(Boolean),
    );
    if (!Number.isSafeInteger(+subnet) || +subnet < 1)
      throw Error("Kea subnet ID");
    payload = reservations(list);
  } catch (e) {
    error = (e as Error).message;
  }
  const profiles = [
    {
      type: "linux",
      ...domain,
      device,
      table: +table,
      interfaces: links.trim().split(/[ ,]+/).filter(Boolean),
    },
    {
      type: "kea",
      ...domain,
      url: "https://kea.example.invalid/",
      secret: "NETKIT_TARGET_KEA",
      subnetId: +subnet,
    },
    ...["netbox", "phpipam"].map((type) => ({
      type,
      ...domain,
      url:
        "https://" +
        type +
        ".example.invalid/api/" +
        (type === "phpipam" ? "netkit/" : ""),
      secret: "NETKIT_TARGET_" + type.toUpperCase(),
      site: "Import",
      direction: "pull",
      vrfId: null,
      ...(type === "netbox" ? { tenantId: null } : { sectionId: 1 }),
    })),
  ];
  return (
    <section>
      <h2>{t("Schnittstellen · Vorschau", "Connectors · preview")}</h2>
      <p>
        {t(
          "Nur freigegebene, gültige Netze. Für Kea die DUID als Delegationsempfänger eintragen. Das lokale Werkzeug npm run team:sync verwendet eigene Zielprofile.",
          "Only approved, current networks. Enter a DUID as Kea delegation recipient. Use npm run team:sync with local target profiles.",
        )}
      </p>
      <div className="chips">
        {[...new Set(nets.map(scope))].map((x) => (
          <button
            key={x}
            aria-pressed={x === scope(domain)}
            onClick={() => {
              const [a, b] = JSON.parse(x);
              setTenant(a);
              setVrf(b);
            }}
          >
            {JSON.parse(x)
              .map((v: string) => v || "Default")
              .join(" / ")}
          </button>
        ))}
      </div>
      <div className="inputs">
        <label>
          {t("Mandant", "Tenant")}
          <input value={tenant} onChange={(e) => setTenant(e.target.value)} />
        </label>
        <label>
          VRF
          <input value={vrf} onChange={(e) => setVrf(e.target.value)} />
        </label>
        <label>
          Linux VRF
          <input value={device} onChange={(e) => setDevice(e.target.value)} />
        </label>
        <label>
          {t("Routingtabelle", "Routing table")}
          <input value={table} onChange={(e) => setTable(e.target.value)} />
        </label>
        <label>
          Interfaces
          <input value={links} onChange={(e) => setLinks(e.target.value)} />
        </label>
        <label>
          Kea subnet ID
          <input value={subnet} onChange={(e) => setSubnet(e.target.value)} />
        </label>
      </div>
      <p>
        {list.length} {t("freigegebene Netze", "approved networks")}
      </p>
      {error && <p role="alert">{error}</p>}
      {commands && (
        <pre className="scroll">
          {commands.map((line) => "ip " + line.join(" ")).join("\n")}
        </pre>
      )}
      {payload && (
        <pre className="scroll">
          {JSON.stringify({ reservations: payload }, null, 2)}
        </pre>
      )}
      <button
        disabled={!!error}
        onClick={() =>
          saveFile(
            new Blob([JSON.stringify(profiles, null, 2)]),
            "netkit-targets.json",
          )
        }
      >
        {t("Profilvorlage herunterladen", "Download profile template")}
      </button>
      <p>
        {t(
          "Vorlage vor Verwendung anpassen und ungenutzte Ziele entfernen. Im Browser werden keine externen Systeme verändert.",
          "Edit the template and remove unused targets. The browser does not modify external systems.",
        )}
      </p>
    </section>
  );
}
