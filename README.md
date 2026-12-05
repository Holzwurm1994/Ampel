# Ampel im Unterricht

- Schüler-App: `index.html` (QR-Code scannen, Farbe wählen, optional „Was ist unklar?“ und Hilfe anfordern)
- Lehrerbereich: `lehrer.html` (PIN, Klassen, Runden mit Frage, Live-Auswertung, Hilfe-Warteschlange, Timer, Beamer-Ansicht, Verlauf)

## Eigener EU-Server (optional)

Standardmäßig laufen die anonymen Stimmen über öffentliche Test-Server. Für einen eigenen Server mit Passwort:

1. Kostenloses Konto bei HiveMQ Cloud anlegen, einen **Serverless**-Cluster in der Region **Frankfurt (eu-central-1)** erstellen.
2. Unter **Access Management** zwei Zugänge anlegen:
   - `schueler` mit einem beliebigen Passwort
   - `lehrer` mit einem starken Passwort
3. In `config.js` die WebSocket-Adresse des Clusters (`wss://…hivemq.cloud:8884/mqtt`) bei `brokers` und die `schueler`-Zugangsdaten bei `student` eintragen.
4. Im Lehrerbereich unter **Server** dieselbe Adresse und die `lehrer`-Zugangsdaten eintragen. Diese bleiben nur auf dem Lehrer-Gerät.

Hinweis: Die Schüler-Zugangsdaten stehen sichtbar in `config.js`. Sie schützen vor fremden Mitlesern, nicht vor Schülern mit eigener Software.
