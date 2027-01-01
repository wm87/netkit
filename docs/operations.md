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


## Umstellung auf einzelne Netzdatensätze

1. Plane ein Wartungsfenster. Stoppe Teamserver, Sync-Dienst und alle übrigen Schreibzugriffe. Sichere die ganze Datenbank und den getrennt aufbewahrten Audit-Schlüssel. Prüfe die Wiederherstellung in einer isolierten Datenbank.
2. Führe die reguläre Migration mit der Eigentümerkonfiguration aus. Sie validiert den alten Plan, schreibt die Netze samt Geräten und Pools in Blöcken von 500 Zeilen und prüft das Ergebnis in derselben Transaktion. Erst nach dem Vergleich wird das bisherige Planfeld geleert und gegen alte Schreibzugriffe gesperrt. Die Revisions-ID bleibt bestehen. Ein Abbruch setzt die Transaktion zurück.
3. Der einmalige Vergleich benötigt Platz für das bisherige Dokument und die neuen Zeilen. Prüfe den freien Speicher vorab. Nach dem Wechsel enthält `nk.networks` die Einzelnetze und `nk.inventory` die Revision. Die Wiederholung der Migration importiert bereits umgestellte Netze nicht erneut.
4. Prüfe mit `SELECT count(*) FROM nk.networks;` die Anzahl der Netze. Prüfe Berechtigungen und Stichproben je Mandant, danach den vollständigen Audit-Verlauf. Starte die neue Version und den Sync-Dienst erst mit erfolgreich migrierter Datenbank.
5. Für einen Rückwechsel zu einer älteren Anwendung alle Prozesse erneut anhalten, den aktuellen Stand sichern und als Datenbankeigentümer `psql -X -v ON_ERROR_STOP=1 -d netkit -f server/legacy-inventory.sql` ausführen. Das Skript rekonstruiert das alte Dokument in einer Transaktion und gleicht die Anzahl vor dem Entfernen der migrierten Einzelzeilen ab. Dies setzt voraus, dass der Bestand noch als einzelnes JSONB-Dokument in die alte Version passt. Erst danach die alte Anwendung starten. Ein reiner Image-Rollback nach der Schemaumstellung reicht nicht.

Bei eigener Installation steuert `NETKIT_PLAN_BYTES` das maximale Volumen einer Schreibanfrage. Das getrennte `NETKIT_INVENTORY_BYTES` begrenzt bei Bedarf die Summe der JSONB-Textgrößen mit einem Zuschlag für die Hülle. Der Wert 0 oder eine fehlende Variable deaktiviert diese zusätzliche Gesamtgrenze. Wähle eine Grenze passend zu Arbeitsspeicher, Datenträger, Reverse-Proxy und Sicherungsverfahren. Setze denselben Wert in der Konfiguration des Sync-Diensts. Die öffentliche Sandbox verwendet ein festes Budget von 8 MiB. Serverseitige Pagination begrenzt die übertragene Datenmenge. Vollständige Sicherungen, Synchronisierung und die Bearbeitung ganzer Pläne benötigen weiterhin Speicher.

## Lokale PostgreSQL-Replikation

Die optionale Compose-Umgebung erzeugt eine **neue** Datenbank und einen asynchronen, nur lesbaren Standby auf demselben Docker-Host. Sie ändert keine vorhandene NetKit-Datenbank. Sie eignet sich für private Tests mit Linux-Containern unter Docker und Compose v2. Server und Standby verwenden je ein eigenes Volume. Die Host-Ports 15497 und 15498 sind nur an 127.0.0.1 gebunden.

```sh
npm ci
npm run build
npm run replica:init
npm run replica:status
node --env-file=.private/replica-runtime.env server/start.ts
```

