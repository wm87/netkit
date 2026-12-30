import { useState } from "react";
import { t, fmt } from "./language";
import type { Segment } from "./plan";
import { scope, expired } from "./plan";
export function Vlans({
  nets,
  current,
  select,
  create,
}: {
  nets: Segment[];
  current: Segment;
  select: (id: string) => void;
  create: (vlan: string) => void;
}) {
  const [page, go] = useState(Math.floor((Number(current.vlan || 1) - 1) / 64));
  const site = nets.filter(
    (n) =>
      !expired(n) &&
      scope(n) === scope(current) &&
      n.site.toLowerCase() === current.site.toLowerCase(),
  );
  const used = new Map<number, Segment[]>();
  for (const n of site)
    if (n.vlan) used.set(+n.vlan, [...(used.get(+n.vlan) ?? []), n]);
  const first = page * 64 + 1;
  const last = Math.min(4094, first + 63);
  return (
    <div className="vlans">
      <h2>VLAN · {current.site}</h2>
      <div className="toolbar">
        <span>
          {used.size} {t("belegt", "assigned")} · {fmt(4094 - used.size)}{" "}
          {t("frei", "free")}
        </span>
        <select
          aria-label={t("VLAN-Bereich", "VLAN range")}
          value={page}
          onChange={(e) => go(+e.target.value)}
        >
          {Array.from({ length: 64 }, (_, i) => (
            <option value={i} key={i}>
              {i * 64 + 1} – {Math.min(4094, i * 64 + 64)}
            </option>
          ))}
        </select>
      </div>
      <div className="matrix">
        {Array.from({ length: last - first + 1 }, (_, i) => {
          const tag = first + i,
            group = used.get(tag);
          return (
            <button
              key={tag}
              title={
                group?.map((n) => n.cidr).join(", ") ??
                t("VLAN anlegen", "Add VLAN")
              }
              className={
                +current.vlan === tag ? "current" : group ? "assigned" : ""
              }
              onClick={() =>
                group ? select(group[0].id) : create(String(tag))
              }
            >
              {tag}
            </button>
          );
        })}
      </div>
      <p>
        {t(
          "Freie ID zum Anlegen auswählen. Belegte IDs öffnen das zugehörige Netz.",
          "Select a free ID to create a VLAN. Assigned IDs open the matching network.",
        )}
      </p>
      <div className="actions">
        {used.get(+current.vlan)?.map((n) => (
          <button key={n.id} onClick={() => select(n.id)}>
            {n.cidr}
          </button>
        ))}
      </div>
    </div>
  );
}
