# NetKit

[![NetKit CI](https://github.com/wm87/netkit/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/wm87/netkit/actions/workflows/check.yml)
[![Node.js](https://img.shields.io/badge/Node.js-24%20%7C%2026-286442)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-336791)](https://www.postgresql.org/docs/18/)
[![UI](https://img.shields.io/badge/UI-DE%20%7C%20EN-6054ea)](#werkzeuge)

**NetKit verbindet Netzwerkberechnung, Adressplanung und einen gemeinsamen IP-Bestand.** Vom ersten CIDR-Block bis zur dokumentierten DHCP-Reservierung bleiben Netz, Standort und VLAN zusammen. Die Oberfläche unterstützt Deutsch und Englisch.

[Schnellstart](#schnellstart) · [Werkzeuge](#werkzeuge) · [Architektur](#architektur) · [Rollen](#rollen) · [Betriebshandbuch](docs/operations.md) · [GitHub Actions](#github-actions) · [Fehlerbehebung](#fehlerbehebung)

## Betriebsmodus wählen

| | Einzelplatz | Team |
|---|---|---|
| Start | `npm start` | `npm run team` |
| Lokaler Einstieg | [127.0.0.1:4173](http://127.0.0.1:4173/) | [127.0.0.1:4180](http://127.0.0.1:4180/) |
| Datenspeicher | IndexedDB des Browserprofils | PostgreSQL, ein gemeinsamer Bestand |
| Anmeldung | Keine | Lokale Konten, Active Directory über LDAPS, OpenID Connect |
| Zusammenarbeit | Versionsprüfung zwischen Tabs | Serverrechte, Versionsprüfung und Live-Aktualisierung |
| Offlinebetrieb | Installierbare PWA nach erstem vollständigem Laden | Serververbindung erforderlich |
| Nachvollziehbarkeit | Lokaler Berechnungsverlauf bis zum Neuladen | Verkettetes Audit-Protokoll und optionales externes Archiv |

> [!IMPORTANT]
> Die beiden Modi haben getrennte Bestände. Der Teamserver übernimmt lokale Daten nur durch einen ausdrücklichen Import. Die Schaltfläche **Einlesen** ersetzt den gesamten Zielbestand nach Validierung und Bestätigung. Vorher sichern.

## Schnellstart

Voraussetzungen sind Git, Node.js 24 oder 26 und npm. Für die automatische Team-Einrichtung wird Docker mit Linux-Containern benötigt. Unter Windows bei gesperrten PowerShell-Skripten `npm.cmd` verwenden. Der Quellcode ist privat und erfordert Leserechte auf das Repository.

```sh
git clone https://github.com/wm87/netkit.git
cd netkit
npm ci
npm run build
```

### Einzelplatz

```sh
npm start
```

[NetKit öffnen](http://127.0.0.1:4173/). Sobald der Service Worker die Dateien geladen hat, erscheint der Offline-Status oder die Installationsoption. Beim Löschen von Websitedaten gehen auch lokale Netze verloren. Unter **IPAM → Sicherung** regelmäßig eine JSON-Datei exportieren.

### Team mit lokaler PostgreSQL-Instanz

```sh
npm run team:init
npm run team
```

1. [NetKit Team öffnen](http://127.0.0.1:4180/) und als `admin` anmelden. Das zufällige Startpasswort steht ausschließlich in der lokalen Datei `.private/netkit-pg-team/admin`.
2. Unter **Team & Konto → Passwort ändern** ein eigenes Passwort setzen. Die Änderung beendet alle Sitzungen dieses Kontos. Die Startdatei wird dabei nicht aktualisiert.
3. Persönliche Konten anlegen, Zugriffsrechte zuweisen und mit einem zweiten Browserprofil prüfen.
4. Zum erneuten Starten nach einem Neustart zuerst `docker start netkit-pg-team`, dann `npm run team` ausführen.

Der Assistent bindet PostgreSQL an `127.0.0.1:15482` und verwendet das benannte Volume `netkit-pg-team`. Er legt Datenbankzugänge und den Audit-Schlüssel unter `.private/` an. Das Verzeichnis ist von Git und dem Docker-Build ausgeschlossen. Die Dateien vor fremdem Zugriff schützen und den Audit-Schlüssel getrennt sichern.

**Für einen gemeinsamen Server** die [Betriebsanleitung](docs/operations.md) verwenden. Sie beschreibt HTTPS, separate Datenbankrollen, AD, SSO, Archivierung, Wiederherstellung und den Deployment-Workflow.

## Beispiel einer Planung

1. Im **Subnetzbaum** das Netz `192.168.10.0/24` teilen und die erste Hälfte mit **+ IPAM** übernehmen.
2. Standort `Berlin`, Netzname `Büro`, VLAN `12` und Gateway `192.168.10.1` speichern.
3. Im **DHCP-Planer** einen Pool von `192.168.10.10` bis `192.168.10.30` anlegen. Den Bereich `192.168.10.14-192.168.10.16` ausschließen.
4. Die Adresse `192.168.10.20` mit einer eindeutigen Unicast-MAC als DHCP-Reservierung speichern. Von 21 Adressen bleiben **17 dynamisch verfügbar**.
5. Die Netzplanung als PDF dokumentieren. Im Teammodus erscheint die Änderung zusätzlich in den geöffneten Bestandsansichten anderer berechtigter Nutzer.

## Werkzeuge

| Bereich | Werkzeuge und Grenzen |
|---|---|
| Adressierung | **IP-Rechner**, **Subnetzplaner**, **VLSM-Rechner**. IPv4 und IPv6 mit BigInt, bis zu 256 Teilnetze ab frei wählbarem Index, VLSM für bis zu 1.024 IPv4-Bedarfswerte. |
| Bereiche | **CIDR-Aggregation**, **Bereich zu CIDR**, **Netzvergleich**. Aggregation von bis zu 2.048 Eingaben derselben Adressfamilie. |
| Konvertierung | **IP-Konverter**, **MAC & EUI-64**, **Bandbreite**. Binär-, Hex-, Dezimal- und Reverse-DNS-Darstellung, Link-Local und Übertragungszeiten. |
| Planung | **Subnetzbaum**, **IPAM**, **VLAN-Planer**, **DHCP-Planer**. Ein IPv4- und ein IPv6-Netz je VLAN und Standort, DHCPv4 mit Ausschlüssen und Reservierungen. |
| Technik | **IPv6-Übergänge**, **MTU & MSS**, **Glasfaser**. NAT64, historische 6to4-Adressen, Tunnel-Overhead und optische Leistungsbudgets. |

**Rechenannahmen**  
IPv4 reserviert bis einschließlich /30 die Netz- und Broadcast-Adresse. /31 setzt eine Punkt-zu-Punkt-Verbindung voraus. IPv6 weist die vollständige Adresszahl aus. Die optische Reichweite berücksichtigt das Leistungsbudget, ohne Dispersion oder Modulgrenzen. Kapselungsprofile verwenden Basisheader. Variable Zusatzbytes separat eingeben.

**Referenzen**  
[IPv4 /31](https://www.rfc-editor.org/rfc/rfc3021.html) · [IPv6-Adressierung](https://www.rfc-editor.org/rfc/rfc4291.html) · [NAT64](https://www.rfc-editor.org/rfc/rfc6052.html) · [6to4](https://www.rfc-editor.org/rfc/rfc7526.html) · [TCP MSS](https://www.rfc-editor.org/rfc/rfc6691.html)

## Architektur

```mermaid
flowchart LR
  UI[React und TypeScript] -->|Einzelplatz| IDB[(IndexedDB)]
  UI -->|HTTPS und JSON| API[Fastify]
  API -->|Transaktion| PG[(PostgreSQL)]
  PG -->|LISTEN / NOTIFY| API
  API -->|Server-Sent Events| UI
  API -->|LDAPS| AD[Active Directory]
  API -->|OIDC| SSO[Identity Provider]
  API -. optional .-> WORM[S3 Object Lock]
```

- **Konsistenz** – Der Server validiert den gesamten Bestand und vergleicht seine Revisions-ID unter einer Zeilensperre. Bei einem Konflikt liefert er HTTP 409. Eingaben sichern, den aktuellen Stand laden und die Änderung erneut prüfen.
- **Live-Aktualisierung** – Nach dem Commit sendet PostgreSQL eine Benachrichtigung. Der Browser erhält einen Aktualisierungsimpuls und lädt die berechtigte Ansicht neu. Beim Bearbeiten pausiert das automatische Nachladen.
- **Datenmodell** – Die Netzplanung liegt als versioniertes JSONB-Dokument vor. Alle Standorte teilen sich eine Revision. Auch unabhängige Änderungen können daher kollidieren. Die Lösung ist für einen gemeinsamen Bestand ausgelegt. Standortnamen sind keine Zugriffsgrenzen.
- **Datenschutz** – Berechnungen und Berichtserstellung laufen im Browser. Bestandsdaten und Kontoverwaltung verwenden im Teammodus die Server-API. Sicherungen, Berichte und Audit-Details können vertrauliche Infrastrukturdaten enthalten.
- **Einsatzgrenze** – NetKit plant Konfigurationen. Es liest keine aktiven DHCP-Leases aus und ändert keine Netzwerkgeräte.

## Rollen

Ausgangsrechte nach der ersten Migration. Administratoren können die ersten drei Rechte für die übrigen Rollen ändern. Das Verwaltungsrecht bleibt der Administratorrolle vorbehalten.

| Rolle | Bestand lesen und exportieren | Bestand schreiben und ersetzen | Audit lesen und prüfen | Konten und Rechte verwalten |
|---|:---:|:---:|:---:|:---:|
| viewer | ✓ | – | – | – |
| editor | ✓ | ✓ | – | – |
| auditor | ✓ | – | ✓ | – |
| admin | ✓ | ✓ | ✓ | ✓ |

Audit-Details enthalten historische Netzdaten. Das Prüfungsrecht entsprechend restriktiv vergeben. Geänderte Konten und Rollen verlieren ihre bisherigen Sitzungen. Änderungen an externen Gruppen werden bei erneuter Anmeldung übernommen. Die maximale Sitzungsdauer beträgt eine Stunde.

## GitHub Actions

[CI-Läufe](https://github.com/wm87/netkit/actions/workflows/check.yml) · [Manuelles Deployment](https://github.com/wm87/netkit/actions/workflows/deploy.yml)

Bei Push und Pull Request starten Jobs für Windows, macOS und Linux. Linux startet zusätzlich einen temporären PostgreSQL-Dienst, den echten Teamserver und zwei getrennte Browserprofile. Das Build-Artefakt steht bei erfolgreichem Linux-Job 14 Tage zum Download bereit.

Der CI-Server endet mit dem Job. Für den Dauerbetrieb installiert der manuelle Workflow das geprüfte Image auf einem separat bereitgestellten Linux-Host mit eigenem Runner. Details und Voraussetzungen stehen im [Deployment-Kapitel](docs/operations.md#deployment).

## Entwicklung und Qualität

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver mit Hot Reload |
| `npm run lint` | ESLint ohne tolerierte Warnungen |
| `npm test` | Fachlogik, IPv4/IPv6-Grenzen, Planung und Validierung |
| `npm run team:types` | Strikte TypeScript-Prüfung für den Server |
| `npm run build` | Frontend, PWA, Icons und Offline-Cache erzeugen |
| `npm run check` | Lint, Typprüfung, Rechentests, Build und Browser-Tests |
| `npm run team:test` | Integrationstest mit separater PostgreSQL-Testinstanz |
| `npm run team:verify` | Audit-Kette und konfiguriertes Archiv prüfen |

Windows verwendet für die Browser-Tests Edge. Unter Linux und macOS vorab `npx playwright install chromium` ausführen. Für lokale Teamtests die [separate Testinstanz](docs/operations.md#integrationstests) einrichten. Tests erzeugen Konten und Daten.

## Fehlerbehebung

| Symptom | Erste Prüfung |
|---|---|
| Nach dem Wechsel ist der Bestand leer | Modus, Protokoll, Host, Port und Browserprofil vergleichen. Bei Bedarf Sicherung importieren. |
| Verbindung zum Teamserver scheitert | `/health`, Docker-Status, TLS-Vertrauen und `PUBLIC_ORIGIN` prüfen. |
| Anmeldung über AD oder SSO scheitert | Zulässige Gruppen, exakten Claim, UPN, Redirect-URI und Zertifikatskette prüfen. |
| Änderungen erscheinen verzögert | Geöffnete Eingabemaske schließen und SSE-Pufferung am Reverse Proxy deaktivieren. |
| Audit-Prüfung schlägt fehl | Schreibzugriffe pausieren, Datenbestand und Protokolle sichern. Schlüssel und externen Prüfstand vergleichen. |

Fehlerberichte sollten Betriebssystem, Node-Version, Commit, Reproduktionsschritte und anonymisierte Beispieldaten enthalten. Keine Zugangsdaten, echten Sicherungen oder internen Netzpläne in Issues hochladen.
