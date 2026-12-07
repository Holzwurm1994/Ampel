/* Server-Einstellungen für die Schüler-App.
   Standard: kostenlose öffentliche Test-Server (keine Anmeldung nötig).
   Eigener EU-Server (z. B. HiveMQ Cloud, Region Frankfurt):
   - brokers: ['wss://DEIN-CLUSTER.s1.eu.hivemq.cloud:8884/mqtt']
   - student: Zugangsdaten des Schüler-Benutzers (siehe README.md).
   Die Lehrer-Zugangsdaten stehen NICHT hier, sondern werden nur
   auf deinem Gerät im Lehrerbereich unter „Server“ eingetragen. */
window.AMPEL_CONFIG = {
  /* Alle Server werden gleichzeitig genutzt. shiftr.io läuft über Port 443
     und funktioniert deshalb auch in Schulnetzen, die andere Ports sperren. */
  brokers: [
    { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt'
  ],
  student: { username: '', password: '' }
};
