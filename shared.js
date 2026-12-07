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

  /* Ersatz-Download der MQTT-Bibliothek, falls das erste Netz (unpkg) blockiert ist */
  function ensureMqtt() {
    if (window.mqtt || document.getElementById('mqtt-fallback')) return;
    const s = document.createElement('script');
    s.id = 'mqtt-fallback';
    s.src = 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';
    document.head.appendChild(s);
  }

  /* Verbindung zu ALLEN Servern gleichzeitig.
     Senden geht an alle, Empfangen von allen (doppelte Nachrichten werden aussortiert).
     So sehen sich Lehrkraft und Schüler auch dann, wenn ein Server ausfällt. */
  function connect(onConnect, onStatus, opts) {
    opts = opts || {};
    const list = (opts.brokers && opts.brokers.length) ? opts.brokers : CFG.brokers;
    const user = opts.username !== undefined ? opts.username : (CFG.student || {}).username;
    const pass = opts.password !== undefined ? opts.password : (CFG.student || {}).password;
    let clients = [], handlers = [], stopped = false, recent = new Map(), authFail = false;

    const facade = {
      get connected() { return clients.some(c => c.connected); },
      publish(t, m, o) { clients.forEach(c => { try { c.publish(t, m, o || {}); } catch (e) {} }); },
      subscribe(t) { clients.forEach(c => { try { c.subscribe(t, { qos: 1 }); } catch (e) {} }); },
      unsubscribe(t) { clients.forEach(c => { try { c.unsubscribe(t); } catch (e) {} }); },
      on(ev, fn) { if (ev === 'message') handlers.push(fn); return facade; },
      removeAllListeners(ev) { if (ev === 'message') handlers = []; }
    };

    function report() {
      if (stopped) return;
      const n = clients.filter(c => c.connected).length;
      if (n) onStatus('on', 'Verbunden');
      else if (authFail) onStatus('offline', 'Server-Anmeldung fehlgeschlagen');
      else onStatus(navigator.onLine === false ? 'offline' : 'wait', navigator.onLine === false ? 'Kein Internet' : 'Verbinde …');
    }
    function dispatch(t, m) {
      const s = String(m), key = t + '|' + s, now = Date.now();
      if (recent.has(key) && now - recent.get(key) < 4000) return;
      recent.set(key, now);
      if (recent.size > 500) { for (const [k, v] of recent) if (now - v > 4000) recent.delete(k); }
      handlers.forEach(fn => { try { fn(t, s); } catch (e) {} });
    }
    function start() {
      if (stopped) return;
      if (!window.mqtt) { ensureMqtt(); onStatus('offline', 'Lade …'); setTimeout(start, 1500); return; }
      clients = list.map(b => {
        const url = typeof b === 'string' ? b : b.url;
        const o = { clientId: 'ampel_' + code(10), clean: true, keepalive: 20, reconnectPeriod: 3000, connectTimeout: 10000, resubscribe: true };
        if (typeof b === 'object' && b.username) { o.username = b.username; o.password = b.password || ''; }
        else if (user) { o.username = user; o.password = pass || ''; }
        const c = mqtt.connect(url, o);
        c.on('connect', () => { authFail = false; report(); try { onConnect(facade); } catch (e) {} });
        c.on('reconnect', report);
        c.on('offline', report);
        c.on('close', report);
        c.on('error', err => { if (err && /auth|Not authorized|Bad user/i.test(String(err.message))) authFail = true; report(); });
        c.on('message', dispatch);
        return c;
      });
      report();
    }
    /* Nach Bildschirmsperre, App-Wechsel oder Netzwechsel sofort neu verbinden */
    function wake() {
      if (stopped) return;
      clients.forEach(c => { if (!c.connected && !c.reconnecting && !c.disconnecting) { try { c.reconnect(); } catch (e) {} } });
      report();
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
    addEventListener('online', wake);
    addEventListener('pageshow', wake);
    addEventListener('offline', report);
    setInterval(() => { if (!document.hidden) wake(); }, 15000);

    start();
    return {
      get client() { return facade; },
      end() { stopped = true; clients.forEach(c => { try { c.end(true); } catch (e) {} }); }
    };
  }

  return { PREFIX, code, store, cleanRoom, esc, json, connect };
})();
