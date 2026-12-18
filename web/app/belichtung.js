/* Schnittplatz: Belichtung und Kontrast (docs/ABNAHME.md, B4 bis B16).
   Die Automatik misst das Video an seinen Vorschaubildern und stellt das Bild so ein, wie es ein Coloristen-Grundabgleich
   täte: das Gesicht richtig hell, Schwarz schwarz, helle Flächen behalten Zeichnung, flache Mitten bekommen Kontrast.

   Bisher richtete sich die Belichtung nach der Mitte des ganzen Bildes. Eine helle Wand hinter dem Gesicht machte das
   Bild dann dunkler (erster Testclip: Belichtung −0,15, das Gesicht wurde dunkler), und gut belichtete helle Bilder wurden
   grau (Weiß 0,97 → 0,88). Ein zu dunkles Bild blieb zu dunkel, weil seine Mitte nahe am Ziel lag.

   Jetzt in dieser Reihenfolge:
   1. Belichtung (linear, wie mehr Licht) nur, wenn das ganze Bild zu dunkel ist: Die hellsten Stellen haben Luft.
   2. Schwarzpunkt: Ist das Bild flau (kein Schwarz und kein Weiß: Dunst, Log), kommt das dunkelste halbe Prozent auf 0,02.
   3. Kontrast, wo die Mitten flach sind.
   4. Mitten: Das Gesicht (Haut im Hauptmotiv) kommt an sein Ziel, eine Kurve mit festen Enden. Was heller ist als das
      Gesicht (Wand, Fenster), bleibt, wo es war; das Schwarz bleibt schwarz. Ohne Gesicht wird nur ein dunkles Bild heller.
   5. Weißabgleich wie bisher (K4).

   Die Kurve der Mitten wirkt auf die Helligkeit und lässt das Verhältnis der Farben, wie es ist: Ein aufgehelltes Gesicht
   wird nicht blass.

   Aufruf aus der Seite (tools/prepare_assets.py): SP.autoCorr fragt messen(SP, A, nur); der Grader holt ton(g), die
   Tonwertkurve aus Schwarzpunkt und Mitten. */
