// Playing a friend by link, for the version on the open web: no account, no server of our own.
// The link holds a secret code. Both phones look each other up at a public message relay (MQTT), then connect straight to
// each other (WebRTC). If a network won't allow that, the relay carries the match instead, a little slower.
// Everything sent through the relay is encrypted with the code, so whoever runs it can't read or fake it.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const utf = new TextEncoder(), text = new TextDecoder(), MAX = 16000, SILENT = 350; // ms without a word before the relay steps in
export const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(16)); return [...r].map(n => a[n % a.length]).join(''); };
export const isCode = s => /^[a-z0-9]{16}$/.test(s);

// ---------- just enough MQTT 3.1.1 to join one topic and pass notes ----------
const str = s => { const b = utf.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body) { const n = []; let l = body.length; do { n.push(l % 128 + (l > 127 ? 128 : 0)); l = l >> 7; } while (l); const p = new Uint8Array(1 + n.length + body.length); p[0] = type; p.set(n, 1); p.set(body, 1 + n.length); return p; }
function relay(url, topic, hear) {
  let ws, ready = false, over = false, wait = 1000, beat, heard = 0, buf = new Uint8Array(0);
  const open = () => {
    if (over) return; clearTimeout(beat); ready = false; buf = new Uint8Array(0); try { ws = new WebSocket(url, 'mqtt'); } catch { return; } const me = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = () => me.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('rod' + Math.random().toString(36).slice(2, 14))]));
    ws.onmessage = e => {
      heard = Date.now(); const d = new Uint8Array(e.data), j = new Uint8Array(buf.length + d.length); j.set(buf); j.set(d, buf.length); buf = j;
      for (;;) {
        let i = 1, len = 0, k = 1, b; if (buf.length < 2) break; do { b = buf[i++]; len += (b & 127) * k; k *= 128; } while (b & 128 && i < buf.length && i < 5); if (buf.length < i + len || b & 128) break;
        const type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) { if (body[1]) { me.close(); break; } me.send(packet(0x82, [0, 1, ...str(topic), 0])); } else if (type === 9) { ready = true; wait = 1000; } else if (type === 3) { const n = body[0] << 8 | body[1]; if (text.decode(body.slice(2, 2 + n)) === topic) hear(body.slice(2 + n)); }
      }
    };
    ws.onclose = () => { if (me !== ws) return; ready = false; clearInterval(beat); if (!over) setTimeout(open, wait = Math.min(wait * 1.6, 8000)); };
    clearInterval(beat); heard = Date.now(); beat = setInterval(() => { if (Date.now() - heard > 45000) { me.close(); return; } if (me.readyState === 1) me.send(packet(0xc0, [])); }, 15000);
  };
  open(); const head = str(topic);
  return { get ready() { return ready; }, send(bytes) { /* on a slow line, skip a picture sooner than queue it: old news only gets older */ if (!ready || ws.readyState !== 1 || ws.bufferedAmount > 2500) return; const p = new Uint8Array(head.length + bytes.length); p.set(head); p.set(bytes, head.length); ws.send(packet(0x30, p)); }, wake() { wait = 1000; const old = ws; open(); try { old?.close(); } catch {} }, close() { over = true; clearInterval(beat); try { ws?.close(); } catch {} } };
}

