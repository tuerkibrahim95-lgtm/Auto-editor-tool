/* Schnittplatz: Studio-Look – jede Szene für sich gemessen (docs/ABNAHME.md, A1 bis A7).
   Bisher wurde ein Video einmal gemessen: eine Belichtung, ein Weißabgleich für alles. Steckt mehr als eine Szene darin
   (drinnen, dann draußen; ein zweiter Clip im selben Video), bekam jede dieselbe Korrektur, und der Look saß auf zwei
   verschieden hellen Bildern verschieden. Hier wird das Video an harten Schnitten mit anderem Licht geteilt und jede
   Szene einzeln gemessen. Der Look kommt danach auf ein überall gleich ausgeglichenes Bild.

   Ein Schnitt zählt nur, wenn sich das Bild in Helligkeit oder Farbe ändert: Nur dann braucht die nächste Szene eine andere
   Korrektur. Ein Schnitt im selben Licht (Sprung im selben Bild) teilt nichts. Ein langsamer Wechsel (Schwenk, Wolke)
   ist kein Schnitt.

   Geht etwas schief (kein Bild zu holen, zu langsam), bleibt es bei der einen Messung wie bisher.

   Aufruf aus der Seite (tools/prepare_assets.py): die Automatik ruft messen(A) vor dem Schneiden; SP.gradeFor fragt
   fuer(c, quellzeit, bild) bei jedem Bild. */
