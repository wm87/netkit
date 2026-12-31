# Netzprofile und Synchronisierung

[README](../README.md) · [Betrieb](operations.md) · [Implementierung](../server/connectors.ts)

Der Browser erzeugt unter **Subnetting Suite → IPAM → Schnittstellen** eine Vorschau und eine JSON-Profilvorlage ohne Geheimnisse. Der separate Node-Prozess liest lokal konfigurierte Ziele und die PostgreSQL-Datenbank. Er läuft außerhalb der öffentlichen Demos. Er benötigt keine kostenpflichtige Cloud-Schnittstelle. Für die Anbindung sind eigene erreichbare Testsysteme, passende Berechtigungen und die [Lizenz](../LICENSE) erforderlich.

## Inbetriebnahme im privaten Testnetz

1. Teamserver einrichten und migrieren. Ein Backup der Datenbank und der Zielkonfiguration anlegen. Ein separates Konto im jeweiligen Ziel mit minimalen Rechten verwenden.
2. Unter **Schnittstellen** den Mandanten und die VRF wählen. Vorlage als `.private/targets.json` speichern. Alle ungenutzten Profile entfernen. Für jeden Adressraum die Ziel-IDs prüfen. Eine leere VRF im lokalen Profil ordnet sich über `vrfId: null` der globalen Routingtabelle zu. Ein Profil arbeitet jeweils mit genau einem Mandanten und einer VRF.
3. `.private/sync.env` anlegen. Zugriffsrechte auf das Dienstkonto beschränken. Die Namen der Tokenvariablen müssen mit `NETKIT_TARGET_` beginnen. Niemals echte Schlüssel in das Profil, die README oder einen Screenshot eintragen.
4. Mit `npm run team:sync` einen Prüflauf ausführen. Er liest die Zielsysteme und prüft Kea über `config-test`. Er speichert keine Änderungen. Erst nach fachlicher Prüfung die Übernahme starten.

Beispiel für ein einzelnes NetBox-Profil in `.private/targets.json`

```json
[
  {
    "type": "netbox",
    "tenant": "Lab",
    "vrf": "Blue",
    "url": "https://netbox.example.invalid/api/",
    "secret": "NETKIT_TARGET_NETBOX",
    "tenantId": 2,
    "vrfId": 4,
    "direction": "pull",
    "site": "Import"
  }
]
```

Beispiel für `.private/sync.env` mit Platzhaltern

```dotenv
NETKIT_TARGETS=.private/targets.json
NETKIT_SYNC_SECONDS=300
NETKIT_TARGET_NETBOX="Bearer <v2-token>"
NETKIT_TARGET_PHPIPAM="<app-token>"
NETKIT_TARGET_KEA="Basic <base64-credentials>"
```

| Befehl | Wirkung |
|---|---|
| `npm run team:sync` | Vorschau für alle eingetragenen Profile |
| `npm run team:sync -- --apply` | Einmalig schreiben |
| `npm run team:sync -- --apply --watch` | Wiederholen, standardmäßig alle fünf Minuten nach Ende des letzten Durchlaufs. Mit Strg+C beenden. |

Node liest zuerst die Teamumgebung und anschließend die separate Sync-Konfiguration. Der Worker verwendet dieselbe Datenbank und denselben Audit-Schlüssel wie der Teamserver. Nur HTTPS oder die lokale IPv4-Loopback-Adresse sind erlaubt. Weiterleitungen werden abgelehnt. Eine PostgreSQL-Sperre verhindert konkurrierende Worker derselben Installation. Änderungen werden protokolliert. Remote-Aufrufe und lokale Datenbanktransaktionen sind nicht atomar. Bei einem Teilfehler den aktuellen Bestand und das Audit vor der Wiederholung prüfen.

## NetBox und phpIPAM