Öffne anschließend [die lokale Team-App](http://127.0.0.1:4180). Die Ersteinrichtung erzeugt unabhängige Zufallswerte. Das Passwort für `admin` steht lokal als `NK_ADMIN` in `.private/netkit-replica.env`. Diese Datei enthält privilegierte Zugangsdaten. Schütze sie mit Betriebssystemrechten, sichere sie außerhalb des Projekts und gib sie niemals weiter. Der Teamprozess erhält nur `.private/replica-runtime.env`. Für die spätere Verwaltung die vorhandenen Dateien beibehalten.

```sh
docker compose --env-file .private/netkit-replica.env -f compose.replica.yml stop
docker compose --env-file .private/netkit-replica.env -f compose.replica.yml up -d --wait
npm run replica:status
```

Der Status prüft den Streaming-Zustand und wartet auf die Übernahme eines konkret gemessenen WAL-Standes. Der separate Befehl `npm run replica:test` verwendet ein zufällig benanntes Compose-Projekt und eigene Test-Volumes. Er importiert Beispieldaten und prüft, dass der Standby identische Netze liefert und Schreibzugriffe ablehnt.

Der Standby ersetzt keine Sicherung. Asynchrone Replikation kann hinterherhinken und überträgt auch versehentlich gelöschte Daten. Beide Container teilen die Ausfallrisiken eines Hosts. Es gibt keine automatische Beförderung und keinen automatischen Wechsel des schreibenden Servers. Vor einer manuellen Übernahme muss der alte Primärserver zuverlässig vom Schreibverkehr getrennt sein. Bei einer durch WAL-Verlust unterbrochenen Replikation ist eine neue Basissicherung erforderlich. Die lokalen Zugangsdaten und Netzwerkregeln sind für eine isolierte Testumgebung gedacht. Für getrennte Hosts müssen Transport, Zertifikate, Zugriffsschutz, Ausfallüberwachung und Wiederherstellung separat betrieben werden. [PostgreSQL 18 beschreibt die Einrichtung und Grenzen von Streaming Replication](https://www.postgresql.org/docs/18/warm-standby.html). [Die Basissicherung erstellt pg_basebackup](https://www.postgresql.org/docs/18/app-pgbasebackup.html).

### Synchroner Betrieb und Übernahmetest

Im bestehenden lokalen Compose-Paar prüft `npm run replica:sync` die Streaming-Verbindung und setzt auf dem Primärserver dauerhaft `synchronous_standby_names`. Mit der Standardeinstellung `synchronous_commit=on` wartet eine Bestätigung auf das Schreiben des WAL auf dem Standby. Client-Einstellungen können die Zusage verändern. Prüfe `npm run replica:status` auf `sync`. Fehlt der Standby, können Schreibvorgänge blockieren. Stelle zuerst die Verbindung wieder her. Nur bei bewusster Inkaufnahme möglicher Datenverluste beim nächsten Ausfall mit `npm run replica:async` am erreichbaren Primärserver auf asynchronen Betrieb zurückschalten. Das funktioniert auch bei gestopptem Standby. Nach einem Timeout vor einem erneuten Schreibversuch den tatsächlichen Bestand prüfen.

`npm run replica:test` nutzt ausschließlich ein eigenes temporäres Projekt. Die Testverbindung wartet mit `remote_apply` auf Wiedergabe. Anschließend stoppt und entfernt der Test den Primärcontainer, prüft dessen Abwesenheit, befördert den Standby und prüft Daten und Schreibzugriff. Das ist eine geplante Übernahme im Test. Bei einem echten Netzwerkausfall fehlt dem Einzelhost eine unabhängige Instanz, die den alten Schreiber sicher ausschließt. [Synchrone Replikation](https://www.postgresql.org/docs/18/warm-standby.html) und [Übernahme bei Ausfall](https://www.postgresql.org/docs/18/warm-standby-failover.html).

### NDJSON-Import

Nur für Betreiber mit direktem Zugriff auf die Team-Datenbank und den Audit-Schlüssel. Die CLI nutzt die lokale Team-Konfiguration und kann mandantenübergreifend neue Netze hinzufügen. Keine fremden Dateien ungeprüft übernehmen. Dateirechte beschränken, vorab sichern und ein Wartungsfenster wählen. Die Datei enthält Geräte und Pools im Klartext.

1. Im Netzverzeichnis **Alle Treffer als NDJSON** wählen oder eine UTF-8-Datei mit einem vollständigen Netzobjekt je Zeile erstellen. LF und CRLF sind zulässig. Keine Leerzeilen, kein umschließendes Array. Die Netz-ID muss neu sein. Bei einem erneuten Import in dieselbe Datenbank führt eine vorhandene ID zum Abbruch.
2. Mit `npm run team:import -- netze.ndjson` prüfen. Bis zu 100 Netze je Block, früherer Wechsel ab rund einer Million Zeichen. Gegen bereits vorhandene und zuvor eingelesene Netze gelten die IPAM-Prüfungen. Auch die Probe sperrt die Bestandsrevision für die Dauer der Transaktion. Sie schreibt temporär und rollt zurück. Sequenznummern können Lücken bekommen. Große Aufträge erfordern entsprechend freien Speicher für Daten und WAL.
3. Mit `npm run team:import -- netze.ndjson --apply` erneut prüfen und gemeinsam übernehmen. Alle eingelesenen Netze erhalten `pending`. Vorhandene Netze werden nicht ersetzt. Pro Block wird ein Audit-Eintrag geschrieben. Bei Erfolg gibt es eine neue Revision, einen Abschluss im Audit und eine Benachrichtigung für die Clients. Bei Fehlern vor dem Commit bleiben Bestand, Revision, Historie und Audit unverändert. Bei einem Verbindungsabbruch während des Commits zuerst die Revision und das Audit prüfen.
4. Übernommene Netze fachlich prüfen und freigeben. `npm run team:verify` kontrolliert die Audit-Kette. Die Datei überträgt keine Benutzer, Passwörter oder Freigaben.