(function () {
  'use strict';
  const ZIEL = 0.56;       // Haut des Gesichts im Median (Anzeigewert): normal belichtete helle bis mittlere Haut
  const UNTEN = 0.52;      // dazwischen bleibt das Gesicht, wie es ist
  const OBEN = 0.64;
  const ANTEIL = 0.8;      // so viel vom Abstand zum Ziel (in Blenden)
  const HELLER = 0.9;      // höchstens so viele Blenden heller (dunkle Haut soll nicht ausbleichen)
  const DUNKLER = 0.7;     // höchstens so viele dunkler
  const SCHWARZ = 0.02;    // dorthin kommt das dunkelste halbe Prozent, wenn das Bild flau ist
  const LUFT = 0.03;       // so viel heller dürfen helle Flächen hinter dem Gesicht werden
  const C = 0.05;          // Versatz der Mitten-Kurve: Steigung am Schwarz bleibt endlich

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // Mitten: Gamma mit Versatz. 0 bleibt 0, 1 bleibt 1. mt > 0 hebt die Mitten, mt < 0 senkt sie.
  const mitten = (x, mt) => { if (!mt) return x; const p = Math.pow(2, -mt), a = Math.pow(C, p), b = Math.pow(1 + C, p); return (Math.pow(x + C, p) - a) / (b - a); };
  // Tonwertkurve der Automatik (256 Werte, Anzeigewerte): erst Schwarzpunkt (bp wird 0), dann Mitten. null, wenn nichts zu tun ist.
  const ton = g => {
    const bp = clamp(g.bp || 0, 0, 0.3), mt = clamp(g.mt || 0, -1.5, 1.5); if (!bp && !mt) return null;
    const y = new Float32Array(256);
    for (let i = 0; i < 256; i++) y[i] = clamp(mitten(clamp((i / 255 - bp) / (1 - bp), 0, 1), mt), 0, 1);
    return y;
  };
  // Haut, unabhängig von der Helligkeit: rot vor grün vor blau, nicht zu grau und nicht zu bunt, Farbton zwischen Rot und
  // Orange. Eine cremefarbene Wand ist gelber (Testclip: Wand 0,5 bis 0,7, Haut 0,19 bis 0,33), Haare und Bart sind zu dunkel.
  const haut = (r, g, b) => { if (!(r > g && g >= b) || r < 40) return false; const s = (r - b) / r, h = (g - b) / (r - b); return s > 0.15 && s < 0.7 && h > 0.05 && h < 0.45; };
  // Wohin ein Anzeigewert nach der Belichtung fällt (wie im Grader: linear, mit Schulter, sobald heller belichtet wird)
  const schulter = x => (x <= 0.72 ? x : 0.72 + 0.28 * Math.tanh((x - 0.72) / 0.28));
  const nachEv = (v, ev) => { const l = Math.pow(v, 2.2) * Math.pow(2, ev); return Math.pow(ev > 0 ? schulter(l) : l, 1 / 2.2); };

  function messen(SP, A, nur) {
    const T = (nur || A.thumbs || []).slice(0, 40); if (T.length < 2) return null;      // nur: die Bilder einer Szene (app/studio.js)
    const hist = new Float64Array(256), hf = new Float64Array(256); let n = 0, nm = 0, nf = 0, nfw = 0, na = 0, naw = 0, R = 0, G = 0, B = 0, W = 0, sk = 0, sr = 0, sg = 0, sb = 0;
    // Hauptmotiv (SP.findSubject: Bewegung und Hauttöne). Das Gesichtsfenster ist enger als das Motiv: Haut darin ist das Gesicht.
    const sub = SP.findSubject ? SP.findSubject(A) : null, da = !!sub && sub.conf > 0.3, cx = da ? clamp(sub.x, 0.3, 0.7) : 0.5, cy = da ? clamp(sub.y, 0.3, 0.6) : 0.45;
    const step = Math.max(1, Math.floor(T.length / 14));
    for (let q = 0; q < T.length; q += step) {
      const c = T[q].c, w = c.width, h = c.height, d = SP.thumbPx(T[q]);
      const x0 = (cx - 0.27) * w, x1 = (cx + 0.27) * w, y0 = (cy - 0.24) * h, y1 = (cy + 0.24) * h;
      const fx0 = (cx - 0.2) * w, fx1 = (cx + 0.2) * w, fy0 = (cy - 0.06) * h, fy1 = (cy + 0.16) * h;
      for (let i = 0; i < d.length; i += 8) {
        const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; hist[l | 0]++; n++;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), p = i >> 2, x = p % w, y = (p / w) | 0;
        const drin = x >= x0 && x < x1 && y >= y0 && y < y1;
        if (!drin) { naw++; if (haut(r, g, b)) na++; }      // Haut außerhalb des Hauptmotivs (Holz, Wand): dann ist Haut kein Zeichen für ein Gesicht
        if (drin) {
          nm++;
          // Haut für den Weißabgleich (K4): nur im Hauptmotiv
          if (r > 70 && r > g && g > b && r - b > 22 && r - g < 95 && mx < 250) { sk++; sr += r; sg += g; sb += b; }
        }
        if (da && x >= fx0 && x < fx1 && y >= fy0 && y < fy1) { nfw++; if (haut(r, g, b)) { hf[l | 0]++; nf++; } }
        if (mx > 40 && mx < 246 && mx - mn < 60 + mx * 0.12) { const w2 = 1 - (mx - mn) / 120; R += Math.pow(r / 255, 2.2) * w2; G += Math.pow(g / 255, 2.2) * w2; B += Math.pow(b / 255, 2.2) * w2; W += w2; }
      }
    }
    if (!n) return null;
    const pctOf = (H, N, p) => { let s = 0; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= p * N) return (i + 0.5) / 255; } return 1; }, pct = p => pctOf(hist, n, p);
    const lo = pct(0.005), mid = pct(0.5), hi = pct(0.995), h0 = pct(0.85), a = { ...SP.CORR0 };
    // Ein Gesicht: genug Haut im Gesichtsfenster, und dort deutlich mehr als im Rest des Bildes (ein Holztisch, eine Kaffeetasse
    // sind überall hautfarben; ein Gesicht vor einer Wand nur in der Mitte)
    const anteil = nfw ? nf / nfw : 0, aussen = naw ? na / naw : 0, gesicht = nf >= 40 && anteil >= 0.06 && anteil >= 2.5 * aussen ? pctOf(hf, nf, 0.5) : null;
    // 1. Belichtung, wenn die Lichter Luft haben: die hellsten Stellen auf 0,93 (85 % des Wegs, höchstens 1,2 Blenden). Ist ein
    //    Gesicht da, höchstens bis zu seinem Ziel: Ein dunkler Raum mit richtig hellem Gesicht bleibt dunkel. Nicht bei einem
    //    flauen Bild: Dort zieht der Schwarzpunkt das Gesicht wieder herunter, und das Weiß braucht die ganze Belichtung.
    if (hi < 0.86 && mid > 0.06) a.exp = clamp(2.2 * Math.log2(0.93 / hi) * 0.85, 0, 1.2);
    if (gesicht !== null && !(lo > SCHWARZ + 0.015 && hi < 0.9)) a.exp = Math.min(a.exp, Math.max(0, 2.2 * Math.log2(ZIEL / gesicht)));
    // 2. Schwarzpunkt, wenn das Bild flau ist: kein Schwarz und kein Weiß (Dunst, Log, gegen das Licht). Ein helles Bild mit
    //    Weiß, aber ohne Schwarz (heller Raum, Holz, eine Bildschirmaufnahme) bleibt hell: Sein Schwarz bleibt, wo es ist.
    const lo2 = nachEv(lo, a.exp), flau = lo2 > SCHWARZ + 0.015 && hi < 0.9, schwarz = flau ? SCHWARZ : Math.max(SCHWARZ, lo2);
    if (flau) a.bp = clamp((lo2 - SCHWARZ) / (1 - SCHWARZ), 0, 0.25);
    // 3. Kontrast, wo die Mitten flach sind: Spanne der mittleren 80 % nach Belichtung und Schwarzpunkt
    const lv = v => clamp((nachEv(v, a.exp) - a.bp) / (1 - a.bp), 0, 1), spread = lv(pct(0.9)) - lv(pct(0.1));
    const con0 = spread < 0.6 ? clamp((0.6 - spread) * 0.8, 0, 0.28) : 0; a.con = con0;
    // So sieht ein Anzeigewert am Ende aus (Belichtung, Schwarzpunkt und Mitten, dann Kontrast und Lichter, wie im Grader)
    const aus = v => {
      const t = ton(a), k = SP.gradeCurve(a), lerp = (y, x) => { const f = clamp(x, 0, 1) * 255, i = Math.min(254, f | 0); return y[i] + (y[i + 1] - y[i]) * (f - i); };
      return lerp(k, t ? lerp(t, nachEv(v, a.exp)) : nachEv(v, a.exp));
    };
    // 4. Mitten ans Ziel, Lichter halten, Schwarz halten: jede Größe für sich gesucht, dreimal reihum (sie wirken aufeinander)
    let key = gesicht, ziel = null;
    if (key !== null) {
      const k0 = aus(key), d = 2.2 * Math.log2(ZIEL / Math.max(0.03, k0));
      if (k0 < UNTEN) ziel = Math.min(ZIEL, k0 * Math.pow(2, Math.min(HELLER, d * ANTEIL) / 2.2));
      else if (k0 > OBEN) ziel = Math.max(0.6, k0 * Math.pow(2, Math.max(-DUNKLER, 2.2 * Math.log2(0.62 / k0) * ANTEIL) / 2.2));
    } else {
      key = mid; const k0 = aus(key);
      if (k0 < 0.36) ziel = Math.min(0.43, k0 * Math.pow(2, Math.min(0.7, 2.2 * Math.log2(0.43 / Math.max(0.03, k0)) * 0.5) / 2.2));
    }
    // such: k zwischen u und o so, dass f() (steigt mit k) bei soll liegt
    const such = (k, u, o, f, soll) => { for (let it = 0; it < 26; it++) { const m = (u + o) / 2; a[k] = m; if (f() < soll) u = m; else o = m; } a[k] = (u + o) / 2; };
    const halten = ziel !== null && h0 > 0.6 && h0 > key + 0.15;      // hinter dem Gesicht ist es deutlich heller (Wand, Fenster)
    if (ziel !== null) for (let r = 0; r < 4; r++) {
      such('mt', -1.5, 1.5, () => aus(key), ziel);
      a.con = a.mt > 0.2 ? Math.min(0.3, con0 + (a.mt - 0.2) * 0.15) : con0;      // nach kräftigem Anheben sind die Mitten flacher: etwas Kontrast zurück
      if (halten && aus(h0) > nachEv(h0, a.exp) + LUFT) such('hi', -0.6, 0, () => aus(h0), nachEv(h0, a.exp) + LUFT);
      if (aus(lo) > schwarz + 0.003) such('bp', 0, 0.25, () => -aus(lo), -schwarz);      // die Mitten heben das Schwarz mit: zurück, wo es war
    }
    // 5. Weißabgleich wie bisher (K4), nur wenn genug annähernd graue Fläche da ist
    if (W / n > 0.04) {
      const m = (R + G + B) / 3, gr = m / Math.max(1e-6, R), gg = m / Math.max(1e-6, G), gb = m / Math.max(1e-6, B);
      a.temp = clamp(((gr - gb) / 0.69) * 0.5, -0.4, 0.4); a.tint = clamp(((1 - gg) / 0.152) * 0.35, -0.35, 0.35);
      a.temp *= 0.6; a.tint *= 0.6;
      // Wie weit die Korrektur gehen darf, entscheidet die Haut im Hauptmotiv: die Stärke (0 bis 1), mit der sie der
      // Hauttonlinie am nächsten kommt. Liegt sie schon darauf, bleibt der Raum so warm, wie er ist.
      if (nm > 200 && sk / nm > 0.08) {
        const S = [sr, sg, sb].map(v => Math.pow(v / sk / 255, 2.2)), G3 = [gr, gg, gb];
        const fern = s => { const [r, g, b] = S.map((v, q) => Math.pow(Math.min(1, v * Math.pow(G3[q], s)), 1 / 2.2)), l = 0.2126 * r + 0.7152 * g + 0.0722 * b; return Math.abs(Math.atan2((r - l) / 1.5748, (b - l) / 1.8556) * 180 / Math.PI - 123); };
        let best = 0, bw = fern(0); for (const s of [0.25, 0.5, 0.75, 1]) { const f = fern(s); if (f < bw - 1) { bw = f; best = s; } }
        a.temp *= best; a.tint *= best;
      }
      if (Math.abs(a.temp) < 0.03) a.temp = 0; if (Math.abs(a.tint) < 0.04) a.tint = 0;
    }
    a.vib = 0.1;
    for (const q in a) a[q] = +(+a[q]).toFixed(3);
    messen.zuletzt = { gesicht: gesicht === null ? null : +gesicht.toFixed(3), haut: +anteil.toFixed(3), hautAussen: +aussen.toFixed(3), ziel: ziel === null ? null : +ziel.toFixed(3), schwarz: +lo.toFixed(3), mitte: +mid.toFixed(3), weiss: +hi.toFixed(3), spanne: +spread.toFixed(3), motiv: da };
    return a;
  }

  window.SP_BELICHTUNG = Object.freeze({ messen, ton, mitten, ZIEL, UNTEN, OBEN });
})();
