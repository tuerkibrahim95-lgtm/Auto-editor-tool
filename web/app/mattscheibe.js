/* Schnittplatz als App: die Mattscheibe (docs/ABNAHME.md, Z1 bis Z9).
   Im einfachen Weg füllt dein eigenes Bild den Bildschirm, und die Bedienung liegt als mattes Glas davor, wie auf der
   Mattscheibe einer Kamera: Dort fällt das Bild auch weich auf eine matte Fläche.

   Das Glas ist gerechnet, nicht gefiltert. Der übliche Weg (backdrop-filter) zeichnet bei jedem Bildwechsel alles hinter
   dem Glas neu weich; auf vielen Handys ruckelt das, und wie hell es dahinter wird, weiß vorher niemand. Hier gibt es eine
   kleine Fassung des Bilds, 54 Punkte breit, einmal weichgezeichnet. Jede Glasfläche zeigt daraus genau das Stück, vor dem
   sie liegt. Das kostet fast nichts, auch nicht, während dahinter ein Video läuft. Und weil das Bild gemessen ist, tönt sich
   das Glas selbst: hell genug, dass man die Farben dahinter sieht, und so dunkel, dass weiße Schrift überall gut lesbar bleibt.

   Dazu die Schnittkante: die eine Schräge aus dem Zeichen der App (zwei Filmstreifen, Neigung 6 zu 24). Sie wechselt den Stil
   und zeigt den Fortschritt. Benutzt wird beides in app/einfach.js. */
