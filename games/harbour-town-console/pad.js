/* Controller and keyboard play for the big screen: sticks and buttons in play, directions and select in menus, hints along the bottom. */
(function (G) {
  const X = 0, O = 1, SQ = 2, TR = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, CR = 8, OP = 9, UP = 12, DN = 13, LF = 14, RT = 15, TP = 17;
  const ring = p => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><g>${p}</g></svg>`, GL = { x: ring('<path d="M8 8l8 8M16 8l-8 8"/>'), o: ring('<circle cx="12" cy="12" r="4.8"/>'), q: ring('<path d="M8 8h8v8H8z"/>'), t: ring('<path d="M12 7l5 8.6H7z"/>'), d: ring('<path d="M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z"/>') };
  const key = k => `<kbd>${k}</kbd>`, hint = a => a.map(([g, t]) => `<span>${GL[g] || key(g)}${t}</span>`).join('');
  function create(A) {
    const $ = A.$, was = [], LAYERS = ['cal', 'set', 'wait', 'start', 'multi', 'lobby', 'card', 'shape', 'home']; let used = false, last = null, rep = 0, repK = -1, fy = 0, tt = 0, aimV = 0, shown = '', focus = null, keys = false;
    const layer = () => LAYERS.find(i => !$(i).hidden && (i !== 'home' || !$(i).classList.contains('busy')));
    const pads = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected && p.buttons.length > 9); } catch (e) { return []; } };
    const cubic = v => { const a = Math.abs(v); return a < .14 ? 0 : Math.sign(v) * Math.pow((a - .14) / .86, 2.1); };
    function rumble(ms, weak, strong) { const v = last && last.vibrationActuator; if (used && v && v.playEffect) try { const r = v.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong }); r && r.catch && r.catch(() => { }); } catch (e) { } }

    /* ---- menus ---- */
    const spots = l => [...$(l).querySelectorAll('button,select,input,.pick')].filter(e => !e.disabled && e.offsetParent && !e.closest('[hidden]') && e.tagName !== 'KBD' && !e.closest('claude-share'));
    function put(e) { if (!e) return; focus = e; document.querySelectorAll('.at').forEach(q => q !== e && q.classList.remove('at')); (e.type === 'radio' || e.type === 'checkbox' ? e.closest('label') : e).classList.add('at'); if (document.activeElement && document.activeElement !== e && document.activeElement !== document.body) document.activeElement.blur(); (e.closest('label') || e).scrollIntoView({ block: 'nearest' }); }
    function first(l) { const s = spots(l); return s.find(e => e.matches('[data-first]')) || s.find(e => e.classList.contains('go')) || s[0]; }
    function nav(dx, dy) { const l = layer(); if (!l) return; const s = spots(l); if (!s.includes(focus)) return put(first(l));
      if (dx && focus.tagName === 'SELECT') { const n = focus.options.length; focus.selectedIndex = (Math.max(0, focus.selectedIndex) + dx + n) % n; focus.dispatchEvent(new Event('change', { bubbles: true })); return; }
      if (dx && focus.dataset.turn) { focus.dispatchEvent(new CustomEvent('turn', { detail: dx })); return; }
      const R = e => (e.closest('label') || e).getBoundingClientRect(), a = R(focus), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let b = null, bd = 1e9; for (const e of s) { if (e === focus) continue; const r = R(e), x = Math.max(r.left, Math.min(ax, r.right)), y = Math.max(r.top, Math.min(ay, r.bottom)), ex = dx ? (r.left + r.width / 2 - ax) * dx : Math.abs(x - ax), ey = dy ? (r.top + r.height / 2 - ay) * dy : Math.abs(y - ay); if (dx && (ex < 4 || ey > a.height * .8) || dy && ey < 4) continue; const d = dx ? ex + ey * 3 : ey + ex * 1.6; if (d < bd) { bd = d; b = e; } } if (b) { put(b); A.ui(); } }
    function press(e) { if (e.tagName === 'SELECT') return nav(1, 0); if (e.type === 'text') return; e.click(); }
    function back(l) { const b = { set: 'ok', start: 'back', multi: 'mback', lobby: 'lleave', shape: 's1', cal: 'calx' }[l]; if (b) $(b).click(); }

    /* ---- buttons ---- */
    function hit(b, on) { // one press, from the controller or its key
      const l = layer(), m = A.mode; if (l === 'cal' && b === X) return A.calTap(performance.now());
      if (l === 'shape') { if (b === TR) $('s0').click(); else if ([X, O, SQ].includes(b)) $('s1').click(); return; }
      if (l) { if (b === X) { const s = spots(l); s.includes(focus) ? press(focus) : put(first(l)); } else if (b === O) back(l); else if (b === OP && l === 'set') back(l); else if (b === OP && l === 'home') $('opts').click(); else if (l === 'start' && (b === L1 || b === R1)) { const e = $('holes'); e.selectedIndex = (Math.max(0, e.selectedIndex) + (b === R1 ? 1 : -1) + e.options.length) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); } return; }
      if (b === X) { if (A.skip()) return; if (m === 'aim') return A.swing(on); }
      if (b === OP) return $('menu').click(); if (b === O) return A.cancel(); if (m !== 'aim' || A.sw) return;
      if (b === SQ) $('spin').click(); else if (b === TR) A.scout(); else if (b === L1 || b === UP) A.club(-1); else if (b === R1 || b === DN) A.club(1);
    }
    function poll(now) {
      const P = pads(); if (!P.length) { if (used && last) { last = null; used = false; A.changed(false); } return; }
      const own = A.seat(P.length), dt = Math.min(.05, Math.max(0, (now - tt) / 1000)); tt = now; const l = layer(), m = A.mode; let moved = false, hold = -1, fast = 0;
      for (const p of P) { const w = was[p.index] ||= []; const B = p.buttons, turn = own < 0 || P[own] === p || l || m !== 'aim', dn = i => !!(B[i] && (B[i].pressed || B[i].value > .5)); const lx = p.axes[0] || 0, ly = p.axes[1] || 0, rx = p.axes[2] || 0, ry = p.axes[3] || 0; if (Math.abs(ry) < .12 && Math.hypot(rx, ry) < .3) w.rest = true; // this controller's stick has been let go since its last swing
        if (B.some((b, i) => b.pressed && i < 18) || Math.hypot(lx, ly) > .5 || Math.hypot(rx, ry) > .5) { if (last !== p && (!last || last.index !== p.index || !used)) { last = p; } last = p; if (!used) { used = true; A.changed(true); } keys = false; }
        for (const i of [X, O, SQ, TR, L1, R1, CR, OP, TP, UP, DN]) { const d = dn(i); if (d && !w[i] && turn && !(l && (i === UP || i === DN))) hit(i, now); w[i] = d; }
        if (!turn) continue;
        if (l === 'shape') { const x = cubic(lx) + cubic(rx) + (dn(RT) - dn(LF)) * .5, y = cubic(ly) + cubic(ry) + (dn(DN) - dn(UP)) * .5; if (x || y) A.shape(x * dt * 1.6, y * dt * 1.6); }
        else if (l) { const k = dn(UP) || ly < -.6 ? 0 : dn(DN) || ly > .6 ? 1 : dn(LF) || lx < -.6 ? 2 : dn(RT) || lx > .6 ? 3 : -1; if (k >= 0) hold = k; }
        else if (m === 'aim') { const s = A.sw; if (!s) { const v = cubic(lx) + (dn(RT) - dn(LF)) * .07; if (v) { moved = true; A.aim(v * dt); } } if ((!s || s.id === 'pad') && p === (own >= 0 ? P[own] : P.find(q => last && q.index === last.index) || p)) stick(rx, ry, now, w); A.zoom(!s && dn(L2) ? 1 : 0); }
        A.over = dn(R2); if (m === 'hit' && (dn(R2) || dn(X))) fast = 1; }
      if (hold !== repK) { repK = hold; rep = now + 380; if (hold >= 0) nav([0, 0, -1, 1][hold], [-1, 1, 0, 0][hold]); } else if (hold >= 0 && now > rep) { rep = now + 110; nav([0, 0, -1, 1][hold], [-1, 1, 0, 0][hold]); }
      if (!moved && aimV) A.aimed(); aimV = moved; A.fast(fast);
    }
    let sT = 0; function stick(rx, ry, now, w) { // pulled back for power, then flicked through on the beat
      const s = A.sw, dt = now - sT; sT = now;
      if (!s) { if (!w.rest || ry < .2 || ry < Math.abs(rx) * 1.2) return; w.rest = false; fy = .1; A.stickStart(now); return; }
      const quick = ry < fy - .13; fy = quick ? ry : fy + (ry - fy) * (1 - Math.exp(-dt / 38)); A.stickTo(rx, fy, ry, now, quick);
    }
    setInterval(() => { if (A.mode === 'aim' && used && !layer() && A.sw && A.sw.id === 'pad') poll(performance.now()); }, 4);

    /* ---- keyboard ---- */
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const l = layer(), t = e.target; if (t.matches && t.matches('input[type=text]')) { if (e.key === 'Enter') $('jgo').click(); return; } const K = { ' ': X, Enter: l ? X : null, Escape: l ? O : A.sw ? O : OP, v: TR, s: SQ }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (e.key.toLowerCase() === 'f' && !e.repeat) return A.full(); if (!A.tv) return; keys = true;
      const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (D && l && l !== 'shape') { e.preventDefault(); return nav(...D); } if (D && l === 'shape') { e.preventDefault(); return A.shape(D[0] * .12, D[1] * .12); }
      if (K != null) { if (e.key === 'Enter' && t.matches && t.matches('button,a')) return; e.preventDefault(); if (!e.repeat) hit(K, e.timeStamp || performance.now()); } });
    addEventListener('pointerdown', () => { document.querySelectorAll('.at').forEach(q => q.classList.remove('at')); focus = null; keys = false; }, true);
    addEventListener('gamepadconnected', () => { A.changed(used); });

    /* ---- hints ---- */
    let was_ = ''; function hints() {
      const l = layer(), m = A.mode, s = A.sw, p = used; if (l !== was_) { was_ = l; if (l && (p || keys)) put(first(l)); } let h = [];
      if (A.tv || p) {
        if (l === 'cal') h = [[p ? 'x' : 'Space', 'Press on the beat'], [p ? 'o' : 'Esc', 'Close']]; else if (l === 'shape') h = p ? [['L', 'Move the strike point'], ['t', 'Reset'], ['x', 'Done']] : [['← ↑ ↓ →', 'Move the strike point'], ['Esc', 'Done']];
        else if (l === 'home' && !p) h = [['F', 'Full screen'], ['← ↑ ↓ →', 'Move'], ['Enter', 'Select'], ['', 'PS5 controller: pair it over Bluetooth, then press any button']];
        else if (l) h = p ? [['d', l === 'start' ? 'Move' : 'Move'], ['x', 'Select'], ...(l === 'home' || l === 'card' || l === 'wait' ? [] : [['o', 'Back']])] : [['← ↑ ↓ →', 'Move'], ['Enter', 'Select'], ...(l === 'card' || l === 'wait' ? [] : [['Esc', 'Back']])];
        else if (m === 'aim' && s && s.st !== 'aim') h = s.btn ? [[p ? 'x' : 'Space', s.btn === 1 ? (A.putting ? 'Set the pace' : 'Set the power') : 'Hit on the beat'], [p ? 'o' : 'Esc', 'Cancel']] : p ? [['R', A.putting ? 'Push up to putt' : 'Flick up when the ring closes'], ...(A.putting ? [] : [['R2', 'Hold for extra power']]), ['o', 'Cancel']] : [];
        else if (m === 'aim') h = p ? [['L', 'Aim'], ['R', 'Pull back to swing'], ['x', 'Button swing'], ...(A.putting ? [] : [['L1 R1', 'Club'], ['t', 'Landing'], ['q', 'Shape']]), ['L2', 'Zoom']] : [['← →', 'Aim'], ['Space', 'Swing'], ...(A.putting ? [] : [['↑ ↓', 'Club'], ['V', 'Landing'], ['S', 'Shape']]), ['Esc', 'Menu']];
        else if (m === 'hit') h = [[p ? 'R2' : '', p ? 'Speed up' : '']].filter(q => q[1]); else if (m === 'fly') h = [[p ? 'x' : 'Space', 'Skip']];
      } const t = h.map(q => q[0] ? hint([q]) : `<span>${q[1]}</span>`).join(''); if (t !== shown) { shown = t; $('hints').innerHTML = t; $('hints').hidden = !t; }
    }
    return { tick(now) { poll(now); hints(); }, rumble, get used() { return used; }, get n() { return pads().length; }, at: () => focus };
  }
  G.Pad = { create };
})(window);
