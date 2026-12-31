# NetKit Team betreiben

> [!IMPORTANT]
> Die [NetKit-Lizenz](../LICENSE) gestattet ausschließlich private, nichtkommerzielle Tests. Die folgenden technischen Anleitungen setzen eine entsprechende Testumgebung oder eine gesonderte schriftliche Erlaubnis voraus.

[Zurück zur README](../README.md) · [Identität](#identität) · [Audit](#audit) · [Wiederherstellung](#wiederherstellung) · [Deployment](#deployment) · [Integrationstests](#integrationstests)

## Vor der Freigabe

- Für den Teamserver einen eigenen Ursprung wie `https://netkit.example.org` reservieren. Keine bestehende Offline-PWA unter demselben Ursprung betreiben.
- Einen dedizierten PostgreSQL-Cluster mit unabhängiger Sicherung, einen TLS-Reverse-Proxy und eine Zeitquelle für alle Systeme einrichten.
- Den Dienst unter einem eigenen unprivilegierten Systemkonto starten. Geheimnisse außerhalb von Repository, Webroot, Container-Image und Workflow-Protokollen verwalten.
- Der Standort ist ein Planungsmerkmal. Konten ohne Verwaltungsrecht sehen nur Standorte ihres Mandanten und ihrer VRF. Administratoren verwalten alle Kontexte. Die API filtert den Bestand serverseitig. Revision, Audit-Kette und Benachrichtigungskanal werden instanzweit geteilt. Für organisatorisch getrennte Mandanten jeweils eigene Datenbanken, Instanzen, Schlüssel und Archiv-Buckets vorsehen.
- Vor der Übernahme produktiver Daten Anmeldeverfahren, Kontosperrung, parallele Bearbeitung, Archivprüfung und Wiederherstellung mit Testdaten abnehmen.

Vor einem Upgrade den Server stoppen, PostgreSQL sichern und die Migration mit den bisherigen Zugangsdaten erneut ausführen. Erst danach die Benutzerzuordnungen prüfen. Für [externe Schnittstellen](connectors.md) einen eigenen Worker einrichten.

## Installation

### Windows, Linux und Unix

Der native Einstiegspunkt ist `node server/start.ts`. Die Anwendung verwendet keine betriebssystemspezifischen Shellbefehle. Node.js 24 oder 26 und die jeweiligen nativen Build-Abhängigkeiten müssen auf dem Zielsystem verfügbar sein. Die CI deckt Windows, Linux und macOS ab. Andere Unix-Varianten separat qualifizieren. Für Plattformen ohne unterstützte Build-Binärdateien den fertigen Ordner `dist/` aus dem CI-Artefakt übernehmen und nur Laufzeitpakete installieren.

| Umgebung | Betrieb |
|---|---|
| Windows | Unter einem eingeschränkten Dienstkonto mit einem freigegebenen Node-Dienstwrapper starten. NTFS-Berechtigungen auf das Dienstkonto und die zuständigen Administratoren beschränken. |
| Linux | Node unter systemd oder das Docker-Image hinter einem TLS-Proxy betreiben. Beispiel in [netkit.service](netkit.service). |
| Unix und macOS | Node über den lokalen Dienstmanager starten, Arbeitsverzeichnis auf den Release-Ordner setzen, Umgebungsvariablen sicher bereitstellen und automatischen Neustart aktivieren. |

Aus dem Checkout mit `npm ci` und `npm run build` bauen. Bei Nutzung des CI-Artefakts im entpackten Verzeichnis `npm ci --omit=dev --ignore-scripts` ausführen. Die Laufzeit benötigt `package.json`, `node_modules/`, `dist/`, `server/` und die gemeinsam genutzten TypeScript-Dateien in `src/`.

### Datenbank initialisieren

Eine leere Datenbank `netkit` mit einem separaten Eigentümer bereitstellen. Die Migration benötigt Schema- und Rollenrechte. Die Rolle `netkit_runtime` ist clusterweit. In einem geteilten Cluster vorab sicherstellen, dass sie keinem anderen Zweck dient und keine Rollen mit weitergehenden Rechten erbt. Der Assistent für den Arbeitsplatz verwendet einen eigenen Container.

| Variable der Migration | Bedeutung |
|---|---|
| `OWNER_URL` | PostgreSQL-URL des Eigentümers für Migrationen |
| `RUNTIME_PASSWORD` | 32–128 Zeichen aus Buchstaben, Ziffern, Bindestrich und Unterstrich für die neu anzulegende Rolle |
| `INITIAL_ADMIN_PASSWORD` | Initiales Passwort für `admin`, mindestens 16 Zeichen |
| `AUDIT_KEY` | Derselbe Schlüssel wie im laufenden Dienst |
| `NETKIT_PG_CA` | Optionaler Pfad zur PEM-Datei für eine private Zertifizierungsstelle |

Für jedes Geheimnis einen separaten Zufallswert verwenden. Eine mögliche Erzeugung für einen einzelnen Wert ist `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Nur in einem geschützten Terminal ausführen.

```sh
node --env-file=/etc/netkit/migrate.env server/migrate.ts
node --env-file=/etc/netkit/team.env server/start.ts
```

Die Migration legt Schema, Tabellen, Standardrollen und das erste Administratorkonto an. Beim Wiederholen bleiben vorhandene Passwörter und angepasste Rechte erhalten. Die Migrationsdatei enthält privilegierte Zugangsdaten. Sie darf dem regulären Anwendungsprozess nicht zugänglich sein. Nach einer Änderung des Datenbankpassworts auch `DATABASE_URL` aktualisieren.

### Laufzeitkonfiguration

| Variable | Wert und Wirkung |
|---|---|
| `DATABASE_URL` | `postgres://netkit_runtime:<Passwort>@db.example.org:5432/netkit`. Keine Query-Parameter. Außerhalb von Loopback wird TLS mit Zertifikatsprüfung verwendet. |
| `PUBLIC_ORIGIN` | Exakte öffentliche URL ohne abschließenden Schrägstrich. HTTP nur für localhost oder 127.0.0.1 mit Port. |
| `NETKIT_BIND` | Standard `127.0.0.1`. Im Container `0.0.0.0` hinter dem Proxy. |
| `PORT` | Interner TCP-Port, im Beispiel 4180 |
| `TRUSTED_PROXY` | Nur die tatsächliche Proxy-IP oder das dedizierte Proxy-Netz freigeben. Ohne Eintrag ignoriert Fastify weitergeleitete Clientadressen. |
| `AUDIT_KEY` | Geheimer HMAC-Schlüssel mit mindestens 40 Zeichen. Getrennt von der Datenbank sichern und bei jeder Instanz identisch konfigurieren. |
| `NETKIT_PG_CA` | Optionale PEM-Datei für PostgreSQL. Bei privaten Zertifikaten im Container auch den Dateipfad einbinden. |
| `LOCAL_LOGIN` | Mit `off` lokale Anmeldung abschalten. Vorher SSO-Administration und Notfallzugang prüfen. |

Der Proxy muss den externen Host einschließlich eines etwaigen Nichtstandardports weitergeben. Er muss vom Client gelieferte Weiterleitungsheader zurücksetzen. Für `/api/events` HTTP-Streaming ohne Pufferung zulassen. API-Antworten nicht zwischenspeichern, keine Anfragekörper oder OIDC-Callback-Parameter loggen. Die Anwendung akzeptiert maximal 20.000.000 Byte pro Request einschließlich JSON-Hülle. Zugriff auf den internen Port auf den Proxy beschränken.

**Betriebsprüfung** – `GET /health` prüft die Datenbankverbindung und die Bestandstabelle. Eine erfolgreiche Antwort enthält `{"ready":true}`. Der Check bestätigt weder die Funktionsfähigkeit des Identitätsanbieters noch des externen Archivs. Auch Datenbanklatenz, fehlgeschlagene Anmeldungen, Verbindungsabbrüche und Archiv-Rückstand überwachen.

## Identität

### OpenID Connect

Beim Anbieter einen vertraulichen Webclient mit Authorization Code Flow, PKCE S256 und exakter Rücksprungadresse `https://netkit.example.org/api/callback` anlegen. Die Gruppen oder App-Rollen müssen im signierten ID-Token vorliegen. Für Microsoft Entra ID einen mandantenspezifischen Issuer verwenden. Beispiel für eine Rollenabbildung in einer dotenv-Datei:

```dotenv
OIDC_ISSUER=https://login.microsoftonline.com/<tenant-id>/v2.0
OIDC_CLIENT_ID=<application-id>
OIDC_SECRET=<client-secret>
OIDC_SCOPE=openid profile
OIDC_GROUP_CLAIM=roles
OIDC_GROUPS={"NetKit.Read":"viewer","NetKit.Edit":"editor","NetKit.Audit":"auditor","NetKit.Admin":"admin"}
```

Anmeldung über `/api/oidc`. Der Server speichert State, Nonce und PKCE-Verifier bis zu fünf Minuten und verbraucht sie beim Callback einmalig. Die Identität wird aus Issuer und Subject gebildet. Keine automatische Kontoverknüpfung über E-Mail. Fehlende Gruppen oder ein ausgelagerter Gruppen-Claim ohne konkrete Zuordnungen führen zur Ablehnung. MFA und Zugriffsrichtlinien beim Anbieter konfigurieren. Die Abmeldung beendet die NetKit-Sitzung, die IdP-Sitzung kann aktiv bleiben.

### Active Directory über LDAPS

```dotenv
AD_URL=ldaps://dc01.example.org:636
AD_DOMAIN=example.org
AD_BASE=DC=example,DC=org
AD_CA=/etc/netkit/ad-ca.pem
AD_GROUPS={"CN=NetKit-Readers,OU=Groups,DC=example,DC=org":"viewer","CN=NetKit-Admins,OU=Groups,DC=example,DC=org":"admin"}
```

Den kurzen Anmeldenamen verwenden. Der direkte Bind setzt voraus, dass der Benutzerprinzipalname aus `sAMAccountName@AD_DOMAIN` besteht. Der Benutzer muss seinen eigenen Eintrag einschließlich `objectGUID` und `memberOf` lesen dürfen. Der Server vergleicht direkte Gruppen-DNs exakt. Verschachtelte Gruppen und alternative UPN-Suffixe über einen entsprechend konfigurierten OIDC-Anbieter abbilden. Für öffentliche Zugänge mit MFA-Anforderung den direkten Passwortweg deaktiviert lassen.

**Rollenzuordnung** – Bei mehreren Treffern gilt die Reihenfolge admin, editor, auditor, viewer. Ohne Treffer gibt es keinen Zugriff. Die Option **Rolle fixieren** erhält die manuelle Rollenzuweisung bei der nächsten externen Anmeldung. Eine gültige externe Gruppenzuordnung bleibt erforderlich. Bei sofortigem Entzug das Konto zusätzlich in NetKit sperren. Die serverseitige Sitzung endet spätestens nach einer Stunde. Die aktive Benutzeroberfläche erkennt einen Entzug über die nächste Anfrage oder die periodische Sitzungsprüfung.

## Audit

Der Server schreibt Konten-, Rollen-, Anmelde- und Bestandsereignisse nach `nk.audit`. Bestandsänderungen und Protokolleintrag werden gemeinsam bestätigt oder zurückgerollt. Jedes Ereignis enthält Sequenz, vorherige Signatur, Zeitpunkt, Akteur, Aktion und Details. HMAC-SHA-256 schützt die Kette mit einem separaten Schlüssel. Die Datenbankrolle kann Einträge lesen und anfügen. Zusätzlich blockiert ein Trigger Änderung, Löschung und Trunkierung.

**Geltungsbereich** – Das Protokoll erfasst fachliche Änderungen über die API. Es ist kein vollständiges Zugriffsprotokoll für jede Leseoperation, lokale Berechnung oder clientseitige Exportdatei. Datenbankadministratoren und Personen mit Zugriff auf Schlüssel und Infrastruktur bleiben Teil des Vertrauensmodells. Ein gültiger lokaler Kettenkopf allein weist das Abschneiden des jüngsten Abschnitts nicht nach.

### Externes Archiv

Für unabhängig aufbewahrte Nachweise einen eigenen versionierten S3-Bucket mit Object Lock und getrennten Verwaltungsrechten vorbereiten. Die Frist vor dem ersten Schreibzugriff freigeben lassen. Der Dienst fordert **COMPLIANCE** an. Eine unpassende Frist kann erhebliche Folgen für Löschung und Kosten haben.

| Variable | Bedeutung |
|---|---|
| `AWS_REGION` | Region des dedizierten Archivs |
| `AUDIT_BUCKET` | Bucket mit aktiviertem Object Lock |
| `AUDIT_RETENTION_DAYS` | Positive ganze Zahl gemäß freigegebener Aufbewahrungsregel |

Der AWS-Client verwendet die Standardkette für Anmeldeinformationen. Kurzlebige Workload-Rollen bevorzugen. Nur erforderliche Rechte für Schreiben, Retention, Lesen der Versionen und Auflisten des Präfixes `netkit/v1/` erteilen. Lösch- und Bucket-Verwaltungsrechte trennen. Die Anwendung bearbeitet alle zehn Sekunden bis zu 100 offene Einträge und vergleicht den archivierten Inhalt vor der Bestätigung. Bei Ausfall bleibt der Eintrag lokal offen. Der Betrieb blockiert Schreibvorgänge bei einem Archivausfall nicht. Rückstand überwachen und eine verbindliche Eskalationsregel definieren.

- In **Team & Konto → Audit** Ereignisse, lokalen Kettenkopf und Archiv-Rückstand prüfen.
- Vor einer externen Gesamtprüfung Schreibzugriffe pausieren und Rückstand auf null bringen.
- `npm run team:verify` mit der Laufzeitumgebung ausführen. Bei konfiguriertem Archiv werden Objektversion, Inhalt, aktive Aufbewahrung und ein möglicher Vorsprung des Archivs geprüft.
- Kettenkopf und Prüfergebnis in einem getrennten Kontrollsystem ablegen. Bei Abweichungen Zugriffe begrenzen und Beweise erhalten. Den Schlüssel nicht ohne geplante Migration ersetzen. Der aktuelle Prüfer verwendet einen Schlüssel für die gesamte Historie.

Diese technischen Kontrollen ersetzen keine organisatorische Abnahme oder Zertifizierung der Revisionssicherheit. Aufbewahrung, Datenschutz, Trennung von Zuständigkeiten und unabhängige Kontrollen müssen für den konkreten Betrieb festgelegt werden.

## Wiederherstellung

Die JSON-Sicherung unter IPAM enthält Netze, Geräte und Pools. Für eine vollständige Wiederherstellung sind auch Konten, Rechte, Audit-Kette, Archivverweise und der separate Audit-Schlüssel notwendig.

1. Regelmäßig eine konsistente PostgreSQL-Sicherung und bei Bedarf kontinuierliche WAL-Archivierung einrichten. Beispiel für eine logische Sicherung mit einem vorher eingerichteten PostgreSQL-Serviceprofil:
   ```sh
   pg_dump --dbname=service=netkit_backup --format=custom --file=netkit.dump
   pg_restore --list netkit.dump
   ```
2. Wiederherstellung in einer isolierten, leeren Datenbank mit den erforderlichen Rollen testen. Das Ziel vorab kontrollieren. Für den Test keine produktiven Archiv-Schreibrechte bereitstellen.
   ```sh
   pg_restore --dbname=service=netkit_restore --exit-on-error --single-transaction netkit.dump
   ```
3. Vor Freigabe gespeicherte Sitzungen und offene Anmeldevorgänge in der wiederhergestellten Instanz ungültig machen. Audit-Schlüssel aus dem getrennten Tresor bereitstellen. Die Kette mit dem dokumentierten Kopf und gegebenenfalls dem Archiv abgleichen.
4. Bei einem Vorsprung des Archivs zunächst den fehlenden Datenbankstand rekonstruieren. Keine neuen Ereignisse unter bereits vorhandenen Sequenzen erzeugen.
5. Leserechte, Schreibrechte, Konflikterkennung, Live-Übertragung und Archiv-Rückstand prüfen. Wiederherstellungszeit und Datenverlust gegen die vereinbarten Ziele messen.

## Deployment

Der GitHub-Workflow [Deploy NetKit](../.github/workflows/deploy.yml) wird manuell auf `main` gestartet. Er setzt einen erfolgreichen Push-Lauf der CI für denselben Commit voraus. Für den vorgesehenen Betrieb werden benötigt:

- Eigener Linux-Runner mit Labels `self-hosted`, `linux` und `netkit-production`, Docker, GitHub CLI und curl. Den Runner ausschließlich vertrauenswürdigen Deployment-Jobs zuordnen.
- GitHub-Umgebung `production` mit Freigaberegeln und Variable `NETKIT_HOST` für den öffentlichen Host einschließlich eines etwaigen Ports, ohne URL-Schema.
- Auf dem Runner-Host die beiden geschützten Dateien `/etc/netkit/migrate.env` und `/etc/netkit/team.env`. Docker liest diese über `--env-file`. Werte ohne umschließende Shell-Anführungszeichen eintragen. Private CA-Dateien erfordern zusätzliche schreibgeschützte Mounts oder ein angepasstes Vertrauenspaket.
- Erreichbare PostgreSQL-Datenbank mit gültigem TLS-Zertifikat sowie Reverse Proxy vor `127.0.0.1:4180`. Der Workflow stellt keine Cloud-Ressourcen bereit.

Der Workflow baut das Image aus dem freigegebenen Commit, führt die Migration aus, wechselt den Anwendungscontainer und prüft die Bereitschaft. Scheitert der Start oder der HTTP-Check, wird der vorherige Anwendungscontainer wieder gestartet, sofern vorhanden. Die Datenbankmigration wird dabei nicht rückgängig gemacht. Vor Updates Rückwärtskompatibilität und Wiederherstellungsplan prüfen. Der Wechsel auf einem Einzelhost verursacht eine kurze Unterbrechung.

## Integrationstests

Die Testumgebung verwendet eine separate Datenbank. Niemals eine produktive Datenbank als Testziel verwenden.

**PowerShell**

```powershell
$env:NETKIT_INSTANCE = 'test'
$env:NETKIT_DB_PORT = '15483'
npm.cmd run team:init
Remove-Item Env:NETKIT_INSTANCE, Env:NETKIT_DB_PORT
npm.cmd run team:test
```

**Linux und macOS**

```sh
NETKIT_INSTANCE=test NETKIT_DB_PORT=15483 npm run team:init
npm run team:test
```

Vorher `npm run build` ausführen. Der Test verwendet zwei Browserkontexte sowie die echte PostgreSQL-API. Er prüft Konflikte, verweigerte Zugriffe, Synchronisierung, Sitzungsentzug und den Datenbankschutz für das Audit. In der CI wird stattdessen eine temporäre Datenbank `netkit_test` in einem Service-Container initialisiert.

## Primärquellen

[GitHub Actions mit PostgreSQL](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers) · [GitHub Hosted Runners](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners) · [PostgreSQL NOTIFY](https://www.postgresql.org/docs/current/sql-notify.html) · [Microsoft OpenID Connect](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc) · [S3 Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)
