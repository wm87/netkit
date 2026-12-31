# Team-Demo betreiben

Die [lokale Anleitung](../README.md#mehrbenutzer-demo) benötigt weder GitHub-Zugang noch eine vorhandene Datenbank. Die Lizenz erlaubt ausschließlich private, nichtkommerzielle Tests. Alle Teilnehmer teilen einen Bestand und können auch die Administratorrolle wählen. Keine echten Daten, Kennwörter, Verzeichnisdienste oder produktiven Netze anbinden.

## Daten und Lebenszyklus

```mermaid
flowchart LR
  A[Browserprofile] -->|HTTP auf Loopback 4191| B[Fastify und React]
  B -->|Transaktionen| C[(PostgreSQL 18 im tmpfs)]
  C -->|LISTEN und NOTIFY| B
  B -->|Server-Sent Events| A
  D[Reset-Timer] -->|Sitzungen trennen und Datenbank neu anlegen| C
```

Der Container startet als Benutzer postgres mit schreibgeschütztem Root-Dateisystem. Nur Port 4191 ist am Host auf 127.0.0.1 veröffentlicht. PostgreSQL lauscht im Container auf Loopback. Die Anwendung arbeitet mit einer separaten Datenbankrolle. Der Demo-Einstiegspunkt erstellt die Datenbank selbst und akzeptiert keine externe DATABASE_URL.

Der gemeinsame Countdown beginnt nach dem Einspielen der Daten. Beim Ablauf schließt der Prozess die Verbindungen, verwirft die jeweilige Demo-Datenbank und legt eine neue mit eigenem Audit-Schlüssel an. Kurzzeitig ist der Server nicht erreichbar. Die Oberfläche kehrt zur Rollenwahl zurück. Ein Neustart verwirft den Stand ebenfalls. Das Audit ist nur innerhalb eines Durchlaufs einsehbar. Heruntergeladene Dateien auf den Endgeräten bleiben erhalten.

Die Demo erlaubt maximal 24 Konten einschließlich der Startkonten und begrenzt Plananfragen und den gespeicherten Plan auf 8 MiB. Übrige API-Anfragen haben ein Limit von 256.000 Byte. Die Historie wächst separat bis zum Demo-Reset. Große Importe können deshalb scheitern. Die Konfiguration des normalen Teamservers ist unabhängig.

## Automatisierter Test

Der Job team-demo-check baut das Container-Image und prüft mit vier Browserprofilen die Berechtigungen, Live-Synchronisation, den Schutz der Startkonten und einen vollständigen Reset. Für einen lokalen Testlauf die laufende Demo vorher beenden. Dabei gehen alle aktuellen Teständerungen verloren. Nach npm ci benötigt Playwright unter Windows Edge und unter Linux oder macOS Chromium.

```sh
NETKIT_DEMO_RESET=45 docker compose -f compose.demo.yml up --build --wait
node scripts/team-demo.js
docker compose -f compose.demo.yml down -v
docker compose -f compose.demo.yml up -d --wait
```

In PowerShell vor dem ersten Compose-Aufruf `$env:NETKIT_DEMO_RESET='45'` setzen und vor dem letzten Aufruf mit `Remove-Item Env:NETKIT_DEMO_RESET` entfernen. Der Standard beträgt 1800 Sekunden.

## Hostless Free

Die [öffentliche Team-Demo](https://wm87-netkit-team.hostless.app/) verwendet eine Instanz mit 0,3 vCPU und 512 MiB RAM. Der Free-Tarif sieht [keinen Ruhezustand bei Inaktivität](https://hostless.cloud/) vor. Ein Reset, ein Neustart oder eine Störung kann die Erreichbarkeit kurz unterbrechen. Alle Besucher teilen sich die vier Testkonten und dieselbe flüchtige Datenbank.

| Einstellung | Wert |
|---|---|
| Quelle | GitHub · `wm87/netkit` · Branch `main` |
| Build | Docker · `Dockerfile` im Projektstamm · `NETKIT_TARGET=team-demo` |
| Laufzeit | `PUBLIC_ORIGIN=https://wm87-netkit-team.hostless.app` ohne abschließenden Schrägstrich |
| Port | Hostless setzt `PORT` automatisch |
| Instanzen | Eine, ohne zusätzliches Laufwerk oder externe Datenbank |
| Reset | Alle 1800 Sekunden ab Initialisierung und bei jedem Neustart |

### Freigabe und automatischer Rollback

In Hostless bleibt **Auto-deploy on push** ausgeschaltet. Auf GitHub ist das Environment `hostless-team` ausschließlich für den Branch `main` freigegeben. Das Secret `HOSTLESS_TOKEN` braucht im zugehörigen Projekt nur `deployments:read` und `deployments:write`. Den Schlüssel vor Ablauf ersetzen und den alten Schlüssel anschließend widerrufen. Den Wert niemals ins Repository oder in Logs schreiben.

1. Bei Push oder manuellem Start auf `main` wartet `deploy-hostless` auf `platform` (Windows), `verify` (Linux mit Browser und PostgreSQL) und `team-demo-check` (Docker). Fehler dieser Jobs lassen den laufenden Stand unangetastet. Die macOS-Prüfung läuft separat ohne Einfluss auf die Freigabe. Ein neuer Push bricht einen laufenden Release auf main nicht ab. Bei mehreren wartenden Läufen hat der neueste Stand Vorrang.
2. Der Job bestimmt den letzten erfolgreichen Commit aus der GitHub-Deploymenthistorie des Environments. Für die Ersteinrichtung gilt der geprüfte Stand `354f863`. Vor dem Wechsel müssen die laufende Version und der Rückfallpunkt übereinstimmen. Bei einer Abweichung oder einem veralteten main-Stand stoppt der Job.
3. Der Job beauftragt [Hostless](https://docs.hostless.cloud/app/deployments) mit der vollständigen getesteten Commit-ID und prüft den Deploymentstatus. Drei aufeinanderfolgende HTTPS-Prüfungen müssen den [Datenbankstatus](https://wm87-netkit-team.hostless.app/health), die erwartete Version, die Team-Startseite und den anonymen Sitzungsendpunkt bestätigen. Der Versionswert ist ein SHA-256-Wert der Build-Dateien aus `node scripts/demo-version.js` auf Linux.
4. Bei einem Fehler oder Timeout nach dem Freigabeversuch fordert der Job den vorherigen Commit mit den aktuellen Hostless-Einstellungen erneut an. Nach der gleichen Prüfung meldet er `Verified rollback`. Der Lauf bleibt rot, damit der Fehler sichtbar bleibt. Bei `ROLLBACK UNCONFIRMED` die Deploymenthistorie und Logs in Hostless prüfen, bei Bedarf den zuletzt funktionierenden Commit manuell bereitstellen und den Live-Status prüfen.

Der Rollback gilt für den Release-Vorgang. Er stellt keine Testdaten oder früheren Plattform-Einstellungen wieder her. Ein Ausfall der API, ein abgelaufener Schlüssel, ein manueller Abbruch oder eine Störung des Runners können die Wiederherstellung verhindern. Die separate Render-Instanz hat einen eigenen Datenbestand.

## Render Free

Der [Blueprint](../render.yaml) definiert einen Docker-Webdienst in Frankfurt mit dem Tarif `free`. PostgreSQL läuft im Container im temporären Verzeichnis. Ein zusätzlicher Datenbankdienst ist nicht erforderlich. Der lokale Compose-Betrieb bleibt unabhängig.

1. Als Repository-Inhaber Render mit GitHub für `wm87/netkit` verbinden und [den Blueprint einrichten](https://render.com/deploy?repo=https://github.com/wm87/netkit). Den Free-Tarif und die Kostenlimits des Workspace prüfen. Bei einem kostenpflichtigen Angebot abbrechen.
2. Im GitHub-Environment `render-team` ausschließlich den Branch `main` freigeben. Den privaten Deploy-Hook aus den Render-Diensteinstellungen als Environment-Secret `RENDER_TEAM_DEPLOY_HOOK` speichern. Den Hook bei Offenlegung in Render neu erzeugen und das Secret aktualisieren.
3. Der Job `render-team` wartet auf die Plattform-, Integrations- und Containertests. Er übergibt per [Render Deploy Hook](https://render.com/docs/deploy-hooks) den vollständigen Git-Hash als `ref`. Die native Auto-Deploy-Option bleibt aus, damit der Workflow die Veröffentlichung steuert. Der separate SSH-Job bleibt deaktiviert. Bei Änderungen am Blueprint die Synchronisierung im Render-Dashboard prüfen.
4. Der Workflow prüft über HTTPS die Commit-ID unter [sandbox.release](https://wm87-netkit-team.onrender.com/health) und die Team-Kennung auf der Startseite. Ein fehlgeschlagener Job kann für den aktuellen Stand von main über GitHub Actions erneut gestartet werden.

Alle Besucher haben dieselben Testzugänge und sehen dieselben Änderungen. Der Dienst übernimmt den Host aus `RENDER_EXTERNAL_URL` und unterstützt in dieser Konfiguration ausschließlich die zugewiesene Render-Domain. Ein Reset erfolgt nach 30 Minuten Laufzeit sowie bei Neustart, neuem Deployment und Aufwachen aus dem Ruhezustand. Die [Gratisgrenzen](https://render.com/docs/free) gelten für den gesamten Workspace. Nach 15 Minuten ohne Zugriffe kann der erste Aufruf etwa eine Minute dauern. Build-Minuten und ausgehender Datenverkehr sind begrenzt.

## Optionales SSH-Deployment auf eigenem Server

**Standardmäßig deaktiviert.** Der vorhandene Pages-Workflow liefert weiterhin nur die Einzelplatz-Demo aus. Es gibt keinen eingerichteten Team-Host. Die folgenden Schritte sind ausschließlich für einen späteren separaten Testserver vorgesehen.

1. Dedizierten Linux-Host mit SSH, rootlosem Docker, Compose v2, Bash, flock, curl und jq einrichten. Dem Benutzer netkit ausschließlich diese isolierte Umgebung geben. Ein Image-Import erfordert weitreichenden Zugriff auf dessen Docker-Dienst. Keine weiteren Anwendungen, vertraulichen Daten oder produktiven Zugänge dort ablegen.
2. Unter /opt/netkit-demo die geprüften Dateien compose.demo.yml und scripts/install-team-demo.sh als compose.demo.yml und install-team-demo.sh ablegen. Das Skript ausführbar machen. In der Datei origin die HTTPS-Adresse als eine Zeile mit abschließendem Zeilenumbruch ohne abschließenden Schrägstrich hinterlegen. Dateien vor Änderungen durch den Deployment-Benutzer schützen. Bei Änderungen am Compose-Vertrag beide Dateien vor dem nächsten Deployment prüfen und aktualisieren.
3. Für denselben DNS-Namen einen HTTPS-Reverse-Proxy auf http://127.0.0.1:4191 einrichten. Host-Header erhalten, Streaming für /api/events ohne Pufferung zulassen, Caching deaktivieren. Zugriff auf den privaten Testerkreis einschränken und Anfragen begrenzen. Der GitHub-Runner benötigt SSH und HTTPS für /health. Port 4191 und PostgreSQL bleiben von außen gesperrt.
4. Ein eigenes Schlüsselpaar nur für diesen Server anlegen. Den öffentlichen Schlüssel in authorized_keys des Benutzers netkit mit dem Präfix `restrict,command="/opt/netkit-demo/install-team-demo.sh"` eintragen. Die nicht-interaktive SSH-Sitzung benötigt Zugriff auf den rootlosen Docker-Kontext. Den Pages-Schlüssel niemals übernehmen.
5. In GitHub das Environment **team-demo** ausschließlich für main freigeben. Änderungen an main und Workflows durch Reviews schützen. Als Environment-Variable TEAM_DEMO_HOST den DNS-Namen ohne Protokoll eintragen. Als Secrets TEAM_DEMO_SSH_KEY den privaten Schlüssel und TEAM_DEMO_KNOWN_HOSTS die unabhängig verifizierte known_hosts-Zeile hinterlegen.
6. Erst nach einem Test auf dem isolierten Host die Repository-Variable TEAM_DEMO_ENABLED auf `true` setzen. Der nächste Push auf main überträgt nach erfolgreichen Prüfungen das getestete Image per SSH. Der Tag entspricht der vollständigen Commit-ID. Pull Requests und manuelle Workflow-Starts lösen kein Team-Deployment aus.

Das Installationsskript serialisiert Aktualisierungen mit flock und prüft lokal /health samt Commit-ID. Bei einem fehlgeschlagenen lokalen Start versucht es, das vorherige laufende Image wieder zu aktivieren. Ein externer HTTPS-Fehler markiert den Job als fehlgeschlagen und erfordert eine Prüfung von DNS, Zertifikat und Proxy. Die Rückkehr zu einem alten Image stellt keine Testdaten wieder her. Frühere Images regelmäßig kontrolliert entfernen und die letzte funktionierende Version behalten.

Zum Abschalten TEAM_DEMO_ENABLED entfernen und gegebenenfalls laufende Jobs prüfen. Der Server läuft weiter, bis der Dienst auf dem Host mit `docker compose -f compose.demo.yml down -v` im Installationsverzeichnis beendet wird. Bei Stilllegung auch den SSH-Zugang und die Environment-Secrets entfernen.
