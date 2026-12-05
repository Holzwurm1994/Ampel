/* Gemeinsame Funktionen für Schüler- und Lehrer-App */
window.AMPEL = (() => {
  const BROKERS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt'
  ];
  const PREFIX = 'schulampel-v1';
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function code(n) {
    const a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return Array.from(a, x => ALPHA[x % ALPHA.length]).join('');
  }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem('ampel-' + k));
      if (v === null) localStorage.removeItem('ampel-' + k);
      else localStorage.setItem('ampel-' + k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function cleanRoom(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  /* Verbindung mit automatischem Wechsel auf Ersatz-Server */
  function connect(onConnect, onStatus) {
    let i = 0, client = null, fails = 0;
    function start() {
      if (!window.mqtt) { onStatus('offline', 'Keine Internetverbindung'); setTimeout(start, 4000); return; }
      onStatus('wait', 'Verbinde …');
      client = mqtt.connect(BROKERS[i], {
        clientId: 'ampel_' + code(10), clean: true, keepalive: 30,
        reconnectPeriod: 3000, connectTimeout: 8000
      });
      client.on('connect', () => { fails = 0; onStatus('on', 'Verbunden'); onConnect(client); });
      client.on('reconnect', () => onStatus('wait', 'Verbinde erneut …'));
      client.on('offline', () => onStatus('offline', 'Keine Verbindung'));
      client.on('error', () => {
        fails++;
        if (fails >= 2) { /* zum Ersatz-Server wechseln */
          try { client.end(true); } catch (e) {}
          i = (i + 1) % BROKERS.length; fails = 0; setTimeout(start, 500);
        }
      });
    }
    start();
    return { get client() { return client; } };
  }

  return { PREFIX, code, store, cleanRoom, connect };
})();
