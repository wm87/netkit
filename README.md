# NetKit

> [!IMPORTANT]
> **Ausschließlich für private, nichtkommerzielle Tests durch Privatpersonen.** Kommerzielle Nutzung erfordert eine separate, kostenpflichtige und schriftlich vereinbarte Lizenz. [GitHub-Profil von wm87](https://github.com/wm87). Die private Testlizenz erlaubt keine berufliche, organisatorische oder produktive Nutzung. Das gilt auch für die Live-Demo und kostenlose Evaluierungen im Auftrag Dritter. [Vollständige Lizenz](LICENSE)

[![Einzelplatz-Demo öffnen](https://img.shields.io/badge/Einzelplatz-Demo-6054ea?style=for-the-badge)](https://wm87.github.io/netkit-demo/)
[![Team-Demo öffnen](https://img.shields.io/badge/Team--Demo-Vier_Rollen-00796B?style=for-the-badge)](https://wm87.github.io/netkit-demo/#team)

[![NetKit CI](https://github.com/wm87/netkit/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/wm87/netkit/actions/workflows/check.yml)
[![NetKit macOS](https://github.com/wm87/netkit/actions/workflows/macos.yml/badge.svg?branch=main)](https://github.com/wm87/netkit/actions/workflows/macos.yml)
[![Node.js](https://img.shields.io/badge/Node.js-24%20%7C%2026-286442)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-336791)](https://www.postgresql.org/docs/18/)
[![UI](https://img.shields.io/badge/UI-DE%20%7C%20EN-6054ea)](#werkzeuge)

**NetKit verbindet Netzwerkberechnung, Adressplanung und einen gemeinsamen IP-Bestand.** Vom ersten CIDR-Block bis zur dokumentierten DHCP-Reservierung bleiben Netz, Standort und VLAN zusammen. Die Oberfläche unterstützt Deutsch und Englisch.

[Schnellstart](#schnellstart) · [Werkzeuge](#werkzeuge) · [Systemarchitektur](#systemarchitektur) · [Rollen](#rollen) · [Betriebshandbuch](docs/operations.md) · [GitHub Actions](#github-actions) · [Fehlerbehebung](#fehlerbehebung)

## [Einzelplatz-Demo im Browser öffnen ↗](https://wm87.github.io/netkit-demo/)

[![NetKit mit interaktivem Präfixregler, Netzwerkdetails und Adressraum. Durch Anklicken die Live-Demo öffnen.](docs/netkit.png)](https://wm87.github.io/netkit-demo/)

**In einer Minute ausprobieren** – Öffne den DHCP-Planer und wähle **Berlin · Büro**. Der Pool zeigt 17 dynamische Adressen. Wechsle in den VLAN-Planer und öffne VLAN 14, um das IPv6-Netz des Labors zu sehen. Unter **IPAM → PDF** kannst du beide Standorte als Bericht herunterladen.

Die [Einzelplatz-Demo](https://wm87.github.io/netkit-demo/) enthält alle 14 Werkzeuge mit fiktiven Daten. Es gibt keine Anmeldung und keine Verbindung zur Teamdatenbank. Neuladen setzt den Demobestand zurück. Der Bericht entsteht im Browser. Bitte ausschließlich Beispieldaten verwenden.

## Subnetting Suite

**[Direkt zur Einzelplatz-Suite](https://wm87.github.io/netkit-demo/#suite)** · **[Team-Demo mit automatischer Serverwahl](https://wm87.github.io/netkit-demo/#team)** · [Hostless direkt](https://wm87-netkit-team.hostless.app/#suite) · [Render direkt](https://wm87-netkit-team.onrender.com/#suite) · [Rechenkern](src/core/subnetting) · [Testfälle](tests/suite.test.js)

[![NetKit Subnetting Suite mit Dual-Stack-Bedarf, Adressvergabe und Wachstumsreserve](docs/subnetting.png)](https://wm87.github.io/netkit-demo/#suite)

### Wo finde ich die bisherigen Rechner?

Die Seitenleiste hat 14 Einträge. Subnetzplaner, VLSM-Rechner und Subnetzbaum sind jetzt Teil der **Subnetting Suite**. Die Links öffnen die Einzelplatz-Demo. In der Team-Demo gelten für den gemeinsamen Bestand die Rechte der angemeldeten Rolle.

| Arbeitsbereich | Funktionen und direkter Einstieg |
|---|---|
| Berechnung | [Subnetzplaner (FLSM)](https://wm87.github.io/netkit-demo/#suite/flsm) teilt IPv4- und IPv6-Netze in gleich große Blöcke. Ab Startnummer 1 lassen sich jeweils bis zu 256 Ergebnisse durchblättern. Der [VLSM-Rechner](https://wm87.github.io/netkit-demo/#suite/vlsm) verteilt IPv4- und IPv6-Bedarfe nach Blockgröße. Hostzahlen und feste Präfixe dürfen innerhalb einer Adressfamilie kombiniert werden. |
| Planung | [Dual Stack](https://wm87.github.io/netkit-demo/#suite) kombiniert Bedarf, Reserven und Vergabestrategien mit dem Bestand. Für standortübergreifende IPv6-Planung **Hierarchie & VLSM** auswählen. |
| Visualisierung | Im [Subnetzbaum](https://wm87.github.io/netkit-demo/#suite/tree) Netze teilen, wieder vereinen oder bis zu 50 Änderungen rückgängig machen und wiederholen. In [Adressraum & Simulation](https://wm87.github.io/netkit-demo/#suite/space) freie Bereiche untersuchen und Entwürfe verschieben. |
| IPAM | [Bestand](https://wm87.github.io/netkit-demo/#suite/inventory), [Freigaben](https://wm87.github.io/netkit-demo/#suite/approvals), [Änderungen](https://wm87.github.io/netkit-demo/#suite/changes) und [Schnittstellen](https://wm87.github.io/netkit-demo/#suite/connectors) öffnen. Die zentrale IPAM-Verwaltung bleibt auch direkt über die Seitenleiste erreichbar. |
| Dokumentation | Unter [Tabelle & Export](https://wm87.github.io/netkit-demo/#suite/docs) zwischen Entwurf und Bestand wählen, filtern und Berichte erzeugen. |

**Beispiel für die Übergabe** – Gib im VLSM-Rechner `192.168.0.0/24` und `2,1,100` ein. Wähle **Berechnen → In Planung übernehmen → Dokumentation**. Die Tabelle enthält `192.168.0.0/25`, `192.168.0.128/31` und `192.168.0.130/32`. Dieselbe Übergabe verwendet bei FLSM die sichtbare Seite und beim Baum alle aktuellen Blätter. Ein bestehender Entwurf wird erst nach Bestätigung ersetzt. Die Übernahme allein ändert den Bestand nicht. **Plan berechnen** vergibt die Adressen neu. Exportiere den Entwurf vorher, wenn du die genaue Aufteilung behalten möchtest.

### Vom Rechner zum Baum und zurück in die Planung

**[IPv6-VLSM ausprobieren](https://wm87.github.io/netkit-demo/#suite/vlsm)** – Wähle `2001:db8::/48` und gib `/64, 2, 1` ein. **Berechnen → Subnetzbaum öffnen** zeigt die zugeteilten Blöcke `2001:db8::/64`, `2001:db8:0:1::/127` und `2001:db8:0:1::2/128` an ihren tatsächlichen Positionen. Mit **Frei · aufnehmen** beziehst du gezielt eine Lücke ein. Die übrigen Lücken bleiben beim Export und der Übernahme in die Planung frei. **Rückgängig** und **Wiederholen** funktionieren auch nach dem Vereinen von Teilnetzen.

**Große Berechnungen** – Bei `10.0.0.0/15` mit Zielpräfix `24` entstehen 512 Netze. Übernimm die erste Seite in die Planung und wähle **FLSM anhängen ab Nr. 257**. Unter **Dokumentation → JSON** stehen anschließend alle 512 Netze in einer Datei. Bei der erweiterten Planung fügt **Bereich anhängen** bis zu 4.096 weitere Blöcke je Familie zum Entwurf hinzu. Die Vergabe berücksichtigt die vorherigen Blöcke. In der Vorschau kannst du direkt zu jedem Netz springen oder in 100er-Schritten blättern. Die Tabelle unter Dokumentation erstellt die Detailzeilen für die jeweilige Seite. Für reine Adresslisten ohne Übernahme in den Entwurf eignet sich der Gesamtbereich.

### Große Adressräume direkt durchsuchen

Öffne [FLSM](https://wm87.github.io/netkit-demo/#suite/flsm) mit `::/0` und Zielpräfix `128`. Wähle **Berechnen → Gesamtbereich · Direktzugriff und CSV → Gesamtbereich anzeigen → Letzte Zeile**. Zeile `340282366920938463463374607431768211456` enthält `ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/128`. Ein Sprung zu dieser Zeile erfordert keine Berechnung der vorherigen Zeilen.

| Aufgabe | Arbeitsweise |
|---|---|
| Gleiche Teilnetze | [FLSM](https://wm87.github.io/netkit-demo/#suite/flsm) zeigt den vollständigen Adressbereich ab Zeile 1, unabhängig von der aktuell bearbeiteten Seite. |
| Planung mit Bestand | Unter [Planung](https://wm87.github.io/netkit-demo/#suite) verwendet der Gesamtbereich die aktuellen Eingaben ab der Startnummer. First Fit und Best Fit berücksichtigen freie Intervalle im gewählten Mandanten und VRF. Für große Adresslisten die erste VLAN-ID leeren. Bei Dual Stack folgen die IPv6-Zeilen auf IPv4. |
| Freie Navigation | **Ab Zeile** springt zu jeder Position. Die Ansicht erzeugt jeweils 25 sichtbare Zeilen. Die 256 Einträge der Schnellberechnung und 4.096 Blöcke je Familie des bearbeitbaren Entwurfs sind Arbeitsschritte. Sie begrenzen den Direktzugriff und den Bereichsexport nicht. |
| CSV-Export | **Ab Zeile** und **CSV bis Zeile** sind inklusive. Das Ende ist anfangs auf höchstens 100.000 gesetzt und kann geändert werden. Die Datei enthält Zeilennummer und CIDR. Zum Sichern von Metadaten dient der JSON-Export unter Dokumentation. |
| Ressourcen | Browser mit Dateidialog schreiben direkt in die Datei. Alternativ nutzt NetKit bei Unterstützung den privaten Dateispeicher des Browsers mit dessen Speicherquote. Ohne beide Schnittstellen bleibt der Download im Speicher auf 100.000 Zeilen je Datei beschränkt. Die CLI schreibt unabhängig vom Browser. |

**Bearbeitbare Entwürfe** – Die Bereichsansicht reserviert keine Netze. Für einzeln bearbeitbare VLSM-Zuweisungen, IPAM, Konfliktprüfung, Freigaben, vollständige Berichte und verschlüsselte Sicherungen verarbeitet NetKit weiterhin konkrete Objekte. Dafür müssen die jeweiligen Daten in den verfügbaren Speicher passen. Die Größenlimits für Team-Anfragen und JSON-Importe gelten weiterhin. Die vollständige Aufzählung aller IPv6-Adressen ist praktisch nicht durchführbar. Wähle für den Export einen sinnvollen Ausschnitt.

### Große VLSM-Dateien und kompakte Listen

**[VLSM mit Datei öffnen](https://wm87.github.io/netkit-demo/#suite/vlsm)** – Stelle das Ausgangsnetz ein und bestätige mit **Berechnen**. Öffne **Gesamtbereich · Direktzugriff und CSV**. Wähle eine UTF-8-Datei mit Hostzahlen oder festen Präfixen, zum Beispiel `100, 2, 1` für `192.168.0.0/24`. Trennzeichen dürfen Leerzeichen, Kommas, Semikolons oder Zeilenumbrüche sein. Die Datei enthält ausschließlich Bedarfe, keine Kopfzeile oder Spalten für Namen. Die Liste enthält `192.168.0.0/25`, `192.168.0.128/31` und `192.168.0.130/32`.

Die Berechnung liest den Text stückweise und zählt die erforderlichen Blöcke je Präfix. Dafür reichen 33 Zähler für IPv4 und 129 für IPv6. Die größten Netze werden zuerst in einem leeren Ausgangsnetz platziert. Ein Test verarbeitet eine Million Anforderungen mit vier Präfixlängen. Für reservierte Adressen, individuelle Metadaten, Freigaben und IPAM-Belegungen nutze die erweiterte Planung.

**Gesamtliste kompakt speichern** erzeugt eine unverschlüsselte `.nkr`-Datei. Sie beschreibt jeweils das erste Netz und die Anzahl direkt aufeinanderfolgender Netze gleicher Größe. Die Reihenfolge bleibt erhalten. Der vollständige IPv6-Raum in /128-Blöcken passt in einen einzigen Eintrag.

```json
{"format":"NetKit-Ranges/1","blocks":[{"cidr":"::/128","count":"340282366920938463463374607431768211456"}]}
```

Öffne die Datei wieder in der Bereichsansicht und wähle den gewünschten Ausschnitt. Die kompakte Darstellung ist verlustfrei für die geordnete CIDR-Liste. Sie enthält keine Standorte, Benutzer, Reservierungen oder ursprünglichen Hostzahlen. Bei vielen voneinander unabhängigen Blöcken wächst sie mit deren Anzahl. Sie ist kein vollständiges IPAM-Backup.

### Entwürfe nach einem Neustart wiederherstellen

1. Unter **Planung → Entwurf auf diesem Gerät sichern** eine separate Passphrase mit mindestens zwölf Zeichen eingeben. Auf gemeinsam genutzten Geräten nur mit Bedacht aktivieren.
2. **Entsperren oder aktivieren** wählen. Änderungen an Planungseingaben und Entwurf werden bei aktivierter Sicherung automatisch gespeichert. Warte vor dem Verlassen auf **Verschlüsselt gespeichert**.
3. Nach Neuladen, erneutem Anmelden oder einem Demo-Reset dieselbe Adresse und dasselbe Browserprofil verwenden. Im Team dasselbe Konto beziehungsweise in der öffentlichen Demo dieselbe Rolle öffnen. Sicherung mit der Passphrase entsperren. Beim Wechsel aus der Suite zu einem anderen Werkzeug wird die Sicherung pausiert.
4. Über **Lokale Sicherung löschen** lässt sich die entsperrte Kopie entfernen. Ohne Passphrase ist keine Wiederherstellung möglich. Löschen der Browserdaten entfernt auch die lokale Sicherung.

NetKit hält pro Browserprofil, Ursprung und Kontokontext eine verschlüsselte Kopie in IndexedDB. [DraftVault](src/features/subnetting/DraftVault.tsx) nutzt Web Crypto mit PBKDF2-SHA-256 und AES-GCM. Die Passphrase wird nicht an den Teamserver gesendet. Ein Versionsvergleich verhindert, dass ein älterer Tab eine neuere Sicherung still überschreibt. Diese Sicherung enthält den Planungsentwurf und seine Eingaben. Sie umfasst weder den Verlauf des Subnetzbaums noch einen vollständigen IPAM-Datenbankstand. **Verschlüsselter Gerätewechsel** – Trage eine eigene Passphrase ein und wähle **Verschlüsselte Datei speichern**. Bei bereits aktivierter lokaler Sicherung gilt deren Passphrase. Übertrage die `.nkd`-Datei auf das Zielgerät. Öffne dort die Planung, pausiere gegebenenfalls die lokale Sicherung, trage die Passphrase ein und wähle **Verschlüsselte Datei öffnen**. Die Datei wird nur im Browser entschlüsselt. Bei einem falschen Schlüssel oder beschädigtem Inhalt bleibt der aktuelle Entwurf erhalten. Der Import ist bis 128 MiB vorgesehen und erzeugt neue IDs für die Netze. Es werden keine Freigaben übertragen. Speichere erst nach Prüfung der Zielumgebung ins IPAM.

| Format | Verwendung | Verschlüsselung |
|---|---|---|
| `.nkd` | Portabler Planungsentwurf mit Eingaben und Vorschau | Passphrase erforderlich |
| `.nkr` | Kompakte geordnete CIDR-Liste, auch für den CLI-Export | Keine |
| `.json` | NetKit-Plan zum Datenaustausch über Dokumentation | Keine |
| `.csv` | Ausgewählte Zeilen für Tabellen und andere Werkzeuge | Keine |

### Bereichsexport über Node.js

Nach `npm ci` stehen die folgenden Befehle unter Windows, Linux und macOS zur Verfügung. Verwende einen neuen Dateinamen. Die CLI überschreibt keine bestehende Datei.

```sh
npm run range -- 2001:db8::/32 64 1 1000000 netkit-ipv6.csv
npm run range -- 10.0.0.0/8 24 257 512 netkit-ipv4.csv
npm run range -- ::/0 128 1 all ipv6.nkr
npm run range -- --ranges ipv6.nkr 1000 2000 ausschnitt.csv
npm run range -- --vlsm=192.168.0.0/24 bedarf.txt 1 all bedarf.nkr
npm run bench:range
```

Mit `npm run range -- --plan config.json 1 5000 plan.csv` lässt sich eine Planung ausgeben. Die Eingabedatei enthält `config` mit den Feldern der [Planung](src/core/subnetting/allocation.ts) und optional `plan` mit einem NetKit-Bestand. Ein minimales Beispiel ist `{"config":{"family":"IPv4","v4":"10.0.0.0/8","mode":"prefix","four":"24","repeat":"5000","vlan":""}}`. Die CLI schreibt fortlaufend in die Zieldatei. Ein Abbruch kann eine unvollständige Datei hinterlassen.

**Reproduzierbarer Lasttest** – [Der Benchmark](scripts/bench-range.js) erzeugt eine Million IPv6-Netze mit einem V8-Old-Space-Limit von 64 MiB. Er überprüft die Zeilenanzahl und den letzten Eintrag ohne Festplattenzugriff. Unter Windows mit Node.js 26.15.1 ergab ein Lauf 28.818.987 Byte in 978 Schreibvorgängen, 9,88 Sekunden und maximal 43,57 MiB an den Messpunkten des JavaScript-Heaps. Die Werte hängen vom System ab. Sie messen weder den gesamten Prozessspeicher noch die Kapazität des Teamservers. Der Linux-Workflow wiederholt den Test vor der Veröffentlichung.

### Erweiterte Planung

**Erster Test** – Öffne die Suite und klicke auf **Plan berechnen**. In einem leeren Adressraum erzeugen drei Wiederholungen ab VLAN 100 jeweils ein IPv4-Netz mit 126 nutzbaren Adressen und ein IPv6-/64. Ändere das Wachstum auf 10 %. Für 132 benötigte IPv4-Adressen wächst jedes /25 auf /24. Der feste IPv6-Präfix bleibt gleich. Die Vorschau verändert den Bestand erst bei der Übernahme.

| Bereich | Bedienung und Berechnung |
|---|---|
| A · Bedarf | Wähle Hosts, Anzahl Netze, Präfixlänge, Netzwerkbits, Hostbits oder Anzahl der /64-Netze. Der Rechner rundet den Bedarf mit 0–1.000 % Reserve auf und ermittelt den kleinsten passenden Block. Bei IPv4 sind /31 für zwei Endpunkte und /32 für eine Einzeladresse vorgesehen. Für reguläre LANs die gewünschte Gateway-Adresse im Hostbedarf mitzählen. |
| B · IPv6 | **Hierarchie & VLSM** gruppiert IPv6-Bedarfe nach Standort, Gebäude und Etage. Der Rechner platziert große Blöcke zuerst und zeigt die übergeordneten Präfixe. Nur die zugewiesenen Teilnetze belegen IPAM. Die optionale Ausrichtung auf vier Bit erweitert Präfixe bis einschließlich /126. /127 und /128 bleiben erhalten. Delegation dokumentiert den Empfänger. SLAAC prüft die übliche /64-Länge, keine Router-Konfiguration. Für Präfixe zwischen Hex-Grenzen erscheinen mehrere Reverse-Zonen. |
| C · Tabelle | Die horizontal scrollbare Tabelle enthält 27 Spalten, darunter beide Masken, nutzbare Grenzen, IPv4-Broadcast, Kapazität, Gateway-Vorschlag, VLAN, Standort, Ablauf und Konflikte. Der Vorschlag belegt keine Adresse. Die Anzeige blättert in 50er-Schritten. Exporte enthalten sämtliche gefilterten Zeilen. |
| D · Adressraum | Die Leiste zeigt Bestand, Entwurf und freien Raum. Mit **+** in eine Hälfte zoomen, mit **− Zoom** zurückgehen. Entwurf auf einen ausreichend großen freien CIDR-Block ziehen oder beide nacheinander anklicken. Der Regler simuliert eine Größenänderung mit Konfliktprüfung. Die Bitansicht trennt Netz- und Hostteil farblich. Fragmentierung ist der Anteil des freien Raums außerhalb der größten zusammenhängenden Lücke. |
| E · IPAM | **First Fit** nimmt die erste passende ausgerichtete Adresse, **Best Fit** die kleinste passende Lücke. Beide Ergebnisse werden verglichen. Die Defragmentierung simuliert ein dichteres Packen und zeigt Verschiebungen nur bei größerer zusammenhängender Lücke. Netze mit Hosts, Pools, Gateways, DNS, Delegation oder offenen Anträgen bleiben fest. |
| F · Austausch | XLSX enthält Textzellen für exakte IPv6-Werte, CSV bietet eine Spaltenwahl. PDF dokumentiert Netzdetails, Hosts und Pools. ZIP erzeugt ein PDF je Standort. JSON sichert das NetKit-Planformat, YAML 1.2 nutzt die JSON-kompatible Flussschreibweise. Alle Dateien entstehen im Browser. |

### Gemischte Bedarfe eingeben

Unter **Berechnen nach → Hierarchie & VLSM** steht pro Zeile ein Netzpaar. Die acht Felder sind Name, IPv4, IPv6, Standort, Gebäude, Etage, VLAN und Delegationsempfänger. Eine leere IP-Spalte überspringt die betreffende Familie.

```text
Office;120;/64;Campus;A;1;100
Distribution;30;64x16;Campus;A;2;101;Router A
Transit;/31;/127;Campus;B;1;102
Loopback;/32;/128;Campus;B;1;103
```

`64x16` verlangt Platz für 16 /64-Netze und ergibt ohne Reserve ein /60. `h120` oder `120` bezeichnet Hosts, `b8` acht Hostbits und `n24` beziehungsweise `/24` die Präfixlänge. Die Suite berechnet die Gesamtzahl mit BigInt. Ab der frei wählbaren Startnummer (erste Nummer 1) erzeugt sie je Familie ein Fenster von bis zu 4.096 Einträgen. Wähle **Bereich anhängen**, um weitere Fenster im selben Entwurf zu sammeln. Sichere den Entwurf vor einer neuen, unabhängigen Berechnung. Bei mehr als 4.094 VLANs die erste VLAN-ID leeren oder die Planung auf mehrere Standorte aufteilen. Im Modus **Anzahl Netze** ist die Anzahl einschließlich Wachstum maßgeblich. Bei drei benötigten Netzen bleiben vier gleich große Blöcke möglich, drei werden eingeplant.

### Freigabe und Grenzen des Datenmodells

1. Mit Schreibrecht einen Entwurf berechnen und **Freigabe beantragen** wählen. Anträge reservieren Platz. In der öffentlichen Team-Demo sind Änderungen für alle sichtbar. Bei bereits belegten VLANs einen eigenen fiktiven Standort verwenden.
2. Unter **Freigaben** mit Verwaltungsrecht einzeln entscheiden oder alle offenen Anträge freigeben. Direkte Freigabe ist lokal und mit Verwaltungsrecht möglich. Der Server prüft den Übergang unter der Revisionssperre. Der bisherige IPAM-Editor unterstützt weiterhin direkte Einträge ohne Suite-Workflow.
3. **Änderungen** zeigt die Historie mit 100 Einträgen pro Seite. Ältere Einträge bleiben abrufbar. Das Team-Audit führt die separate Prüfkette. Das Ablaufdatum gilt einschließlich des gewählten UTC-Tages. Abgelaufene Einträge bleiben abrufbar und geben Adresse und VLAN bei der nächsten Berechnung frei.

Mandant und VRF definieren den Adressraum für die standortübergreifende Prüfung. Leere Felder bezeichnen den Standardkontext. Die Tabelle kennzeichnet Überschneidungen in anderen Kontexten. Bestehende reine IPAM-Einträge ohne Kontext oder Workflow dürfen weiterhin in verschiedenen Standorten dieselben Adressen führen. **Der Teamserver beschränkt Konten ohne Verwaltungsrecht auf das zugewiesene Paar aus Mandant und VRF.** Unter **Team & Konto** beide Felder vergeben. Änderungen beenden bestehende Sitzungen des betroffenen Kontos. Administratoren sehen weiterhin den gesamten Bestand. Die Trennung erfolgt in der API innerhalb einer gemeinsamen Datenbank. Die eigenständige Einzelplatzversion hat keine Benutzerkonten.

**Datenaustausch** – Die JSON-Auswahl liest NetKit-Pläne, [NetBox-Präfixe](https://netboxlabs.com/docs/netbox/v4.2/models/ipam/prefix/) und [phpIPAM-Subnetze](https://www.phpipam.net/api/api_documentation/) als Vorschau mit neuen IDs. Zur vollständigen Wiederherstellung einer NetKit-Sicherung den Import im IPAM verwenden. Die Fremdformate liefern JSON-Listen mit Präfix und Beschreibung für NetBox bzw. Subnetz, Maske, Beschreibung und konfigurierbarer `sectionId` für phpIPAM. Vor der Übernahme im Zielsystem lokale IDs für Mandanten, VRFs und VLANs zuordnen und das jeweilige API-Schema prüfen. Für phpIPAM jeden Eintrag einzeln übertragen. Unter **Schnittstellen** erzeugt die Suite zusätzlich eine Profilvorlage für den optionalen [Synchronisierungsdienst](docs/connectors.md).

### Größere Pläne, Änderungen und Anbindungen

| Aufgabe | So funktioniert es |
|---|---|
| Große IPv6-Bereiche testen | IPv6, `::/0`, Modus **Anzahl Netze**, Anzahl `340282366920938463463374607431768211456`, Startnummer `340282366920938463463374607431768211456` und leere VLAN-ID wählen. Die Vorschau liefert genau das letzte /128. Die Startnummer minus eins verschiebt den Beginn der Suche um entsprechend viele Blockgrößen. Freie Lücken und die Vergabestrategie bestimmen die tatsächliche Zuweisung. |
| Defragmentierung anwenden | Basisnetz und Kontext wählen, ohne offenen Entwurf **Bestand defragmentieren** aufklappen. Bei größerer zusammenhängender Lücke die Liste prüfen und **Verschiebungen übernehmen** bestätigen. Lokal oder als Administrator werden alle betroffenen IPAM-Einträge gemeinsam gespeichert. Externe Geräte bleiben unverändert. |
| Team-Historie | Die Tabelle `nk.history` speichert Änderungen getrennt vom Plan. Der Endpunkt `GET /api/history?before=<seq>` paginiert nach absteigender Sequenz. Alte Einträge ohne eindeutigen Kontext sieht nur die Administration. Die separate Audit-Kette enthält die Ereignisse. Audit-Leser ohne Verwaltungsrecht erhalten Ereignistyp, Zeitpunkt und Sequenz ohne vertrauliche Nutzdaten. |
| Datenvolumen | Die öffentlichen Team-Demos prüfen Anfragen bis 8 MiB und den Bestand gegen ein eigenes 8-MiB-Budget. Bei eigener Installation begrenzt `NETKIT_PLAN_BYTES` die Anfrage (Standard 64 MiB). Das optionale `NETKIT_INVENTORY_BYTES` begrenzt separat den Gesamtbestand. Ohne gesetzten Wert erzwingt die Anwendung dort keine feste Gesamtgröße. JSON- und NKD-Dateiimporte im Browser bleiben auf 128 MiB je Datei begrenzt. |
| NetBox und phpIPAM | Der lokale Dienst kann Präfixe als Anträge einlesen, freigegebene Präfixe anlegen und eigene Beschreibungen aktualisieren. Die Betriebsart `--watch` wiederholt den Abgleich. Fremde Einträge und Löschungen bleiben der manuellen Prüfung vorbehalten. |
| VRF und IPv6-PD | **Schnittstellen** zeigt Linux-VRF-Kommandos und Kea-Reservierungen für freigegebene Präfixe mit DUID. Den optionalen Worker auf einem eigenen Testsystem konfigurieren. Der Browser enthält keine Zugangsdaten zu externen Diensten. |

[Einrichtung und Schutzmaßnahmen für die vier Anbindungen](docs/connectors.md) · [Automatisierte Schnittstellentests](tests/connectors.test.js)

**Upgrade für bestehende Teaminstallationen** – Vor dem neuen Serverstart die Datenbank sichern und [die Schema-Migration](docs/operations.md#datenbank-initialisieren) ausführen. Lokale Docker-Installationen können `npm run team:init` erneut ausführen. Konten ohne Zuweisung starten im leeren Standardkontext. Die Migration übernimmt vorhandene Historieneinträge. Früher bereits verworfene Einträge lassen sich daraus nicht rekonstruieren.

## Mehrbenutzer-Demo

**[Team-Demo mit automatischer Serverwahl öffnen ↗](https://wm87.github.io/netkit-demo/#team)** · [Hostless](https://wm87-netkit-team.hostless.app/#suite) · [Render](https://wm87-netkit-team.onrender.com/#suite) · [Serverstatus und Version](https://wm87-netkit-team.hostless.app/health)

Der Einstieg prüft Hostless und Render parallel. Der erste bereite Server mit mehr als zehn Sekunden bis zum nächsten Reset gewinnt. Beide Server haben getrennte Testbestände. Die Serverwahl überträgt keine Sitzungen oder Daten. Der Ersatzserver kann beim ersten Aufruf anlaufen. Kostenlose Dienste bieten hier keine garantierte Verfügbarkeit. Bei Ausfall beider Server bietet die Seite **Erneut prüfen** und **Lokal weiterplanen** an. Solange die Einstiegsseite sichtbar bleibt, wiederholt sie die Prüfung nach fünf und anschließend nach 15 Sekunden. Auch eine wiederkehrende Internetverbindung löst eine Prüfung aus. Es gibt keine dauerhaften Hintergrundaufrufe zum Wachhalten der Server. Ein Wechsel zu einem anderen Server übernimmt weder den Bestand noch eine lokale Sicherung. Alle Besucher eines Servers teilen sich einen öffentlichen Testbestand. Auch die Administratorrolle ist frei zugänglich. Gib ausschließlich fiktive Daten ein. Die Demo läuft auf [Hostless Free](https://hostless.cloud/) ohne planmäßigen Ruhezustand bei Inaktivität. Bei einem Neustart oder Deployment beginnt ein neuer Durchlauf. Während des Resets kann der Server kurzzeitig unerreichbar sein.

Wähle eine Rollenkarte oder nutze **Anderes Konto** mit dem jeweiligen Benutzernamen und dem gemeinsamen Testpasswort `NetKit-Private-Test`.

| Testkonto | Was du ausprobieren kannst |
|---|---|
| `viewer` | Den Bestand ansehen und Änderungen live verfolgen |
| `editor` | Netze, Hosts und DHCP-Pools bearbeiten |
| `auditor` | Den Bestand lesen und Ereignisse im Audit-Protokoll prüfen |
| `admin` | Testkonten anlegen, Rollenrechte ändern und den Bestand verwalten |

Öffne zwei separate Browserprofile oder ein normales und ein privates Fenster. Ändere als **editor** den Namen von **Berlin · Büro**. Im zweiten Fenster sieht **viewer** die Änderung ohne Neuladen. Zwei gewöhnliche Tabs teilen dieselbe Anmeldung.

**Alle 30 Minuten** startet für alle ein neuer Durchlauf. Der Countdown zeigt die verbleibende Zeit. Änderungen, zusätzliche Konten, Sitzungen, angepasste Rechte und das Demo-Audit verfallen. Die vier Startkonten sind gegen Sperren, Rollenwechsel und Passwortänderungen geschützt. Verwende ausschließlich fiktive Daten. Die Demo nutzt eine eigene flüchtige PostgreSQL-Instanz ohne AD, SSO oder externes Audit-Archiv. Der reguläre Teamserver bleibt getrennt.

### Lokaler Start

Starte im Projektordner mit Docker und Compose v2 im Linux-Container-Modus die isolierte Team-Demo. Der erste Start baut das Image.

```sh
docker compose -f compose.demo.yml up -d --build --wait
```

**[Team-Demo auf diesem Rechner öffnen](http://127.0.0.1:4191/)** · [Status prüfen](http://127.0.0.1:4191/health) · [Betriebsanleitung](docs/team-demo.md)

Lokal beenden und alle Demo-Daten verwerfen mit `docker compose -f compose.demo.yml down -v`. Ein neuer Start stellt die Beispieldaten wieder her.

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

Voraussetzungen sind Git, Node.js 24 oder 26 und npm. Für die automatische Team-Einrichtung wird Docker mit Linux-Containern benötigt. Unter Windows bei gesperrten PowerShell-Skripten `npm.cmd` verwenden. Der [Quellcode mit Git-Historie](https://github.com/wm87/netkit) ist öffentlich zugänglich.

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

1. Unter **Subnetting Suite → Visualisierung → Subnetzbaum** das Netz `192.168.10.0/24` teilen und die erste Hälfte mit **+ IPAM** übernehmen.
2. Standort `Berlin`, Netzname `Büro`, VLAN `12` und Gateway `192.168.10.1` speichern.
3. Im **DHCP-Planer** einen Pool von `192.168.10.10` bis `192.168.10.30` anlegen. Den Bereich `192.168.10.14-192.168.10.16` ausschließen.
4. Die Adresse `192.168.10.20` mit einer eindeutigen Unicast-MAC als DHCP-Reservierung speichern. Von 21 Adressen bleiben **17 dynamisch verfügbar**.
5. Die Netzplanung als PDF dokumentieren. Im Teammodus erscheint die Änderung zusätzlich in den geöffneten Bestandsansichten anderer berechtigter Nutzer.

## Werkzeuge

| Bereich | Werkzeuge und Grenzen |
|---|---|
| Netzwerkrechner | **IP-Rechner**, **Subnetting Suite** mit FLSM, VLSM, Baum, Planung, IPAM-Anbindung und Dokumentation. |
| CIDR & Bereiche | **CIDR-Aggregation**, **Bereich zu CIDR**, **Netzvergleich**. Aggregation von bis zu 2.048 Eingaben derselben Adressfamilie. |
| Adressverwaltung | **IPAM**, **VLAN-Planer**, **DHCP-Planer**. Ein IPv4- und ein IPv6-Netz je VLAN und Standort, DHCPv4 mit Ausschlüssen und Reservierungen. |
| Konverter | **IP-Konverter**, **MAC & EUI-64** mit Binär-, Hex-, Dezimal- und Reverse-DNS-Darstellung sowie Link-Local. |
| Netzwerktechnik | **Bandbreite**, **IPv6-Übergänge**, **MTU & MSS**, **Glasfaser**. Übertragungszeiten, NAT64, historische 6to4-Adressen, Tunnel-Overhead und optische Leistungsbudgets. |

### Rechenannahmen

IPv4 reserviert bis einschließlich /30 die Netz- und Broadcast-Adresse. /31 setzt eine Punkt-zu-Punkt-Verbindung voraus. IPv6 weist die vollständige Adresszahl aus. Die optische Reichweite berücksichtigt das Leistungsbudget, ohne Dispersion oder Modulgrenzen. Kapselungsprofile verwenden Basisheader. Variable Zusatzbytes separat eingeben.

### Referenzen

[IPv4 /31](https://www.rfc-editor.org/rfc/rfc3021.html) · [IPv6-Adressierung](https://www.rfc-editor.org/rfc/rfc4291.html) · [NAT64](https://www.rfc-editor.org/rfc/rfc6052.html) · [6to4](https://www.rfc-editor.org/rfc/rfc7526.html) · [TCP MSS](https://www.rfc-editor.org/rfc/rfc6691.html)

## Systemarchitektur

### Komponenten und Vertrauensgrenzen

```mermaid
flowchart TB
  subgraph Browser
    UI["React 19 · TypeScript · DE / EN"]
    UI --> Calc["14 Werkzeuge · BigInt · IP-Validierung"]
    Calc --> Suite["Subnetting Suite · fünf Arbeitsbereiche"]
    Suite --> Quick["FLSM · VLSM · Subnetzbaum"]
    Quick --> Ranges["Direktzugriff über BigInt-Intervalle"]
    Ranges --> Compact["Kompakte Liste · .nkr"]
    Ranges --> Stream["CSV in Blöcken · Browser oder CLI"]
    Quick --> Core["Gemeinsamer IPv4/IPv6-Kern · Präfixe · freie Intervalle"]
    Suite --> Core
    Quick -->|CIDR-Übernahme| Review
    Review --> Draft["Entwurf im Arbeitsspeicher · Eingaben zurücksetzen · Bereiche anhängen"]
    Draft --> Portable["Portabler verschlüsselter Entwurf · .nkd"]
    Draft --> Vault["Optional · verschlüsselte Sicherung in IndexedDB"]
    Draft --> Reports
    Core --> Review
    Suite --> Review["Vorschau · Konflikte · Freigabe"]
    Review --> PlanCheck["Planvalidierung · Revision · Änderungshistorie"]
    Suite --> Reports["XLSX · CSV · PDF · ZIP · JSON · YAML"]
    UI --> Export["Lokaler Export · PDF / CSV / JSON"]
    UI -->|Demo| Memory["Fiktiver Bestand im Arbeitsspeicher"]
    UI -->|Einzelplatz| Local[("IndexedDB")]
    SW["Service Worker"] -->|Statische Dateien| UI
  end
  subgraph Teamserver
    Proxy["TLS-Reverse-Proxy"] --> API["Fastify · Node.js"]
    API --> Auth["Sitzungen · Rollen · Mandant und VRF"]
    API --> History["Änderungen nach Adressraum"]
    History --> PG
    API --> Plan["Zod und fachliche Prüfungen"]
    Plan -->|Transaktion| PG[("PostgreSQL 18")]
    API --> Directory["Netzverzeichnis · SQL-Suche und Seiten"]
    Directory --> PG
    PG --> Rows["nk.networks · eine Zeile je Netz"]
    PG -.->|Optional auf eigenem Host| Replica[("PostgreSQL-Standby · nur lesbar")]
    Auth --> PG
    PG -->|LISTEN / NOTIFY| API
  end
  PG <--> Sync["Optionaler Sync-Dienst"]
  Sync <--> Targets["NetBox und phpIPAM"]
  Sync --> Network["Linux-VRF und Kea DHCPv6"]
  UI -->|HTTPS| Proxy
  Proxy -->|Server-Sent Events| UI
  Auth -->|LDAPS| AD["Active Directory"]
  Auth -->|OpenID Connect| IdP["Identity Provider"]
  API -.->|Optionales Archiv| S3["S3 Object Lock"]
```

Der Teamserver liefert die Web-App und die API unter demselben Ursprung aus. Der Server prüft jede geschützte Anfrage. Der Offline-Cache enthält statische Browserdateien. Für die Teamversion wird kein Service Worker registriert.

### Ablauf einer gemeinsamen Änderung

```mermaid
sequenceDiagram
    participant A as Browser A
    participant API as Teamserver
    participant DB as PostgreSQL
    participant B as Browser B
    B->>API: GET /api/events
    A->>API: PUT /api/plan mit Revision
    API->>API: Sitzung, Schreibrecht und Netzregeln prüfen
    API->>DB: Transaktion und Zeilensperre
    alt Revision aktuell
        API->>DB: Bestand, neue Revision, Audit und NOTIFY
        DB-->>API: Commit
        API-->>A: 200 und Revision, bei Vollersatz auch Bestand
        API-->>B: Aktualisierungsimpuls per SSE
        B->>API: GET /api/plan mit bekannter Revision
        API-->>B: Neue Revision und geänderte Daten
    else Revision veraltet
        API->>DB: Rollback
        API-->>A: 409 und Hinweis zum Neuladen
    end
```

- **Konsistenz** – Der Server validiert die eingereichte Ansicht, behält ausgeblendete Bereiche bei und vergleicht seine Revisions-ID unter einer Zeilensperre. Bei einem Konflikt liefert er HTTP 409. Eingaben sichern, den aktuellen Stand laden und die Änderung erneut prüfen.
- **Live-Aktualisierung** – Nach dem Commit sendet PostgreSQL eine Benachrichtigung. Der Browser erhält einen Aktualisierungsimpuls und lädt die berechtigte Ansicht neu. Beim Bearbeiten pausiert das automatische Nachladen.
- **Datenmodell** – PostgreSQL speichert jedes Netz in einer eigenen Zeile mit indiziertem CIDR, Mandant und VRF, Standort und VLAN. Hosts und Pools gehören zum JSONB-Datensatz des jeweiligen Netzes. Alle Standorte teilen sich eine Revisions-ID. Gleichzeitige Änderungen an verschiedenen Standorten können daher kollidieren. Standortnamen sind keine Zugriffsgrenzen.
- **Datenschutz** – Berechnungen und Berichtserstellung laufen im Browser. Bestandsdaten und Kontoverwaltung verwenden im Teammodus die Server-API. Sicherungen, Berichte und Audit-Details können vertrauliche Infrastrukturdaten enthalten.
- **Einsatzgrenze** – NetKit liest keine aktiven DHCP-Leases aus. Nur der separat gestartete Worker mit expliziter Schreibfreigabe kann externe Systeme ändern. Tests mit simulierten Antworten ersetzen keine Abnahme am Zielsystem. Es liegt keine unabhängige Sicherheits-, Last- oder Compliance-Zertifizierung vor.

### Welche Daten werden wo gespeichert?

| Daten | Speicherort und Lebensdauer |
|---|---|
| Demobestand | Arbeitsspeicher der Seite bis zum Neuladen |
| Optionale Entwurfssicherung | Verschlüsselt in IndexedDB, unabhängig vom Demo-Reset |
| Rechenverlauf | Die letzten 30 bestätigten Eingaben im aktuellen Tab bis zum Neuladen |
| Sprache | Browserprofil, bleibt nach einem Neustart erhalten |
| Einzelplatzbestand | IndexedDB des jeweiligen Ursprungs |
| Teamplanung | `nk.networks` enthält eine Zeile pro Netz, `nk.inventory` verwaltet die Revision. |
| Identitäten und Rechte | `nk.accounts` und `nk.permissions` |
| Sitzungen und SSO | `nk.sessions` mit gehashten Sitzungsschlüsseln und `nk.flows` mit kurzlebigen Anmeldevorgängen |
| Audit und Archivnachweise | `nk.audit` und `nk.archive`, optional mit externer Objektversion |

### Netzverzeichnis und große Bestände

**Große Dateien direkt ausprobieren** – [Browser-Demo](https://wm87.github.io/netkit-demo/#suite/directory) · [Hostless](https://wm87-netkit-team.hostless.app/#suite/directory) · [Render](https://wm87-netkit-team.onrender.com/#suite/directory). Im Team als `viewer` anmelden. Unter **Große NDJSON-Datei durchsuchen** liest der Browser lokale Dateien in 64-KiB-Blöcken. Die Suche prüft jedes Netz, zählt alle Treffer und zeigt die ersten 25 an. Die Datei bleibt auf dem Gerät. Für diesen Weg gibt es keine 128-MiB-Grenze pro Datei. Pro Zeile gelten 4.194.304 UTF-16-Codeeinheiten. In Browsern mit Dateischreibzugriff erzeugt **Alle Treffer als NDJSON** einen Klartextexport der gefilterten Netze.

**Einspielen auf einem eigenen Teamserver** – [Anleitung und Betriebsrisiken](docs/operations.md#ndjson-import). `npm run team:import -- netze.ndjson` führt eine Probe mit Rollback aus. Mit zusätzlichem `--apply` übernimmt PostgreSQL alle neuen Netze als ausstehend in einer Transaktion. Kollisionen oder ungültige Zeilen rollen den gesamten Import zurück. Der Konnektor lädt je Profil nur noch dessen Mandant und VRF.


[Netzverzeichnis lokal ausprobieren](https://wm87.github.io/netkit-demo/#suite/directory) · [Hostless mit SQL-Suche](https://wm87-netkit-team.hostless.app/#suite/directory) · [Render mit SQL-Suche](https://wm87-netkit-team.onrender.com/#suite/directory)

Öffne **Subnetting Suite → IPAM → Netzverzeichnis**. Nutze in der Team-Demo zum Lesen das Konto **viewer**. Bei direktem Einstieg lädt die Teamversion ausschließlich die aktuelle Seite. Suche beispielsweise nach `Berlin` und stelle die Seitengröße zwischen 25 und 500 ein. Der Filter gilt auch für den Export. **Seite als JSON** lädt die angezeigten Netze herunter. Bei nativem Dateidialog steht **Alle Treffer als JSON** zur Verfügung. Dieser Export schreibt je 500 Treffer und bricht bei einem Revisionswechsel ab. Browserdateien enthalten unverschlüsselte Geräte- und Pooldaten.

**Bestehende Installationen vor dem Upgrade sichern.** Die Datenbankmigration stellt die Speicherung um. Vorher Teamserver und Sync-Dienst stoppen, die Sicherung prüfen und den [Migrations- und Rückkehrplan](docs/operations.md#umstellung-auf-einzelne-netzdatensätze) lesen.

**Optionaler Standby für eigene Installationen** – `npm run replica:sync` aktiviert synchrone Bestätigungen. Bei Ausfall des Standbys können Schreibvorgänge warten. `npm run replica:async` stellt den asynchronen Betrieb wieder her. [Einrichtung und Betriebsgrenzen](docs/operations.md#lokale-postgresql-replikation). `npm run replica:test` startet zwei isolierte PostgreSQL-18-Container, prüft synchrone Übertragung, Schreibsperre, die Übernahme nach Entfernung des Primärcontainers und den ersten Schreibvorgang auf dem neuen Primärserver. Danach entfernt der Test die temporäre Umgebung. Die beiden öffentlichen Live-Demos bleiben getrennte, regelmäßig zurückgesetzte Testbestände.

### Team-API für größere Bestände

- `GET /api/networks?limit=100` liefert die für den Benutzer sichtbaren Netze sowie `total`, `next` und `revision`. Je Anfrage sind 1 bis 500 Einträge möglich. Nutze für Folgeseiten `start=` mit dem Wert von `next` und dieselbe `revision`. Bei HTTP 409 die Serie erneut beginnen, damit keine Seiten unterschiedlicher Bestände vermischt werden.
- `PUT /api/plan` akzeptiert den vollständigen Plan oder ein Objekt mit `revision` und `delta`. Das Delta enthält `upsert` mit vollständigen neuen oder geänderten Netzen und `remove` mit zu entfernenden IDs. Die App vergleicht normalisierte Einträge und verwendet bei kleinen Änderungen die kürzere Anfrage. Beide Varianten durchlaufen serverseitig die Rechteprüfung, Konfliktprüfung, Freigaberegeln und Audit-Protokollierung.
- Der Server überprüft die Revision unter einer PostgreSQL-Zeilensperre. Bei einem Konflikt erhält der Client HTTP 409. Es erfolgt kein automatisches Überschreiben des fremden Stands.
- PostgreSQL filtert und paginiert direkt in `nk.networks`. `q` sucht in Netz, Name, Standort, Mandant, VRF und VLAN. Nur die angeforderte Seite wird an den Serverprozess und den Browser zurückgegeben. Änderungen per Delta laden betroffene IDs, überlappende Präfixe und mögliche VLAN-Konflikte. Eine Volländerung und die erweiterte interaktive Planung verarbeiten weiterhin den jeweiligen vollständigen Bestand.

Der [Integrationstest](server/integration.ts) verwendet isolierte Testdaten und mehrere angemeldete Sitzungen. Er prüft 24 parallele Seitenabrufe und sechs konkurrierende Schreibversuche auf derselben Revision. Genau eine Änderung darf angenommen werden. Diese Prüfung ist keine Messung der garantierten Benutzerzahl oder Latenz der öffentlichen Dienste.

### Quellcode und Schnittstellen

[Workspace](src/features/subnetting/Workspace.tsx) ordnet die Direktlinks den Ansichten zu. [Schnellberechnung und Teilung](src/core/subnetting/calculation.ts) nutzen die [Adressarithmetik](src/core/subnetting/address.ts) und die [Größenberechnung und Vergabe](src/core/subnetting/allocation.ts) der Planung. Die Oberfläche zählt ab 1, der interne Versatz ab 0. [Suite](src/Suite.tsx) verwaltet den Entwurf und prüft ihn zusammen mit dem Bestand. Die Links enthalten ausschließlich die Ansicht, keine Eingabedaten.

| Modul | Aufgabe |
|---|---|
| [src/net.ts](src/net.ts) und [src/engineering.ts](src/engineering.ts) | Gemeinsame Rechenlogik und Umrechnung |
| [src/plan.ts](src/plan.ts) | Prüfung von CIDR, VLAN, Adressen, Reservierungen und DHCP-Pools |
| [src/Inventory.tsx](src/Inventory.tsx) und [src/Team.tsx](src/Team.tsx) | Bestand, Anmeldung, Konten, Rechte und Live-Verbindung |
| [server/app.ts](server/app.ts) und [server/auth.ts](server/auth.ts) | API, Autorisierung, LDAPS und OIDC |
| [server/schema.sql](server/schema.sql) und [server/db.ts](server/db.ts) | Datenbankschema, Transaktionen und Audit-Kette |
| [server/archive.ts](server/archive.ts) | Archivierung und Abgleich mit Objektversionen |
| [src/pdf.ts](src/pdf.ts) und [src/report.ts](src/report.ts) | PDF mit Seitenumbrüchen, CSV und JSON |

## Rollen

Ausgangsrechte nach der ersten Migration. Administratoren können die ersten drei Rechte für die übrigen Rollen ändern. Das Verwaltungsrecht bleibt der Administratorrolle vorbehalten.

| Rolle | Bestand lesen und exportieren | Bestand schreiben und ersetzen | Audit lesen und prüfen | Konten und Rechte verwalten |
|---|:---:|:---:|:---:|:---:|
| viewer | ✓ | – | – | – |
| editor | ✓ | ✓ | – | – |
| auditor | ✓ | – | ✓ | – |
| admin | ✓ | ✓ | ✓ | ✓ |

Audit-Details enthalten historische Netzdaten. Das Prüfungsrecht entsprechend restriktiv vergeben. Geänderte Konten und Rollen verlieren ihre bisherigen Sitzungen. Änderungen an externen Gruppen werden bei erneuter Anmeldung übernommen. Die maximale Sitzungsdauer beträgt eine Stunde.

### Anmeldung und Audit

- **Lokale Konten** verwenden scrypt für Passwörter und serverseitige Sitzungen. Beim Passwortwechsel enden die bestehenden Sitzungen des Kontos.
- **Active Directory** verwendet einen direkten LDAPS-Bind und ordnet Gruppen über `memberOf` zu. **SSO** verwendet OpenID Connect mit Authorization Code Flow, PKCE, State und Nonce. Die Einrichtung ist im [Identitätskapitel](docs/operations.md#identität) beschrieben.
- **Audit** protokolliert fachliche Änderungen in einer HMAC-SHA-256-Kette. Die Laufzeitrolle darf keine Audit-Zeilen ändern oder löschen. Für externe Aufbewahrung müssen S3 Object Lock, Rollen und Frist eingerichtet werden. Die lokale Prüfung allein belegt keine zertifizierte Revisionssicherheit. [Archiv einrichten und prüfen](docs/operations.md#audit).
- **Wiederherstellung** benötigt zusätzlich zur Netzsicherung ein Datenbank-Backup und den separaten Audit-Schlüssel. [Wiederherstellungsplan](docs/operations.md#wiederherstellung).

## GitHub Actions

[CI-Läufe](https://github.com/wm87/netkit/actions/workflows/check.yml) · [Manuelles Deployment](https://github.com/wm87/netkit/actions/workflows/deploy.yml)

Bei Push und Pull Request starten Jobs für Windows, macOS 15 (Apple Silicon) und Linux. Linux startet zusätzlich einen temporären PostgreSQL-Dienst, den echten Teamserver und getrennte Browserprofile für Rollen-, Freigabe- und Synchronisationstests. Das Build-Artefakt steht bei erfolgreichem Linux-Job 14 Tage zum Download bereit.

Der CI-Server endet mit dem Job. Für den Dauerbetrieb installiert der manuelle Workflow das geprüfte Image auf einem separat bereitgestellten Linux-Host mit eigenem Runner. Details und Voraussetzungen stehen im [Deployment-Kapitel](docs/operations.md#deployment).

### Veröffentlichung der Demo

Bei jedem Push auf `main` prüft [NetKit CI](https://github.com/wm87/netkit/actions/workflows/check.yml) die neue Version. Nach erfolgreichen Windows- und Linux-Prüfungen einschließlich Browser- und PostgreSQL-Tests veröffentlicht **Publish live demo** den getesteten Build auf [GitHub Pages](https://wm87.github.io/netkit-demo/). Hostless wartet zusätzlich auf den Docker-Test mit vier Rollen und automatischem Reset. Der separate [macOS-Workflow](https://github.com/wm87/netkit/actions/workflows/macos.yml) prüft Tests, Typen und Build unabhängig. Wartezeiten und Fehler auf macOS blockieren die Demos nicht. Pull Requests und andere Branches starten keine Veröffentlichung.

```mermaid
flowchart LR
    Push["Push auf main"] --> CI["Tests und Build"]
    CI -->|Erfolg| Check["Demo-Artefakt prüfen"]
    Check --> Repo["wm87/netkit-demo"]
    Repo --> Pages["GitHub Pages"]
    Pages --> Verify["Commit und Startseite prüfen"]
```

Der Veröffentlichungsjob übernimmt ausschließlich die freigegebenen statischen Dateien. Das [Demo-Repository](https://github.com/wm87/netkit-demo) behält seine eigene README und Vorschau. Die geschützte Umgebung `live-demo` gibt den Deploy-Key nur für `main` frei. Der Workflow vergleicht den ausgelieferten [Versionsnachweis](https://wm87.github.io/netkit-demo/release.json) und die Startseite mit dem getesteten Build. Bei mehreren schnellen Pushes hat der jüngste Stand Vorrang.

- **Lokal testen** – `npm run build:demo` erzeugt `.demo/`. Anschließend prüft `node scripts/demo.js` DHCP, VLAN, das Zurücksetzen nach einem Neuladen und den PDF-Export im Offlinebetrieb.
- **Veröffentlichung wiederholen** – Unter Actions → NetKit CI → Run workflow den Branch `main` auswählen. Ein bereits veröffentlichter identischer Stand benötigt keinen zusätzlichen Commit.
- **Zurückrollen** – Die fehlerhafte Änderung in einem neuen Commit auf `main` rückgängig machen. Damit durchläuft auch die Korrektur alle Prüfungen.
- **Team-Demo** – GitHub Actions gibt den aktuellen Commit auf `main` erst nach erfolgreichen Plattform-, Integrations- und Containerprüfungen für Hostless frei. Bei einem Deployment- oder Prüfungsfehler fordert der Workflow den letzten bestätigten Stand erneut an und prüft die Wiederherstellung. [Live-Status](https://wm87-netkit-team.hostless.app/health) · [Ablauf und Rollback](docs/team-demo.md#hostless-free)
- **Ersatzinstanz** – Die [separate Render-Demo](https://wm87-netkit-team.onrender.com/) erhält nach erfolgreichen Tests denselben Quellstand. Sie hat einen eigenen Testbestand und kann nach Inaktivität eine Startminute benötigen.
- **Regulärer Teamserver** – Für eigene persistente Datenbanken bleibt das Deployment ein getrennter, manueller Workflow.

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
| `npm run replica:test` | Temporäres PostgreSQL-Paar mit Replikations- und Schreibschutztest |
| `npm run replica:init` | Neues lokales Datenbankpaar mit separaten Zugangsdaten einrichten |
| `npm run replica:status` | Replikationsstand und Lesemodus prüfen |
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
