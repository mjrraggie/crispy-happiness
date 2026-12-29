/* Every sound is synthesised, so there is nothing to download. */
(function (G) {
  let ac, out, amb, nb, on = true, waves, windG, birdT = 0;
  const now = () => ac.currentTime;
  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => { }); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; out = ac.createGain(); out.gain.value = on ? .9 : 0; out.connect(lim); lim.connect(ac.destination);
    nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, g) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b); b.connect(v); v.connect(out); s.start(); return { b, v }; };
    waves = loop('lowpass', 520, .3, .045); windG = loop('bandpass', 420, .7, .012);
    const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = .11; lg.gain.value = .028; l.connect(lg); lg.connect(waves.v.gain); l.start(); amb = true; ac.resume().catch(() => { });
  }
  function noise(t, dur, type, f, q, g, f2) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = nb; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b); b.connect(v); v.connect(out); s.start(t, Math.random() * 1.5, dur + .05); }
  function tone(t, dur, f, g, type, f2) { const o = ac.createOscillator(), v = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(.0001, t); v.gain.linearRampToValueAtTime(g, t + .003); v.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(v); v.connect(out); o.start(t); o.stop(t + dur + .02); }
  const S = {
    beat(strong) { tone(now(), .07, strong ? 1240 : 930, .1, 'triangle'); },
    hit(kind, p, q) { // q: 2 pure, 1 solid, 0 mishit
      const t = now(), a = .35 + .65 * Math.min(1, p);
      if (kind === 'putter') { tone(t, .06, 1500, .16 * a + .05, 'triangle', 900); noise(t, .03, 'bandpass', 2600, 1.2, .14 * a); return; }
      noise(t, .05, 'highpass', kind === 'wood' ? 2200 : 3000, .5, .75 * a); noise(t, .1, 'bandpass', kind === 'wood' ? 1300 : 1900, 1, .7 * a, 500); tone(t, .11, kind === 'wood' ? 240 : 170, .55 * a, 'sine', 70);
      if (kind === 'wood') { tone(t, .32, q ? 2350 : 1700, .11 * a, 'sine'); tone(t, .22, q ? 3920 : 2650, .06 * a, 'sine'); } else noise(t + .008, .16, 'lowpass', 700, .6, .5 * a, 160);
      if (q === 2) { tone(t + .03, .7, 1318, .05, 'sine'); tone(t + .09, .8, 1976, .045, 'sine'); }
      if (q === 0) noise(t, .2, 'lowpass', 380, .8, .7, 120);
      noise(t + .05, .75, 'bandpass', 900, .8, .16 * a, 2600);
    },
    bounce(s, v) { const t = now(), a = Math.min(1, v / 14); if (s === 'path') { tone(t, .06, 1900, .22 * a + .04, 'triangle', 900); return; } if (s === 'bunker') { noise(t, .22, 'lowpass', 1500, .6, .4 * a + .1, 300); return; } tone(t, .09, 130, .5 * a, 'sine', 60); noise(t, .07, 'lowpass', 900, .5, .35 * a, 250); },
    leaf() { const t = now(); for (let i = 0; i < 5; i++) noise(t + i * .04, .12, 'bandpass', 2600 + Math.random() * 2400, 1, .22); }, trunk() { const t = now(); tone(t, .08, 420, .4, 'triangle', 180); noise(t, .05, 'bandpass', 1200, 2, .4); },
    splash() { const t = now(); noise(t, .7, 'lowpass', 2600, .5, .55, 260); noise(t + .05, .5, 'highpass', 3200, .4, .16); tone(t + .1, .25, 420, .12, 'sine', 130); },
    pin() { const t = now(); tone(t, .5, 1130, .16); tone(t, .35, 2710, .1); tone(t, .2, 4300, .05); },
    cup() { const t = now(); [0, .07, .12, .155, .18].forEach((d, i) => { tone(t + d, .07, 520 - i * 30, .3 - i * .05, 'triangle', 300); noise(t + d, .04, 'bandpass', 1500, 1.5, .2 - i * .035); }); },
    lip() { const t = now(); tone(t, .06, 700, .2, 'triangle', 460); }, ui() { tone(now(), .05, 660, .07, 'triangle', 880); },
    chime(n) { const t = now(), k = [523, 659, 784, 1047, 1319, 1568]; for (let i = 0; i < n; i++) { tone(t + i * .09, .7, k[i % 6], .09, 'triangle'); tone(t + i * .09, .9, k[i % 6] * 2, .03); } }, sad() { const t = now(); tone(t, .3, 330, .1, 'triangle', 300); tone(t + .2, .5, 262, .1, 'triangle', 235); },
    clap(n) { const t = now(); for (let i = 0; i < n; i++) { const d = Math.pow(Math.random(), .7) * 2.4; noise(t + d, .035, 'bandpass', 1000 + Math.random() * 1300, 1.6, .16 * (1 - d / 2.9)); } }, ooh() { const t = now(); for (let i = 0; i < 6; i++) tone(t + i * .015, .8, 210 + i * 23, .022, 'sawtooth', 160 + i * 17); }
  };
  const P = {}; for (const k in S) P[k] = (...a) => { if (ac && on && ac.state === 'running') try { S[k](...a); } catch (e) { } };
  G.Sfx = Object.assign(P, {
    start, mute(v) { on = !v; if (out) out.gain.setTargetAtTime(on ? .9 : 0, now(), .03); }, wind(v) { if (windG) windG.v.gain.setTargetAtTime(.008 + v * .006, now(), .4); },
    tick(t) { if (ac && on && t > birdT) { birdT = t + 4 + Math.random() * 9; if (ac.state !== 'running') return; const a = now(), n = 2 + Math.random() * 3 | 0; for (let i = 0; i < n; i++) tone(a + i * .28, .2, 1250 + Math.random() * 200, .012, 'sawtooth', 780); } },
    pause(v) { if (ac) (v ? ac.suspend() : ac.resume()).catch(() => { }); }
  });
})(window);