(function () {
  'use strict';
  const HART = 0.23;       // so verschieden müssen zwei aufeinanderfolgende Bilder sein (erster Testclip: Schnitte 0,30 und 0,48; im selben Bild höchstens 0,18)
  const KAND = 0.2;        // ab diesem Abstand zweier Stichproben lohnt das Nachsehen
  const KURZ = 1.5;        // Szenen unter 1,5 s gehen im Nachbarn auf (ein Blitz, ein Zwischenbild)
  const MEHR = 12;         // höchstens so viele Szenen je Video
  const RASTER = 5;        // Stichproben höchstens so viele Sekunden auseinander
  const GRIFFE = 110;      // höchstens so viele Bilder holen
  const ZEIT = 25000;      // und höchstens so lange suchen (ms)
  const NAH = 0.25;        // so nah an einem Schnitt entscheidet das Bild selbst, zu welcher Szene es gehört (s)
  const GLEICH = 0.1;      // Korrekturen, die sich weniger unterscheiden, sind dieselbe Szene (erster Testclip: drei Schnitte im selben Raum, Unterschied höchstens 0,07)

  const kl = document.createElement('canvas'); kl.width = 32; kl.height = 32;
  const kx = kl.getContext('2d', { willReadFrequently: true });
  // Kennzeichen eines Bildes: Verteilung der Helligkeit (16 Stufen, in Promille) und mittlere Farbe.
  // Unabhängig von Größe und Drehung: Beim Berechnen kommt das Bild anders an als beim Suchen.
  const kenn = img => {
    kx.drawImage(img, 0, 0, 32, 32);
    const d = kx.getImageData(0, 0, 32, 32).data, h = new Array(16).fill(0), n = d.length / 4; let r = 0, g = 0, b = 0;
    // Jeder Bildpunkt zählt anteilig in zwei benachbarte Stufen. Mit harten Stufen spränge eine gleichmäßige Fläche (Wand,
    // Himmel) auf einen Schlag in die nächste, wenn es langsam heller wird, und sähe aus wie ein Schnitt.
    for (let i = 0; i < d.length; i += 4) {
      r += d[i]; g += d[i + 1]; b += d[i + 2];
      const p = Math.max(0, Math.min(15, (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 16 - 0.5)), u = p | 0, f = p - u;
      h[u] += 1 - f; if (f) h[u + 1] += f;
    }
    return [...h.map(x => Math.round(x / n * 1000)), Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  };
  const abstand = (a, b) => { let h = 0; for (let i = 0; i < 16; i++) h += Math.abs(a[i] - b[i]); return h / 2000 + 2 * (Math.abs(a[16] - b[16]) + Math.abs(a[17] - b[17]) + Math.abs(a[18] - b[18])) / 3 / 255; };

  // Bilder aus dem Video holen, auf demselben Weg wie die Vorschaubilder
  async function leser(A) {
    const SP = window.SP;
    if (SP.noVideo) {
      const cv = new SP.CodecVideo(A);
      return { at: async t => { cv.want(Math.max(0, t)); const t0 = performance.now(); while (cv.busy) { await SP.sleep(8); if (performance.now() - t0 > 4000) throw new Error('zu langsam'); } if (!cv.ready) throw new Error('kein Bild'); return cv.cv; }, zu: () => { try { cv.close(); } catch (e) { /* schon zu */ } } };
    }
    const v = SP.makeVideo(A.url);
    if (v.readyState < 2) await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('zu langsam')), 15000), aus = f => () => { clearTimeout(t); f(); }; v.addEventListener('loadeddata', aus(ok), { once: true }); v.addEventListener('error', aus(() => no(new Error('kein Bild'))), { once: true }); });
    return { at: async t => { await SP.seekVideo(v, Math.max(0, Math.min(A.dur - 0.02, t))); return v; }, zu: () => { try { v.removeAttribute('src'); v.load(); } catch (e) { /* schon zu */ } } };
  }

  // Harte Schnitte mit anderem Licht finden: [{ t, vor, nach }], t ist die Stelle des ersten Bildes der neuen Szene
  async function schnitte(A, L, zaehler, stop) {
    const bild = 1 / 30, ende = performance.now() + ZEIT, out = [];      // auf ein Dreißigstel genau; den Rest entscheidet beim Zeichnen das Bild selbst (fuer)
    const VOLL = new Error('genug');       // Budget erschöpft: Was bis dahin gefunden ist, gilt
    const hole = async t => { if (zaehler.n >= GRIFFE || performance.now() > ende || (stop && stop())) throw VOLL; zaehler.n++; return kenn(await L.at(t)); };
    // Stichproben: die Vorschaubilder; wo sie weiter als RASTER auseinanderliegen, dazwischen nachholen
    const P = (A.thumbs || []).map(x => ({ t: x.t, k: kenn(x.c) })).sort((a, b) => a.t - b.t);
    if (P.length < 2) return out;
    const raster = Math.max(RASTER, A.dur / 60);      // lange Videos: höchstens rund 60 Stichproben nachholen
    try {
    for (let i = 0; i + 1 < P.length; i++) { const l = P[i + 1].t - P[i].t; if (l > raster * 1.2) { const m = Math.ceil(l / raster); for (let j = 1; j < m; j++) { const t = P[i].t + l * j / m; P.splice(i + j, 0, { t, k: await hole(t) }); } i += m - 1; } }
    // Zwischen zwei verschiedenen Stichproben halbieren, bis zwei Nachbarbilder übrig sind
    const suche = async (a, b, tiefe) => {
      if (out.length >= MEHR - 1 || abstand(a.k, b.k) < KAND || b.t - a.t <= bild * 1.01) return;
      let l = a, r = b;
      while (r.t - l.t > bild * 1.01) { const t = (l.t + r.t) / 2, m = { t, k: await hole(t) }; if (abstand(l.k, m.k) <= abstand(m.k, r.k)) l = m; else r = m; }
      if (abstand(l.k, r.k) < HART) return;              // langsamer Wechsel: kein Schnitt
      out.push({ t: +r.t.toFixed(4), vor: l.k, nach: r.k });
      if (tiefe < 3) { await suche(a, l, tiefe + 1); await suche(r, b, tiefe + 1); }      // zwei Schnitte zwischen zwei Stichproben
    };
    for (let i = 0; i + 1 < P.length; i++) await suche(P[i], P[i + 1], 0);
    } catch (e) { if (e !== VOLL) throw e; zaehler.voll = true; }
    out.sort((x, y) => x.t - y.t);
    // Zu kurze Szenen gehen im Nachbarn auf: Von zwei Schnitten, die näher als KURZ liegen, bleibt der deutlichere.
    // Ein Blitz (hin und gleich zurück) hinterlässt so einen Schnitt zwischen zwei gleichen Szenen; der fällt beim Messen weg.
    const fest = [];
    for (const c of out) {
      if (c.t < KURZ || A.dur - c.t < KURZ) continue;
      const v = fest[fest.length - 1];
      if (v && c.t - v.t < KURZ) { if (abstand(c.vor, c.nach) > abstand(v.vor, v.nach)) fest[fest.length - 1] = c; continue; }
      fest.push(c);
    }
    return fest;
  }

  // Ein Video messen: null (eine Szene, alles wie bisher) oder { id, a0, cuts: [{ t, a, vor, nach }] }
  // stop: Funktion, die wahr liefert, wenn die Automatik abgebrochen wurde
  async function messen(A, stop) {
    const SP = window.SP;
    if (!A || A.kind !== 'video' || !(A.dur > 2 * KURZ) || !A.thumbs || A.thumbs.length < 2 || !SP.autoCorr) return null;
    let L = null; const zaehler = { n: 0 }, t0 = performance.now();
    try {
      L = await leser(A);
      const C = await schnitte(A, L, zaehler, stop);
      if (stop && stop()) return null;
      if (!C.length) { messen.zuletzt = { szenen: 1, griffe: zaehler.n, ms: Math.round(performance.now() - t0) }; return null; }
      // Je Szene messen: ihre Vorschaubilder; hat sie weniger als drei, drei eigene Bilder holen
      const H = 96, W = Math.max(24, Math.round(H * A.w / A.h)), g = [0, ...C.map(c => c.t), A.dur], teile = [];
      for (let i = 0; i + 1 < g.length; i++) {
        let T = A.thumbs.filter(x => x.t >= g[i] + 0.04 && x.t < g[i + 1] - 0.04);
        if (T.length < 3) { T = []; for (const f of [0.2, 0.5, 0.8]) { const t = g[i] + (g[i + 1] - g[i]) * f, c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(await L.at(t), 0, 0, W, H); zaehler.n++; T.push({ t, c }); } }
        teile.push({ T, a: SP.autoCorr(A, T) });
      }
      // Gleiche Korrektur links und rechts eines Schnitts: dieselbe Szene. Der Schnitt fällt weg, gemessen wird gemeinsam.
      const gleich = (a, b) => !a || !b || Object.keys({ ...a, ...b }).every(k => Math.abs((a[k] || 0) - (b[k] || 0)) < GLEICH);
      for (let i = 0; i + 1 < teile.length; i++) if (gleich(teile[i].a, teile[i + 1].a)) { const T = [...teile[i].T, ...teile[i + 1].T]; teile.splice(i, 2, { T, a: SP.autoCorr(A, T) }); C.splice(i, 1); i--; }
      messen.zuletzt = { szenen: teile.length, griffe: zaehler.n, ms: Math.round(performance.now() - t0), ...(zaehler.voll ? { voll: true } : {}) };
      if (!C.length || teile.some(x => !x.a)) return null;
      return { id: A.id, a0: teile[0].a, cuts: C.map((c, i) => ({ t: c.t, a: teile[i + 1].a, vor: c.vor, nach: c.nach })) };
    } catch (e) {
      messen.zuletzt = { szenen: 1, griffe: zaehler.n, ms: Math.round(performance.now() - t0), fehler: String((e && e.message) || e).slice(0, 60) };
      return null;
    } finally { if (L) L.zu(); }
  }

  // Welche Korrektur gilt für dieses Bild? c: Eintrag in P.corr (mit sz), src: Stelle im Video, S: das Bild, wie die Seite es zeichnet
  const fuer = (c, src, S) => {
    const C = c.sz.cuts; let i = 0; while (i < C.length && src >= C[i].t) i++;          // so viele Schnitte liegen vor dieser Stelle
    // Nah an einem Schnitt entscheidet das Bild selbst: Die Zeit kann um ein Bild danebenliegen, je nachdem, wer es geholt hat
    let n = -1, d = NAH; for (const j of [i - 1, i]) if (C[j] && Math.abs(src - C[j].t) < d) { n = j; d = Math.abs(src - C[j].t); }
    if (n >= 0 && S && S.img) { try { const k = kenn(S.img); i = abstand(k, C[n].nach) < abstand(k, C[n].vor) ? n + 1 : n; } catch (e) { /* dann nach der Zeit */ } }
    return i ? C[i - 1].a : c.sz.a0;
  };

  // Aus einem gespeicherten Projekt übernehmen (SP.cleanProject): nur was die erwartete Form hat. q säubert eine Korrektur.
  const sauber = (sz, id, q) => {
    const zahlen = l => Array.isArray(l) && l.length === 19 && l.every(x => typeof x === 'number' && isFinite(x));
    const ding = o => !!o && typeof o === 'object' && !Array.isArray(o);
    if (!ding(sz) || sz.id !== id || !ding(sz.a0) || !Array.isArray(sz.cuts) || !sz.cuts.length || sz.cuts.length >= MEHR) return null;
    const cuts = []; let vor = 0;
    for (const c of sz.cuts) { if (!ding(c) || typeof c.t !== 'number' || !isFinite(c.t) || c.t <= vor || !ding(c.a) || !zahlen(c.vor) || !zahlen(c.nach)) return null; vor = c.t; cuts.push({ t: c.t, a: q(c.a), vor: c.vor.slice(), nach: c.nach.slice() }); }
    return { id, a0: q(sz.a0), cuts };
  };

  window.SP_STUDIO = Object.freeze({ messen, fuer, sauber, kenn, abstand, HART });
})();