- [NetBox REST](https://netboxlabs.com/docs/netbox/integrations/rest-api/) verwendet den API-Stamm mit abschließendem `/api/`, die Ressource `ipam/prefixes/` und den vollständigen Authorization-Header. Für ältere Token das passende Schema `Token` konfigurieren. Der Client folgt der Seitennummerierung auf demselben Server.
- [phpIPAM](https://www.phpipam.net/api/api_documentation/) verwendet `/api/<app-id>/` mit dem Token im Header `token`. Im Profil `type` auf `phpipam` setzen und `tenantId` durch `sectionId` ersetzen. Die API muss lesbare Subnetzadressen liefern.
- `pull` importiert unbekannte Präfixe als Anträge. Die Beschreibung wird zum Namen, der konfigurierte Standort zum Ziel. Ein Konflikt bricht den gesamten lokalen Import dieses Profils ab. Bestehende Präfixe bleiben unverändert.
- `push` legt ausdrücklich freigegebene, gültige Präfixe an. Nur Beschreibungen mit passender NetKit-Markierung werden aktualisiert. Fremde Datensätze, umnummerierte Netze und abweichende Zuordnungen erfordern einen manuellen Abgleich. Der Worker löscht keine externen Präfixe.
- `both` kombiniert beide Richtungen. Die Synchronisation betrifft Präfixe und Beschreibungen. Hosts, VLAN-Objekte, DHCP-Pools und Berechtigungen werden nicht repliziert. Bei Bedarf weitere Ziele in eigenen Profilen verwalten.

## DHCPv6-PD mit ISC Kea

Ein Profil vom Typ `kea` enthält `tenant`, `vrf`, `url`, `secret` und die numerische `subnetId`. Als URL den bestehenden Kea-Control-Endpunkt für DHCPv6 angeben. In der Suite als Delegationsempfänger eine DUID wie `00:03:00:01:de:ad:be:ef:00:01` eintragen. Anträge zuerst freigeben. Freitext als Empfänger führt zum Abbruch der Bereitstellung.

Der Worker gruppiert die Präfixe nach DUID. Er liest die Konfiguration, aktualisiert im gewählten direkten `subnet6`-Eintrag die mit `user-context.netkit` für den Adressraum gekennzeichneten Reservierungen und erhält andere Reservierungen. Gleiche DUIDs in fremden Reservierungen stoppen die Übernahme. Vor `config-set` folgen `config-test` und eine erneute Prüfung auf parallele Änderungen. Der laufende DHCPv6-Dienst übernimmt die Konfiguration. Die dauerhafte Speicherung nach einem Neustart richtet sich nach dem Kea-Betriebsmodell. Der Worker überschreibt keine Konfigurationsdateien. Er verwaltet keine Lease-Daten. Bei vollständig leerem freigegebenem Kontext stoppt der Worker, um ein unbeabsichtigtes Leeren zu vermeiden.

[DHCPv6-Reservierungen in Kea](https://kea.readthedocs.io/en/stable/arm/dhcp6-srv.html) · [Kea-Steuerbefehle](https://kea.readthedocs.io/en/stable/arm/ctrl-channel.html)

## Linux-VRF

Das Profil `linux` verwendet `tenant`, `vrf`, `device`, eine freie numerische `table` ab 256 und `interfaces`. Das Ziel ist der Linux-Host des Workers. Eine Anwendung setzt mindestens ein freigegebenes Netz im gewählten Kontext voraus. Die Vorschau liest den Zustand über `ip -j -d link show`. Der Worker kann die VRF erzeugen, aktivieren und explizit angegebene Schnittstellen zuweisen. Fremde Master-Zuordnungen und abweichende Tabellen stoppen die Anwendung.

**Nur isolierte Laborschnittstellen verwenden.** Das Verschieben einer Schnittstelle kann bestehende Routen und die Verwaltungssitzung unterbrechen. Die Linux-Funktion benötigt iproute2 und geeignete Netzwerkrechte. Dem Webserver keine Netzwerkverwaltungsrechte geben. Die Änderungen betreffen den laufenden Kernel. Für den Neustart den Worker oder die bestehende Netzwerkverwaltung einsetzen. Für Windows und andere Unix-Systeme den Worker für diesen Teil auf einem separaten Linux-Testhost ausführen.

[Linux-Kernel-Dokumentation zu VRF](https://www.kernel.org/doc/html/v6.12/networking/vrf.html)

## Nachweise und Grenzen

Die [automatisierten Vertragstests](../tests/connectors.test.js) verwenden kontrollierte API-Antworten und einen simulierten iproute2-Aufruf. Sie prüfen unter anderem Zielabgrenzung, Wiederholung, Konflikte, Kea-Konfigurationsänderungen und den Schutz bereits zugewiesener Ports. Die Tests ersetzen keine Abnahme mit der konkreten Zielversion. Die öffentlichen Demos führen keine externen Schreiboperationen aus.
