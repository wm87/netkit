import {
  createContext,
  useState,
  useEffect,
  useContext,
  useRef,
  type ReactNode,
} from "react";
import {
  Layers,
  ShieldCheck,
  LogOut,
  X,
  Users,
  KeyRound,
  ScrollText,
} from "lucide-react";
import { t } from "./language";
import { demoAccounts, demoPassword } from "./demo-accounts";
const resetTime = Number(
  document.querySelector<HTMLMetaElement>('meta[name="team-demo"]')?.content,
);
export const sandbox = Number.isFinite(resetTime);
const fixed = (name: string) =>
  sandbox && demoAccounts.some((account) => account === name);
export function Reset() {
  const [remaining, tick] = useState(() =>
    Math.max(0, Math.ceil((resetTime - Date.now()) / 1000)),
  );
  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((resetTime - Date.now()) / 1000));
      tick(left);
      if (!left)
        void fetch("/api/session", { cache: "no-store" })
          .then(async (response) => {
            if (
              response.ok &&
              (await response.json()).sandbox?.resetAt > resetTime
            )
              window.location.replace("/");
          })
          .catch(() => {});
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="reset-clock">
      {remaining
        ? "Reset " +
          Math.floor(remaining / 60) +
          ":" +
          String(remaining % 60).padStart(2, "0")
        : t("Neustart …", "Restarting …")}
    </span>
  );
}
export const demo = import.meta.env.MODE === "demo";
export const team = !demo && !!document.querySelector("meta[name=netkit-team]");
type User = {
  tenant: string;
  vrf: string;
  id: string;
  label: string;
  provider: string;
  role: string;
  rights: string[];
  managed: boolean;
  disabled: boolean;
};
type Session = {
  methods: { local: boolean; ad: boolean; oidc: boolean };
  user: User | null;
};
type Admin = { users: User[]; roles: { role: string; rights: string[] }[] };
type Ledger = {
  entries: { seq: string; body: string; signature: string }[];
  archive: boolean;
  pending: string;
};
const Context = createContext<User | null>(null);
export const useAccount = () => useContext(Context);
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "X-NetKit": "1", "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) {
    if (res.status === 401 && path !== "login") window.location.replace("/");
    throw Error(
      res.status === 409
        ? t(
            "Konflikt. Eintrag bereits vorhanden oder Bestand veraltet. Neu laden und prüfen.",
            "Conflict. Duplicate record or stale data. Reload and review.",
          )
        : res.status === 401
          ? t("Anmeldung fehlgeschlagen.", "Authentication failed.")
          : res.status === 403
            ? t("Zugriff verweigert.", "Access denied.")
            : t("Anfrage fehlgeschlagen", "Request failed") +
              " (" +
              res.status +
              ")",
    );
  }
  return res.json();
}
export function TeamGate({ children }: { children: ReactNode }) {
  const [manual, showManual] = useState(false),
    [session, set] = useState<Session>(),
    [error, warn] = useState(""),
    [online, status] = useState(false);
  useEffect(() => {
    if (!team) return;
    let alive = true;
    api<Session>("session")
      .then((v) => {
        if (alive) set(v);
      })
      .catch(() =>
        warn(t("Teamserver nicht erreichbar.", "Team server unavailable.")),
      );
    return () => {
      alive = false;
    };
  }, []);
  const user = session?.user;
  useEffect(() => {
    if (!user) return;
    const stream = new EventSource("/api/events");
    stream.onmessage = () => {
      status(true);
      window.dispatchEvent(new Event("inventory-change"));
    };
    stream.addEventListener("expired", () => {
      if (!sandbox || Date.now() < resetTime) window.location.replace("/");
    });
    stream.onerror = () => {
      status(false);
      void api<Session>("session")
        .then((r) => {
          if (!r.user) window.location.replace("/");
        })
        .catch(() => {});
    };
    return () => stream.close();
  }, [user]);
  if (!team) return children;
  if (user)
    return (
      <Context.Provider value={user}>
        {!online && (
          <div className="offline">
            {t(
              "Live-Verbindung wird aufgebaut …",
              "Connecting to live updates …",
            )}
          </div>
        )}
        {children}
      </Context.Provider>
    );
  return (
    <div className="app gate">
      <section>
        <div className="logo">
          <Layers />
          NetKit <small>{sandbox ? "Team-Demo" : "Team"}</small>
        </div>
        <h1>
          {sandbox
            ? t("Rolle auswählen", "Choose a role")
            : t("Anmelden", "Sign in")}
        </h1>
        {session && (
          <>
            {session.methods.oidc && <a href="/api/oidc">Single Sign-On</a>}
            {sandbox && (
              <div className="demo-access">
                <p>
                  {t(
                    "Alle teilen denselben Testbestand. Bitte nur fiktive Daten eingeben.",
                    "Everyone shares the sample data. Enter fictional information only.",
                  )}
                </p>
                <div className="demo-cards">
                  {demoAccounts.map((role, i) => (
                    <button
                      key={role}
                      onClick={async () => {
                        try {
                          await api("login", "POST", {
                            provider: "local",
                            name: role,
                            password: demoPassword,
                          });
                          set(await api<Session>("session"));
                          warn("");
                        } catch (e) {
                          warn((e as Error).message);
                        }
                      }}
                    >
                      <b>{role}</b>
                      <span>
                        {t(
                          [
                            "Bestand lesen",
                            "Netze bearbeiten",
                            "Audit prüfen",
                            "Team verwalten",
                          ][i],
                          [
                            "Read inventory",
                            "Edit networks",
                            "Review audit",
                            "Manage team",
                          ][i],
                        )}
                      </span>
                    </button>
                  ))}
                </div>
                <Reset />
                <p>
                  {t(
                    "Beim Reset werden Änderungen, Konten, Sitzungen und Audit neu initialisiert.",
                    "Reset restores the original inventory, users, sessions and audit.",
                  )}
                </p>
                <details>
                  <summary>{t("Testzugänge", "Demo credentials")}</summary>
                  <p>
                    {t(
                      "Benutzername = Rollenname. Passwort für alle Rollen",
                      "Username = role. Shared password",
                    )}{" "}
                    <code>{demoPassword}</code>
                  </p>
                </details>
              </div>
            )}
            {sandbox && (
              <button type="button" onClick={() => showManual(!manual)}>
                {t("Anderes Konto", "Other account")}
              </button>
            )}
            {(!sandbox || manual) &&
              (session.methods.local || session.methods.ad) && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api(
                        "login",
                        "POST",
                        Object.fromEntries(new FormData(e.currentTarget)),
                      );
                      set(await api<Session>("session"));
                      warn("");
                    } catch (e) {
                      warn((e as Error).message);
                    }
                  }}
                >
                  <label>
                    {t("Anmeldeverfahren", "Method")}
                    <select name="provider">
                      {session.methods.ad && (
                        <option value="ad">Active Directory</option>
                      )}
                      {session.methods.local && (
                        <option value="local">NetKit</option>
                      )}
                    </select>
                  </label>
                  <label>
                    {t("Benutzername", "Username")}
                    <input name="name" autoComplete="username" required />
                  </label>
                  <label>
                    {t("Passwort", "Password")}
                    <input
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <button className="primary">
                    {t("Anmelden", "Sign in")}
                  </button>
                </form>
              )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <a href="/license.txt" target="_blank" rel="noopener noreferrer">
          {t(
            "Nur für private Tests · Keine kommerzielle Nutzung",
            "Private testing only · No commercial use",
          )}
        </a>
      </section>
    </div>
  );
}
const choices = ["viewer", "editor", "auditor", "admin"];
function Roles() {
  return choices.map((r) => <option key={r}>{r}</option>);
}
export function Account() {
  const user = useAccount();
  const ref = useRef<HTMLDialogElement>(null);
  const [admin, set] = useState<Admin>(),
    [ledger, show] = useState<Ledger>(),
    [error, warn] = useState(""),
    [password, display] = useState(""),
    [verified, check] = useState("");
  if (!user) return null;
  const manage = user.rights.includes("manage"),
    audit = user.rights.includes("audit");
  async function run(task: () => Promise<unknown>) {
    warn("");
    try {
      await task();
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function refresh() {
    if (manage) set(await api<Admin>("admin"));
    if (audit) show(await api<Ledger>("audit"));
  }
  async function save(path: string, method: string, body: unknown) {
    const result = await api<{ password?: string }>(path, method, body);
    if (result.password) display(result.password);
    await refresh();
  }
  return (
    <>
      <button
        onClick={() => {
          ref.current?.showModal();
          void run(refresh);
        }}
      >
        <ShieldCheck />
        {t("Team & Konto", "Team & account")}
      </button>
      <dialog
        ref={ref}
        onClose={() => {
          display("");
          check("");
          warn("");
          ref.current?.querySelectorAll("input[type=password]").forEach((x) => {
            (x as HTMLInputElement).value = "";
          });
        }}
      >
        <div className="toolbar">
          <b>
            {user.label} · {user.role}
          </b>
          <button
            onClick={() =>
              void run(async () => {
                await api("logout", "POST", {});
                window.location.replace("/");
              })
            }
          >
            <LogOut />
            {t("Abmelden", "Sign out")}
          </button>
          <button
            aria-label={t("Schließen", "Close")}
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {user.provider === "local" && !fixed(user.label) && (
          <details>
            <summary>
              <KeyRound />
              {t("Passwort ändern", "Change password")}
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                void run(async () => {
                  await api("password", "POST", values);
                  window.location.replace("/");
                });
              }}
            >
              <label>
                {t("Aktuelles Passwort", "Current password")}
                <input
                  name="current"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <label>
                {t(
                  "Neues Passwort · mindestens 16 Zeichen",
                  "New password · 16 characters minimum",
                )}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={16}
                  required
                />
              </label>
              <button>{t("Ändern & abmelden", "Change and sign out")}</button>
            </form>
          </details>
        )}
        {admin && (
          <>
            <h2>
              <Users />
              {t("Konten", "Accounts")}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const body = Object.fromEntries(new FormData(e.currentTarget));
                void run(() => save("users", "POST", body));
              }}
            >
              <label>
                {t("Neues lokales Konto", "New local account")}
                <input name="name" required minLength={2} maxLength={64} />
              </label>
              <select aria-label="Role" name="access">
                <Roles />
              </select>
              <label>
                {t("Mandant", "Tenant")}
                <input name="tenant" maxLength={120} />
              </label>
              <label>
                VRF
                <input name="vrf" maxLength={120} />
              </label>
              <button>{t("Erstellen", "Create")}</button>
            </form>
            {password && (
              <p role="status">
                {t(
                  "Einmalige Anzeige des Startpassworts",
                  "Initial password shown once",
                )}{" "}
                <code>{password}</code>{" "}
                <button onClick={() => display("")}>
                  {t("Ausblenden", "Hide")}
                </button>
              </p>
            )}
            {admin.users.map((u) => (
              <form
                key={JSON.stringify(u)}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  void run(() =>
                    save("users", "PATCH", {
                      id: u.id,
                      access: fields.get("access"),
                      disabled: fields.has("disabled"),
                      managed: fields.has("managed"),
                      tenant: fields.get("tenant"),
                      vrf: fields.get("vrf"),
                    }),
                  );
                }}
              >
                <b>
                  {u.label} · {u.provider}
                </b>
                <select
                  aria-label={u.label}
                  defaultValue={u.role}
                  name="access"
                  disabled={u.id === user.id || fixed(u.label)}
                >
                  <Roles />
                </select>
                {u.id !== user.id && !fixed(u.label) && (
                  <>
                    <label>
                      {t("Mandant", "Tenant")}
                      <input
                        name="tenant"
                        maxLength={120}
                        defaultValue={u.tenant}
                      />
                    </label>
                    <label>
                      VRF
                      <input name="vrf" maxLength={120} defaultValue={u.vrf} />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="disabled"
                        defaultChecked={u.disabled}
                      />
                      {t("Gesperrt", "Disabled")}
                    </label>
                    {u.provider !== "local" && (
                      <label>
                        <input
                          type="checkbox"
                          name="managed"
                          defaultChecked={u.managed}
                        />
                        {t("Rolle fixieren", "Override group role")}
                      </label>
                    )}
                    <button>{t("Speichern", "Save")}</button>
                  </>
                )}
              </form>
            ))}
            <h2>{t("Rollen & Rechte", "Roles & permissions")}</h2>
            {admin.roles.map((r) => (
              <form
                key={r.role + r.rights.join()}
                onSubmit={(e) => {
                  e.preventDefault();
                  const rights = new FormData(e.currentTarget).getAll("rights");
                  void run(() =>
                    save("roles", "PUT", { name: r.role, rights }),
                  );
                }}
              >
                <b>{r.role}</b>
                {["read", "write", "audit", "manage"].map((right, i) => (
                  <label key={right}>
                    <input
                      name="rights"
                      disabled={r.role === "admin" || right === "manage"}
                      value={right}
                      type="checkbox"
                      defaultChecked={r.rights.includes(right)}
                    />
                    {t(["Lesen", "Schreiben", "Prüfen", "Verwalten"][i], right)}
                  </label>
                ))}
                {r.role !== "admin" && (
                  <button>{t("Speichern", "Save")}</button>
                )}
              </form>
            ))}
          </>
        )}
        {ledger && (
          <>
            <h2>
              <ScrollText />
              Audit
            </h2>
            <p>
              {ledger.archive
                ? t("Noch zu archivieren", "Pending archive") +
                  " " +
                  ledger.pending
                : t(
                    "Externes Archiv nicht eingerichtet.",
                    "External archive not configured.",
                  )}
            </p>
            <div className="actions">
              <button onClick={() => void run(refresh)}>
                {t("Aktualisieren", "Refresh")}
              </button>
              <button
                onClick={() =>
                  void run(async () => {
                    check("");
                    const head = await api<{ seq: string; signature: string }>(
                      "verify",
                    );
                    check("#" + head.seq + " · " + head.signature);
                  })
                }
              >
                {t("Lokale Kette prüfen", "Verify local chain")}
              </button>
            </div>
            <code>{verified}</code>
            {ledger.entries.map((entry) => {
              const e = JSON.parse(entry.body);
              return (
                <details key={entry.seq}>
                  <summary>
                    #{entry.seq} · {e.action} ·{" "}
                    {new Date(e.at).toLocaleString()}
                  </summary>
                  <pre>{JSON.stringify(e, null, 2)}</pre>
                  <code>{entry.signature}</code>
                </details>
              );
            })}
            {ledger.entries.length === 50 && (
              <button
                onClick={() =>
                  void run(async () =>
                    show(
                      await api<Ledger>(
                        "audit?before=" + ledger.entries.at(-1)?.seq,
                      ),
                    ),
                  )
                }
              >
                {t("Ältere Ereignisse", "Older events")}
              </button>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
