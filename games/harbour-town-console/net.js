/* Online play. Each player publishes one small object about themselves and everyone sees everyone's latest, so a lost message is
   healed by the next one. Two ways to carry it: browser to browser (PeerJS, used by the web app; the host passes messages on), or the
   live room of the page that Claude hosts, which admits people who are signed in and invited to it. */
(function (G) {
  const ABC = 'BCDFGHJKLMNPRSTVWXZ', rnd = n => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a]; };
  const code = () => rnd(4).map(v => ABC[v % ABC.length]).join(''), tidy = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), id = () => rnd(3).map(v => v.toString(36)).join('').slice(0, 14);
  const options = {}; // PeerJS server settings; empty means its public one
  const inClaude = () => !!(G.claude && G.claude.use);
  let lib = null; const load = () => G.Peer ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error('library')); }; document.head.append(s); });

  /* o: { code, host, id, change(), status(kind) } -> { all: Map of id -> { s, on }, set(state), leave() } */
  function open(o) {
    const all = new Map(), S = { all, code: o.code, set, leave, live: false }; let mine = null, due = 0, timer = 0, shut = false, send = () => { };
    const put = (i, s, on) => { if (typeof i !== 'string' || i.length > 24 || i === o.id || !s || typeof s !== 'object' || all.size > 11 && !all.has(i)) return; const e = all.get(i); all.set(i, { s, on: on ?? true, t: Date.now() }); if (!e || e.s !== s) ping(); };
    let pinged = 0; const ping = () => { if (!pinged) pinged = setTimeout(() => { pinged = 0; if (!shut) o.change(); }, 0); };
    function set(s) { mine = JSON.parse(JSON.stringify(s)); const w = Math.max(0, due - Date.now()); if (!timer) timer = setTimeout(() => { timer = 0; due = Date.now() + 90; if (!shut && mine) send(mine); }, w); }
    let bye = () => { }; function leave() { if (shut) return; if (mine) { clearTimeout(timer); send({ ...mine, bye: 1 }); } shut = true; setTimeout(bye, 250); }
    const fail = k => { if (!shut) o.status(k); }, ready = () => { S.live = true; if (!shut) { o.status('ready'); if (mine) send(mine); } };

    if (inClaude()) (async () => {
      const room = await Promise.race([G.claude.use('room'), new Promise(r => setTimeout(r, 15000, null))]); if (shut) return; if (!room) return fail('members');
      let r; try { r = await room.join('golf-' + o.code.toLowerCase()); } catch (e) { return fail(e && e.code === 'not_granted' || e && e.code === 'not_permitted' ? 'members' : 'network'); } if (shut) return r.leave();
      bye = () => r.leave().catch(() => { }); send = s => r.presence({ g: s }).catch(() => { });
      r.onPeers(c => { const on = new Set(); for (const p of c.peers) { const g = p.presence && p.presence.g; if (p.sameTab || p.kind !== 'viewer' || !g) continue; on.add(g.id); const e = all.get(g.id); if (!e || e.s !== g || !e.on) put(g.id, g); } for (const [i, e] of all) if (!on.has(i) && e.on) { e.on = false; ping(); } }, e => fail(e.code === 'not_granted' ? 'members' : 'network')); ready();
    })().catch(() => fail('network'));
    else load().then(() => {
      if (shut) return; const name = c => 'harbour-showdown-' + c, P = new G.Peer(o.host ? name(o.code) : undefined, options), conns = new Map(); let link = null, opened = false, tries = 0;
      const beat = setInterval(() => { const now = Date.now(); if (o.host) { for (const [, e] of all) { const on = now - e.t < 9000; if (on !== e.on) { e.on = on; ping(); } } cast({ on: [...all].filter(e => e[1].on).map(e => e[0]) }); } else if (link && link.open) { if (mine) link.send({ i: o.id, s: mine }); if (now - heard > 9000 && S.up) { S.up = false; for (const e of all.values()) e.on = false; ping(); } } }, 2500);
      let heard = Date.now(); const cast = (m, not) => { for (const c of conns.keys()) if (c !== not && c.open) c.send(m); };
      bye = () => { clearInterval(beat); P.destroy(); };
      P.on('disconnected', () => { if (!shut) setTimeout(() => { if (!shut && !P.destroyed) P.reconnect(); }, 1500); });
      if (o.host) {
        send = s => cast({ i: o.id, s });
        P.on('open', () => { if (!opened) { opened = true; ready(); } });
        P.on('connection', c => { if (conns.size > 9) return c.close(); conns.set(c, 1); c.on('open', () => { if (mine) c.send({ i: o.id, s: mine }); for (const [i, e] of all) c.send({ i, s: e.s }); }); c.on('data', m => { if (m && m.i && m.s) { put(m.i, m.s); cast({ i: m.i, s: m.s }, c); } }); c.on('close', () => conns.delete(c)); c.on('error', () => conns.delete(c)); });
      } else {
        send = s => { if (link && link.open) link.send({ i: o.id, s }); };
        const dial = () => { if (shut || P.destroyed) return; const c = link = P.connect(name(o.code), { reliable: true }); let up = false; const lost = () => { if (c !== link || shut) return; link = null; if (S.up) { S.up = false; for (const e of all.values()) e.on = false; ping(); } setTimeout(dial, 2500); }; setTimeout(() => { if (!up && c === link) { c.close(); lost(); if (!opened && ++tries > 3) fail('nogame'); } }, 9000);
          c.on('open', () => { up = S.up = true; heard = Date.now(); if (!opened) { opened = true; ready(); } else if (mine) send(mine); });
          c.on('data', m => { heard = Date.now(); S.up = true; if (m && m.i && m.s) put(m.i, m.s); else if (m && Array.isArray(m.on)) for (const [i, e] of all) { const on = e.s.host ? true : m.on.includes(i); if (on !== e.on) { e.on = on; ping(); } } }); c.on('close', lost); c.on('error', lost); };
        P.on('open', () => { if (!link) dial(); });
      }
      P.on('error', e => { if (e.type === 'unavailable-id') { shut || o.status('taken'); } else if (e.type === 'peer-unavailable') { if (!opened) fail('nogame'); } else if (e.type === 'browser-incompatible') fail('browser'); else if (!opened) fail('network'); });
    }, () => fail('network'));
    return S;
  }
  G.Net = { open, code, tidy, id, options, inClaude };
})(window);
