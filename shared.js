/* Gemeinsame Funktionen für Schüler- und Lehrer-App */
window.AMPEL = (() => {
  const CFG = window.AMPEL_CONFIG || { brokers: ['wss://broker.hivemq.com:8884/mqtt'], student: {} };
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
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function json(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  /* Verbindung; opts = {brokers, username, password}. Wechselt bei Fehlern auf den nächsten Server. */
  function connect(onConnect, onStatus, opts) {
    opts = opts || {};
    const list = (opts.brokers && opts.brokers.length) ? opts.brokers : CFG.brokers;
    const user = opts.username !== undefined ? opts.username : (CFG.student || {}).username;
    const pass = opts.password !== undefined ? opts.password : (CFG.student || {}).password;
    let i = 0, client = null, fails = 0, stopped = false;
    function start() {
      if (stopped) return;
      if (!window.mqtt) { onStatus('offline', 'Keine Internetverbindung'); setTimeout(start, 4000); return; }
      onStatus('wait', 'Verbinde …');
      const o = { clientId: 'ampel_' + code(10), clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 8000 };
      if (user) { o.username = user; o.password = pass || ''; }
      client = mqtt.connect(list[i], o);
      client.on('connect', () => { fails = 0; onStatus('on', 'Verbunden'); onConnect(client); });
      client.on('reconnect', () => onStatus('wait', 'Verbinde erneut …'));
      client.on('offline', () => onStatus('offline', 'Keine Verbindung'));
      client.on('error', err => {
        fails++;
        if (err && /auth|Not authorized|Bad user/i.test(String(err.message))) onStatus('offline', 'Server-Anmeldung fehlgeschlagen');
        if (fails >= 2 && list.length > 1) {
          try { client.end(true); } catch (e) {}
          i = (i + 1) % list.length; fails = 0; setTimeout(start, 500);
        }
      });
    }
    start();
    return {
      get client() { return client; },
      end() { stopped = true; try { client && client.end(true); } catch (e) {} }
    };
  }

  return { PREFIX, code, store, cleanRoom, esc, json, connect };
})();
