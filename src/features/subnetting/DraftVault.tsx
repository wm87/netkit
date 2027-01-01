import { useEffect, useRef, useState } from "react";
import { get, update } from "idb-keyval";
import { t } from "../../language";
import { saveFile } from "../../report";
import { initial, type Config } from "../../subnets";
import { schema } from "../../plan";
import { network } from "../../net";
import type { DraftCache } from "./Workspace";

type RecordData = {
  id: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  payload: ArrayBuffer;
};
const encoder = new TextEncoder();
const randomBytes = (size: number) =>
  crypto.getRandomValues(new Uint8Array(size));
async function derive(secret: string, salt: RecordData["salt"]) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
const encode = (value: DraftCache) =>
  encoder.encode(
    JSON.stringify(value, (_, v) =>
      typeof v === "bigint"
        ? { integer: String(v) }
        : v instanceof Map
          ? { entries: [...v] }
          : v,
    ),
  );
function decode(buffer: ArrayBuffer): DraftCache {
  return JSON.parse(new TextDecoder().decode(buffer), (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.hasOwn(v, "integer")
        ? BigInt(v.integer)
        : Array.isArray(v.entries)
          ? new Map(v.entries)
          : v
      : v,
  );
}
const magic = encoder.encode("NetKit.Draft.1\n");
function portableDraft(raw: ArrayBuffer): DraftCache {
  const data = decode(raw);
  const check = (input: Config) => {
    if (
      !input ||
      Object.entries(initial).some(
        ([k, v]) => typeof input[k as keyof Config] !== typeof v,
      ) ||
      !/^\d{0,39}$/.test(input.offset)
    )
      throw Error("NetKit config");
    return Object.fromEntries(
      Object.keys(initial).map((k) => [k, input[k as keyof Config]]),
    ) as Config;
  };
  const config = check(data.config);
  const copy: DraftCache = {
    config,
    original: data.original ? check(data.original) : undefined,
    dirty: data.dirty === true,
    transferred: data.transferred === true,
  };
  if (data.preview) {
    const result = schema.shape.nets.parse(data.preview.result);
    const sizes = new Map();
    for (const n of result) {
      network(n.cidr);
      const id = crypto.randomUUID();
      const d = data.preview.sizes.get(n.id);
      if (
        d &&
        typeof d.capacity === "bigint" &&
        typeof d.need === "bigint" &&
        typeof d.unit === "string"
      )
        sizes.set(id, d);
      n.id = id;
      n.state = "pending";
    }
    copy.preview = {
      result,
      sizes,
      hierarchy: data.preview.hierarchy.filter(
        (line) => typeof line === "string",
      ),
      total: typeof data.preview.total === "bigint" ? data.preview.total : 0n,
    };
    const more = data.continuation;
    if (
      more &&
      typeof more.next === "bigint" &&
      typeof more.total === "bigint" &&
      Number.isInteger(more.prefix)
    ) {
      const a = network(more.base);
      if (
        more.prefix >= a.p &&
        more.prefix <= a.bits &&
        more.total === 1n << BigInt(more.prefix - a.p) &&
        more.next >= 1n &&
        more.next <= more.total
      )
        copy.continuation = more;
    }
  }
  return copy;
}
export function DraftVault({
  scope,
  value,
  restore,
}: {
  scope: string;
  value: DraftCache;
  restore: (cache: DraftCache) => boolean;
}) {
  const key = "netkit:draft:v1:" + scope;
  const [secret, enter] = useState(""),
    [message, tell] = useState(""),
    [busy, lock] = useState(false);
  const [session, unlock] = useState<{
    key: CryptoKey;
    salt: RecordData["salt"];
  }>();
  const version = useRef<string | undefined>(undefined),
    queue = useRef(Promise.resolve());
  const conflict = () =>
    Error(
      t(
        "In einem anderen Tab geändert. Erneut entsperren.",
        "Changed in another tab. Unlock again.",
      ),
    );
  async function transfer(file?: File) {
    lock(true);
    try {
      if (file) {
        if (file.size > 128 * 1024 * 1024) throw Error("128 MiB");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const start = magic.length;
        if (!magic.every((b, i) => bytes[i] === b) || bytes.length < start + 44)
          throw Error("NetKit Draft");
        const k = await derive(secret, bytes.slice(start, start + 16));
        const raw = await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: bytes.slice(start + 16, start + 28),
            additionalData: magic,
          },
          k,
          bytes.slice(start + 28),
        );
        if (!restore(portableDraft(raw))) return;
        tell(
          t(
            "Datei als Entwurf geöffnet. Zur lokalen Sicherung separat aktivieren.",
            "File opened as draft. Enable local backup separately.",
          ),
        );
      } else {
        const salt = session?.salt ?? randomBytes(16),
          iv = randomBytes(12);
        const k = session?.key ?? (await derive(secret, salt));
        const payload = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv, additionalData: magic },
          k,
          encode(value),
        );
        saveFile(new Blob([magic, salt, iv, payload]), "NetKit.nkd");
        tell(t("Verschlüsselte Datei erstellt", "Encrypted file created"));
      }
      enter("");
    } catch {
      tell(
        t(
          "Datei oder Passphrase prüfen. Import bis 128 MiB.",
          "Check file or passphrase. Import up to 128 MiB.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  async function access() {
    lock(true);
    try {
      const current = await get<RecordData>(key);
      if (!current && secret.length < 12)
        throw Error(
          t("Mindestens 12 Zeichen verwenden.", "Use at least 12 characters."),
        );
      const salt = current?.salt ?? randomBytes(16);
      const derived = await derive(secret, salt);
      if (current) {
        const raw = await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: current.iv,
            additionalData: encoder.encode(key),
          },
          derived,
          current.payload,
        );
        if (!restore(decode(raw))) return;
      }
      version.current = current?.id;
      enter("");
      unlock({ key: derived, salt });
      tell(t("Speichere …", "Saving …"));
    } catch (e) {
      tell(
        e instanceof DOMException
          ? t(
              "Entsperren fehlgeschlagen. Passphrase und Browserspeicher prüfen.",
              "Unlock failed. Check passphrase and browser storage.",
            )
          : (e as Error).message,
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (!session) return;
    let live = true;
    queue.current = queue.current
      .then(async () => {
        if (!live) return;
        tell(t("Speichere …", "Saving …"));
        const iv = randomBytes(12);
        const payload = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv, additionalData: encoder.encode(key) },
          session.key,
          encode(value),
        );
        const id = crypto.randomUUID();
        await update<RecordData>(key, (old) => {
          if (old?.id !== version.current) throw conflict();
          return { id, salt: session.salt, iv, payload };
        });
        version.current = id;
        if (live) tell(t("Verschlüsselt gespeichert", "Saved encrypted"));
      })
      .catch((e) => {
        if (live) {
          unlock(undefined);
          tell(
            t("Speichern fehlgeschlagen: ", "Save failed: ") +
              (e as Error).message,
          );
        }
      });
    return () => {
      live = false;
    };
  }, [session, value, key]);
  async function remove() {
    if (
      !confirm(
        t(
          "Lokale Sicherung unwiderruflich löschen?",
          "Permanently delete the local backup?",
        ),
      )
    )
      return;
    lock(true);
    try {
      await queue.current;
      await update<RecordData | undefined>(key, (old) => {
        if (old?.id !== version.current) throw conflict();
        return undefined;
      });
      unlock(undefined);
      tell(t("Lokale Sicherung gelöscht", "Local backup deleted"));
    } catch (e) {
      tell((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <details className="draft-panel">
      <summary>
        {t("Entwurf auf diesem Gerät sichern", "Save draft on this device")}
      </summary>
      <p>
        {t(
          "Eine lokale Sicherung je Konto und Browserprofil. Eigene Passphrase verwenden. Nach Neuladen oder Werkzeugwechsel erneut entsperren. Ohne Passphrase ist keine Wiederherstellung möglich. Löschen der Browserdaten entfernt die Sicherung.",
          "One local backup per account and browser profile. Use a separate passphrase. Unlock again after reloading or switching tools. The backup cannot be recovered without the passphrase. Clearing browser data removes it.",
        )}
      </p>
      <div className="line">
        {!session ? (
          <>
            <label>
              {t("Entwurfs-Passphrase", "Draft passphrase")}
              <input
                type="password"
                autoComplete="new-password"
                value={secret}
                onChange={(e) => enter(e.target.value)}
              />
            </label>
            <button disabled={busy || !secret} onClick={access}>
              {t("Entsperren oder aktivieren", "Unlock or enable")}
            </button>
          </>
        ) : (
          <>
            <button
              disabled={busy}
              onClick={() => {
                unlock(undefined);
                tell(
                  t(
                    "Automatische Sicherung pausiert",
                    "Automatic backup paused",
                  ),
                );
              }}
            >
              {t("Sicherung pausieren", "Pause backup")}
            </button>
            <button disabled={busy} onClick={remove}>
              {t("Lokale Sicherung löschen", "Delete local backup")}
            </button>
          </>
        )}
      </div>
      <div className="line">
        <button
          disabled={busy || (!session && secret.length < 12)}
          onClick={() => transfer()}
        >
          {t("Verschlüsselte Datei speichern", "Save encrypted file")}
        </button>
        {!session && (
          <label>
            {t(
              "Verschlüsselte Datei öffnen (.nkd)",
              "Open encrypted file (.nkd)",
            )}
            <input
              type="file"
              accept=".nkd"
              disabled={busy || !secret}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void transfer(file);
              }}
            />
          </label>
        )}
      </div>
      <span role="status">{message}</span>
    </details>
  );
}