(function () {
  'use strict';
  const D = document, TB = 54, RAND = 12;
  // Dunkelster und hellster Wert des Glases (0 bis 255). 86 ist so gewählt, dass auch die Schrift auf einem Knopf
  // in einer Karte auf dem Glas noch mehr als 4,5 : 1 hat (Z2). Gerechnet wird mit der Leuchtdichte, die auch der Kontrast nimmt (WCAG):
  // Ein kräftiges Rot oder Grün wirkt sonst dunkel genug und ist es nicht. Je weiter die beiden auseinander liegen, desto mehr
  // sieht man vom Bild dahinter.
  const TIEF = 30, HOCH = 86, LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }), GRENZE = LIN[HOCH];
  const byte = v => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v)), leucht = (r, g, b) => 0.2126 * LIN[byte(r)] + 0.7152 * LIN[byte(g)] + 0.0722 * LIN[byte(b)];
  const flaeche = lesen => { const c = D.createElement('canvas'); return { c, x: c.getContext('2d', lesen ? { willReadFrequently: true } : undefined) }; };
  // roh bleibt auf der Grafikkarte (dafür muss sie über 128 × 128 groß sein): Von einem Video kommt so nur die kleine Fassung herüber
  const roh = flaeche(false), breit = flaeche(true), klein = flaeche(true), ROH = 160;
  const DUNKEL = 0.7;      // was .ef-dunkel (30 % Schwarz) vom Grund übrig lässt
  let lage = null, da = false, ziel = null, stand = null, raf = 0, oben = 0, wurzel = D;

  const hell = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const bewegt = () => !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Aus dem Bild (roh) die weiche, getönte Fassung für den ganzen Bildschirm rechnen
  function rechnen() {
    const vw = innerWidth, vh = innerHeight; if (!da || !(vw > 0) || !(vh > 0)) return null;
    const s = TB / vw, tw = TB, th = Math.max(8, Math.round(vh * s)), q = roh.c, B = breit, bw = tw + 2 * RAND, bh = th + 2 * RAND;
    B.c.width = bw; B.c.height = bh; B.x.imageSmoothingQuality = 'high';
    // erst so groß, dass es alles füllt, dann dort, wo es wirklich steht
    const f = Math.max(bw / q.width, bh / q.height); B.x.drawImage(q, (bw - q.width * f) / 2, (bh - q.height * f) / 2, q.width * f, q.height * f);
    if (lage) B.x.drawImage(q, RAND + lage.x * s, RAND + lage.y * s, lage.w * s, lage.h * s);
    const K = klein; K.c.width = tw; K.c.height = th;
    if ('filter' in K.x) { K.x.filter = 'blur(3.6px)'; K.x.drawImage(B.c, -RAND, -RAND); K.x.filter = 'none'; }
    else { const m = flaeche(true); m.c.width = 9; m.c.height = Math.max(4, Math.round(9 * bh / bw)); m.x.imageSmoothingQuality = 'high'; m.x.drawImage(B.c, 0, 0, m.c.width, m.c.height); K.x.imageSmoothingQuality = 'high'; K.x.drawImage(m.c, -RAND, -RAND, bw, bh); }
    const d = K.x.getImageData(0, 0, tw, th), p = d.data, n = tw * th, L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = hell(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
    const zeilen = Math.max(1, Math.round(28 * s)); let so = 0; for (let i = 0; i < zeilen * tw; i++) so += L[i]; oben = so / (zeilen * tw);
    const v = Float32Array.from(L).sort()[Math.floor(n * 0.98)], k = Math.min(0.62, (HOCH - TIEF) / Math.max(48, v)), satt = 1.12 + (0.62 - k) * 0.9;
    for (let i = 0; i < n; i++) {
      const l = L[i], o = i * 4; let r = TIEF + (l + (p[o] - l) * satt) * k, g = TIEF + (l + (p[o + 1] - l) * satt) * k, b = TIEF + (l + (p[o + 2] - l) * satt) * k;
      for (let n = 0; n < 4; n++) { const y = leucht(r, g, b); if (y <= GRENZE) break; const z = Math.pow(GRENZE / y, 0.44) * 0.997; r *= z; g *= z; b *= z; }      // zu hell: dieselbe Farbe, dunkler
      p[o] = byte(r); p[o + 1] = byte(g); p[o + 2] = byte(b); p[o + 3] = 255;
    }
    return d;
  }
  const alle = () => wurzel.querySelectorAll('canvas.ef-frost, canvas.ef-saum');
  const malen = c => { if (!stand) return; if (c.classList.contains('ef-saum')) { saeumen(c); return; } if (c.width !== stand.width || c.height !== stand.height) { c.width = stand.width; c.height = stand.height; } c.getContext('2d').putImageData(stand, 0, 0); };
  // Der Saum: Ein Hochkantvideo ist kürzer als der Bildschirm eines Handys. An seinem unteren Rand geht das Bild weich in das
  // dunkle Glas darunter über, statt mit einer Kante aufzuhören. Fertig gerechnet als kleines Bild mit Durchsicht: Eine Maske
  // über einem laufenden Video müsste das Handy bei jedem Bild neu rechnen
  const SAUM = 120;
  function saeumen(c) {
    const s = stand.width / innerWidth, h = Math.max(4, Math.round(SAUM * s)), y1 = lage ? Math.round((lage.y + lage.h) * s) : 0, noetig = !!lage && lage.y + lage.h < innerHeight - 1 && lage.h > lage.w;
    c.style.display = noetig ? '' : 'none'; if (!noetig) return; if (c.width !== stand.width || c.height !== h) { c.width = stand.width; c.height = h; }
    const m = new ImageData(stand.width, h), q = m.data, d = stand.data, w = stand.width;
    for (let y = 0; y < h; y++) { const a = Math.min(1, (y + 1) / h), e = 255 * a * a * (3 - 2 * a), z = Math.max(0, Math.min(stand.height - 1, y1 - h + y)) * w; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = (z + x) * 4; q[i] = d[o] * DUNKEL; q[i + 1] = d[o + 1] * DUNKEL; q[i + 2] = d[o + 2] * DUNKEL; q[i + 3] = e; } }
    c.getContext('2d').putImageData(m, 0, 0);
  }
  // Wechselt das Bild, fließt die Farbe des Glases in einer Viertelsekunde hinüber statt umzuspringen
  function hinueber(sofort) {
    cancelAnimationFrame(raf); raf = 0; if (!ziel) return;
    if (sofort || !stand || stand.width !== ziel.width || stand.height !== ziel.height || !bewegt() || D.visibilityState !== 'visible') { stand = ziel; for (const c of alle()) malen(c); return; }
    const von = new Uint8ClampedArray(stand.data), zu = ziel.data, w = ziel.width, h = ziel.height; let t0 = 0;
    const f = now => { t0 = t0 || now; const x = Math.min(1, (now - t0) / 260), e = 1 - (1 - x) * (1 - x), m = new ImageData(w, h), q = m.data; for (let i = 0; i < q.length; i++) q[i] = von[i] + (zu[i] - von[i]) * e; stand = x < 1 ? m : ziel; for (const c of alle()) malen(c); raf = x < 1 ? requestAnimationFrame(f) : 0; };
    raf = requestAnimationFrame(f);
  }

  // Das Bild hinter dem Glas: Canvas, Bild oder Video. wo: wo es auf dem Bildschirm steht ({x, y, w, h} in CSS-Punkten)
  function setze(q, wo, o = {}) {
    const w = q && (q.videoWidth || q.naturalWidth || q.width), h = q && (q.videoHeight || q.naturalHeight || q.height); if (!(w > 0) || !(h > 0)) return false;
    const rw = ROH, rh = Math.max(8, Math.round(ROH * h / w));
    try { if (roh.c.width !== rw || roh.c.height !== rh) { roh.c.width = rw; roh.c.height = rh; } roh.x.imageSmoothingQuality = 'high'; roh.x.drawImage(q, 0, 0, rw, rh); } catch (e) { return false; }
    lage = wo || null; da = true; const z = rechnen(); if (!z) return false; ziel = z; hinueber(o.sofort); return true;
  }
  // Nach dem Aufbau eines Bildschirms: Jede Glasfläche zeigt das Stück, vor dem sie liegt. „unten“ hängt am unteren Rand
  // (das Blatt wächst nach oben, sein Bild bleibt stehen), die übrigen am oberen.
  function legen(r0) {
    if (r0) wurzel = r0; const vw = innerWidth, vh = innerHeight;
    for (const c of alle()) {
      if (c.classList.contains('ef-saum')) { malen(c); continue; }
      const r = c.parentNode.getBoundingClientRect(), s = c.style; s.width = vw + 'px'; s.height = vh + 'px'; s.left = -r.left + 'px';
      if (c.classList.contains('unten')) { s.top = 'auto'; s.bottom = (r.bottom - vh) + 'px'; } else { s.bottom = 'auto'; s.top = -r.top + 'px'; }
      malen(c);
    }
  }
  addEventListener('resize', () => { if (!da) return; const z = rechnen(); if (z) { ziel = z; hinueber(true); } legen(); });

  /* ---------- Die Schnittkante ---------- */
  // Halbe Breite der Schräge je Höhe: 6 : 24 im Zeichen der App, von der Mitte aus also ein Achtel der Höhe
  const NEIGUNG = 0.125, x0 = (p, w, h) => -NEIGUNG * h + Math.max(0, Math.min(1, p)) * (w + 2 * NEIGUNG * h);
  // Der Teil links (oder rechts) der Kante, wenn sie bei Anteil p über eine Fläche von w × h steht
  const kante = (p, w, h, rechts) => { const d = NEIGUNG * h, x = x0(p, w, h), R = w + 2 * d + 2; return rechts ? `polygon(${(x + d).toFixed(1)}px 0px, ${R}px 0px, ${R}px ${h}px, ${(x - d).toFixed(1)}px ${h}px)` : `polygon(-2px 0px, ${(x + d).toFixed(1)}px 0px, ${(x - d).toFixed(1)}px ${h}px, -2px ${h}px)`; };
  const linie = (p, w, h) => `translateX(${x0(p, w, h).toFixed(1)}px) skewX(-14.036deg)`;

  // Feines Korn auf dem Glas: Ohne das sieht man auf ruhigen Flächen Farbstufen. Einmal gerechnet, als kleine Kachel
  let kornUrl = '';
  function korn() {
    if (kornUrl) return kornUrl;
    try {
      const c = D.createElement('canvas'), n = 96; c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); let s = 7;
      for (let i = 0; i < n * n; i++) { s = (s * 16807) % 2147483647; const v = s / 2147483647 < 0.5 ? 0 : 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 5 + (s % 7); }
      x.putImageData(d, 0, 0); kornUrl = c.toDataURL('image/png');
    } catch (e) { kornUrl = ''; }
    return kornUrl;
  }

  window.SP_MATT = Object.freeze({
    setze, legen, kante, linie, korn, NEIGUNG, TIEF, HOCH,
    // Ein Stück Glas: gehört als erstes Kind in eine Fläche mit overflow: hidden
    glas: unten => { const c = D.createElement('canvas'); c.className = 'ef-frost' + (unten ? ' unten' : ''); c.setAttribute('aria-hidden', 'true'); c.width = c.height = 1; return c; },
    // Der weiche Übergang am unteren Rand des Bilds: gehört als letztes Kind in das Bild
    saum: () => { const c = D.createElement('canvas'); c.className = 'ef-saum'; c.setAttribute('aria-hidden', 'true'); c.width = c.height = 1; c.style.height = SAUM + 'px'; c.style.display = 'none'; return c; },
    // Wie hell ist das Bild ganz oben (0 bis 255)? Danach richten sich die Zeichen der Statusleiste
    oben: () => (da ? oben : 0),
    // Für die Messung: das Glas, wie es gerade ist
    stand: () => stand
  });
})();