// ---------- two phones, one code ----------
// Tells onState: 'relay' (looked up), 'full' (someone else took the place), 'met' (with what the friend said about himself).
// What it gives back works like a room in net.js: presence(), onPeers(), leave().
export async function meet({ code, host, hello, onState }) {
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', utf.encode(s))), topic = 'rodhockey/' + [...(await hash('topic ' + code)).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', await hash('key ' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const me = newCode(), other = host ? 'guest' : 'host', fns = new Set(), seen = new Set(); let friend = null, met = false, over = false, mine = {}, theirs = {}, pc = null, dc = null, heardDirect = 0, heardMe = 0, broke = 0, echo = null, ping = 0, lastRelay = 0, tried = 0, offer = null, count = 0, told = false;
  const peers = () => [{ peer: host ? 'host' : 'guest', sameTab: true, kind: 'viewer', presence: mine }, ...(met ? [{ peer: other, sameTab: false, kind: 'viewer', presence: theirs }] : [])];
  const tell = () => { for (const f of fns) f({ peers: peers(), joined: [], updated: [], left: [] }); };
  const lines = (globalThis.__relays || RELAYS).map(u => relay(u, topic, hear));
  async function post(o) { // one note through every relay we have; the other side drops the copies
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf.encode(JSON.stringify({ ...o, from: me, to: friend, host, i: ++count })))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); for (const l of lines) l.send(b);
  }
  async function hear(b) {
    if (over || b.length < 29 || b.length > MAX) return; let o; try { o = JSON.parse(text.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return; }
    if (over || o.from === me || o.host === host || typeof o.from !== 'string') return; const id = o.from + o.i; if (seen.has(id)) return; seen.add(id); if (seen.size > 400) seen.delete(seen.values().next().value);
    if (friend && o.from !== friend) { if (host && o.k === 'hi') { const keep = friend; friend = o.from; post({ k: 'full' }); friend = keep; } return; } // the place is taken
    if (o.k === 'full') { if (o.to === me && !met) onState('full'); return; } if (o.to && o.to !== me) return;
    if (!friend) { friend = o.from; greet(); }
    if (o.k === 'hi') { theirs = { ...theirs, hello: o.hello }; if (o.to === me && !met) { met = true; onState('met', o.hello); if (host) direct(); } }
    else if (o.k === 'offer' && !host) answer(o.sdp); else if (o.k === 'answer' && host && pc?.signalingState === 'have-local-offer') pc.setRemoteDescription({ type: 'answer', sdp: String(o.sdp) }).catch(() => {});
    else if (o.k === 'm') take(o.p);
  }
  const take = (p, straight) => {
    if (!p || typeof p !== 'object') return; const t = performance.now(); if (straight) heardDirect = Date.now(); if (p.d !== 0) heardMe = Date.now(); // d: whether he hears me directly
    if (Number.isFinite(p.q) && !(echo?.[0] >= p.q)) echo = [p.q, t]; if (Array.isArray(p.r) && p.r.every(Number.isFinite)) { const n = t - p.r[0] - p.r[1]; if (n >= 0 && n < 9000) ping += (n - ping) * (ping ? 0.1 : 1); }
    theirs = { ...theirs, ...p }; if (met) tell(); };
  const greet = () => post({ k: 'hi', hello });
  // straight to each other
  const gathered = q => new Promise(r => { if (q.iceGatheringState === 'complete') return r(); q.addEventListener('icegatheringstatechange', () => q.iceGatheringState === 'complete' && r()); setTimeout(r, 1800); });
  function wire(ch) { dc = ch; heardMe = 0; ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > MAX) return; try { take(JSON.parse(e.data), true); } catch {} }; }
  async function direct() {
    if (over || typeof RTCPeerConnection === 'undefined') return; tried = Date.now(); try { pc?.close(); const q = pc = new RTCPeerConnection({ iceServers: STUN }); wire(q.createDataChannel('rod', { ordered: false, maxRetransmits: 0 })); await q.setLocalDescription(await q.createOffer()); await gathered(q); if (q !== pc || over) return; offer = q.localDescription.sdp; post({ k: 'offer', sdp: offer }); } catch {}
  }
  async function answer(sdp) {
    if (typeof RTCPeerConnection === 'undefined' || sdp === offer) return; offer = sdp; try { pc?.close(); const q = pc = new RTCPeerConnection({ iceServers: STUN }); q.ondatachannel = e => wire(e.channel); await q.setRemoteDescription({ type: 'offer', sdp: String(sdp) }); await q.setLocalDescription(await q.createAnswer()); await gathered(q); if (q === pc && !over) { post({ k: 'answer', sdp: q.localDescription.sdp }); } } catch {}
  }
  // Direct counts only while it works both ways: I hear him, and he says he hears me. A line can die in one direction.
  const hearing = () => dc?.readyState === 'open' && Date.now() - heardDirect < SILENT, isDirect = () => hearing() && Date.now() - heardMe < SILENT;
  const beat = setInterval(() => {
    if (!told && lines.some(l => l.ready)) { told = true; onState('relay'); }
    if (!met || !isDirect()) greet();
    if (isDirect()) broke = 0; else broke ||= Date.now();
    if (host && met && !isDirect() && (!tried || Date.now() - broke > 4000)) { if (pc?.signalingState === 'have-local-offer' && offer && Date.now() - tried < 7000) post({ k: 'offer', sdp: offer }); else if (Date.now() - tried > 9000) direct(); }
  }, 1000);
  let hid = 0; const back = () => { if (document.hidden) hid = Date.now(); else if (Date.now() - hid > 2500) for (const l of lines) l.wake(); }; // a phone puts the line to sleep while you send the link; don't trust it afterwards
  document.addEventListener('visibilitychange', back);
  return {
    get direct() { return isDirect(); }, get ping() { return Math.round(ping); }, get connected() { return isDirect() || lines.some(l => l.ready); },
    async presence(p) {
      mine = { ...mine, ...p }; if (!met || over) return; const s = JSON.stringify({ ...p, d: hearing() ? 1 : 0, q: Math.round(performance.now()), r: echo && [echo[0], Math.round(performance.now() - echo[1])] });
      if (dc?.readyState === 'open' && dc.bufferedAmount < 8000) try { dc.send(s); } catch {}
      if (!isDirect() && Date.now() - lastRelay > 60) { lastRelay = Date.now(); post({ k: 'm', p: JSON.parse(s) }); } // the relay is shared with others, so go easy on it
    },
    onPeers(f) { fns.add(f); Promise.resolve().then(() => fns.has(f) && f({ peers: peers(), joined: [], updated: [], left: [] })); return () => fns.delete(f); },
    async leave() { if (over) return; over = true; clearInterval(beat); document.removeEventListener('visibilitychange', back); setTimeout(() => { try { pc?.close(); } catch {} for (const l of lines) l.close(); }, 300); },
  };
}
