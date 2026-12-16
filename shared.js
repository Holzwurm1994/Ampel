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

  /* ---- Zielscheibe (SVG) ----
     Höchster Skalenwert = Mitte, niedrigster = außen. */
  const ZR = 150;
  function zAngle(i, n) { return (-90 + (i + 0.5) * 360 / n) * Math.PI / 180; }
  function hash(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  /* opts: n, min, max, dots:[{i,v,key}], means:[m|null] */
  function target(o) {
    const n = Math.max(1, o.n | 0), min = o.min ?? 1, max = o.max ?? 5, steps = Math.max(2, max - min + 1), parts = [];
    const rad = v => ((max - v) + 0.5) / steps * ZR;
    const pt = (i, v, da, dr) => { const a = zAngle(i, n) + (da || 0), r = Math.max(0, rad(v) + (dr || 0)); return [Math.cos(a) * r, Math.sin(a) * r]; };
    for (let k = 0; k < steps; k++) {
      const r = ZR * (steps - k) / steps, cls = k === steps - 1 ? 'zrc' : (k % 2 ? 'zrb' : 'zra');
      parts.push(`<circle r="${r.toFixed(1)}" class="zr ${cls}"/>`);
    }
    for (let i = 0; i < n; i++) {
      const a = (-90 + i * 360 / n) * Math.PI / 180;
      parts.push(`<line x1="0" y1="0" x2="${(Math.cos(a) * ZR).toFixed(1)}" y2="${(Math.sin(a) * ZR).toFixed(1)}" class="zl"/>`);
    }
    const band = ZR / steps;
    (o.dots || []).forEach(d => {
      const h = hash(d.key + '|' + d.i), span = Math.PI * 2 / n;
      const [x, y] = pt(d.i, d.v, ((h % 1000) / 1000 - 0.5) * span * 0.7, ((Math.floor(h / 1000) % 100) / 100 - 0.5) * band * 0.6);
      parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.min(5.5, band * 0.32).toFixed(1)}" class="zd"/>`);
    });
    const ms = o.means || [];
    if (ms.some(m => m != null)) {
      const pts = ms.map((m, i) => m == null ? null : pt(i, m));
      const ok = pts.filter(Boolean);
      if (n >= 3 && ok.length === n) parts.push(`<polygon class="zm" points="${ok.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ')}"/>`);
      pts.forEach(p => { if (p) parts.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="8" class="zmd"/>`); });
    }
    for (let i = 0; i < n; i++) {
      const a = zAngle(i, n), x = Math.cos(a) * (ZR + 16), y = Math.sin(a) * (ZR + 16);
      parts.push(`<g class="znum"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12"/><text x="${x.toFixed(1)}" y="${(y + 4.5).toFixed(1)}" text-anchor="middle">${i + 1}</text></g>`);
    }
    return `<svg viewBox="-172 -172 344 344" class="zsvg" role="img" aria-label="Zielscheibe">${parts.join('')}</svg>`;
  }
  /* Farbe für einen Skalenwert: rot (niedrig) bis grün (hoch) */
  function zColor(v, min, max) { const t = max > min ? (v - min) / (max - min) : 1; return `hsl(${Math.round(t * 135)} 68% ${t > .4 && t < .7 ? 46 : 44}%)`; }

  return { PREFIX, code, store, cleanRoom, esc, json, connect, target, zColor };
})();
