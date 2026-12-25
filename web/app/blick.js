/* Schnittplatz – der Ausschnitt folgt dem, der spricht (docs/ABNAHME.md, V9 bis V11). Aus einem Querformat wird ein Hochkantvideo:
   Zu sehen ist dann nur ein knappes Drittel der Breite. Bisher galt ein fester Ausschnitt je Video. Jetzt sucht ein kleines
   Netz (Ultra-Light-Fast-Generic-Face-Detector, slim, MIT, 1,2 MB) die Gesichter, und bei mehreren zählt, wessen Mund sich bewegt.
   Gewechselt wird hart, wie zwischen zwei Kameras, höchstens alle zwei Sekunden und mit jedem Schnitt der Aufnahme. Geht jemand umher,
   zieht der Ausschnitt weich mit. Ist kein Gesicht da (Folien, Bildschirm), bleibt das ganze Bild mit weichem Rand.
   Ergebnis: frame.blick = [[Zeit, x], …], x wie frame.x (0 links, 1 rechts), −1 = ganzes Bild. Dazwischen gerade Linien. */
(function () {
  'use strict';
  const TAKT = 6, BW = 480;
  const SRC = `let s;onmessage=async e=>{const m=e.data;try{if(m.wasm){ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=m.wasm;ort.env.logLevel='error';s=await ort.InferenceSession.create(new Uint8Array(m.netz),{executionProviders:['wasm'],logSeverityLevel:4});postMessage({ok:1});return}
    const d=m.px,x=new Float32Array(230400);for(let i=0;i<76800;i++){x[i]=(d[i*4]-127)/128;x[i+76800]=(d[i*4+1]-127)/128;x[i+153600]=(d[i*4+2]-127)/128}
    const r=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',x,[1,3,240,320])}),V=Object.values(r),c=V.find(t=>t.dims[2]===2).data,b=V.find(t=>t.dims[2]===4).data,L=[];for(let i=0;i<c.length/2;i++)if(c[i*2+1]>0.7)L.push([c[i*2+1],b[i*4],b[i*4+1],b[i*4+2],b[i*4+3]]);
    L.sort((p,q)=>q[0]-p[0]);const o=[];for(const p of L){if(o.length>5)break;if(o.every(q=>{const w=Math.max(0,Math.min(p[3],q[3])-Math.max(p[1],q[1])),h=Math.max(0,Math.min(p[4],q[4])-Math.max(p[2],q[2]));return w*h/((p[3]-p[1])*(p[4]-p[2])+(q[3]-q[1])*(q[4]-q[2])-w*h)<0.3}))o.push(p)}postMessage({g:o})}catch(f){postMessage({fehler:String(f&&f.message||f)})}};`;
  const oeffnen = async () => {
    const hol = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' fehlt'); return r.arrayBuffer(); }, [wasm, netz] = await Promise.all([hol('asr/ort-wasm-simd-threaded.wasm'), hol('app/gesicht.onnx')]);
    const url = URL.createObjectURL(new Blob([window.SP_ORT, '\n', SRC], { type: 'text/javascript' })), w = new Worker(url), q = []; setTimeout(() => URL.revokeObjectURL(url), 20000);
    w.onmessage = e => { const k = q.shift(); if (k) e.data.fehler ? k[1](new Error(e.data.fehler)) : k[0](e.data); }; w.onerror = e => { for (const k of q.splice(0)) k[1](new Error(e.message || 'Arbeiter')); };
    const frag = (m, t) => new Promise((ok, no) => { q.push([ok, no]); w.postMessage(m, t); }); await frag({ wasm, netz }, [wasm, netz]);
    return { gesichter: async px => (await frag({ px }, [px.buffer])).g, zu: () => w.terminate() };
  };
  const median = L => { const s = [...L].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

  /* Wer ist wo, und wer spricht? P: je Takt { t, schnitt, g: [{ x, y, w, h, mund }] }. sicht: sichtbarer Anteil der Breite */
  const plan = (P, sicht) => {
    const aus = [], px = c => Math.max(0, Math.min(1, (c - sicht / 2) / (1 - sicht))); let a = 0;
    while (a < P.length) {
      let b = a + 1; while (b < P.length && !P[b].schnitt) b++; const S = P.slice(a, b), leute = [];
      S.forEach((p, i) => { for (const g of p.g) { let n = null, nd = 0.14; for (const q of leute) { const l = q.o[q.o.length - 1]; if (l.i === i) continue; const d = Math.abs(l.x - g.x) + 0.5 * Math.abs(l.y - g.y); if (d < nd) { nd = d; n = q; } } if (!n) { n = { o: [] }; leute.push(n); } n.o.push({ i, ...g }); } });
      const L = leute.filter(q => q.o.length >= Math.max(2, S.length * 0.25)).map(q => { const x = new Float32Array(S.length), m = new Float32Array(S.length); let j = 0; for (let i = 0; i < S.length; i++) { while (j + 1 < q.o.length && q.o[j + 1].i <= i) j++; x[i] = q.o[j].x; if (q.o[j].i === i) m[i] = q.o[j].mund; } const g = new Float32Array(S.length); for (let i = 0; i < S.length; i++) { let s = 0, n = 0; for (let k = Math.max(0, i - 4); k <= Math.min(S.length - 1, i + 4); k++) { s += m[k]; n++; } g[i] = s / n; } return { x, g, w: median(q.o.map(o => o.w)), n: q.o.length }; }).sort((p, q) => q.w * q.n - p.w * p.n).slice(0, 4);
      const t0 = S[0].t, te = S[S.length - 1].t + 1 / TAKT;
      if (!L.length) { aus.push([t0, -1], [te - 0.001, -1]); a = b; continue; }
      const alle = [Math.min(...L.map(q => median(q.x) - q.w * 0.6)), Math.max(...L.map(q => median(q.x) + q.w * 0.6))], wer = new Int8Array(S.length);
      if (L.length > 1 && alle[1] - alle[0] > sicht * 0.95) {
        // Es beginnt mit dem, der am Anfang spricht. Gewechselt wird, wenn ein anderer 0,8 s lang deutlich mehr spricht; der Wechsel liegt dort, wo er anfing
        const summe = (q, u, v) => { let s = 0; for (let i = u; i < Math.min(v, S.length); i++) s += q.g[i]; return s; }, H = Math.round(0.8 * TAKT); let c = 0; L.forEach((q, i) => { if (summe(q, 0, 2 * TAKT) > summe(L[c], 0, 2 * TAKT) * 1.15) c = i; }); let seit = 0, neu = -1, ab = 0;
        for (let i = 0; i < S.length; i++) { let m = c; L.forEach((q, k) => { if (q.g[i] > L[m].g[i]) m = k; }); if (m !== c && L[m].g[i] > L[c].g[i] * 1.5 + 0.4) { if (neu !== m) { neu = m; ab = i; } if (i - ab >= H && i - seit >= 2 * TAKT) { for (let k = Math.max(seit, ab); k < i; k++) wer[k] = m; seit = Math.max(seit, ab); c = m; neu = -1; } } else neu = -1; wer[i] = c; }
      }
      const beide = L.length > 1 && alle[1] - alle[0] <= sicht * 0.95; let i = 0;
      while (i < S.length) { let j = i; while (j < S.length && wer[j] === wer[i]) j++; const q = L[wer[i]], ziel = k => (beide ? (alle[0] + alle[1]) / 2 : q.x[k]); const e = j < S.length ? S[j].t : te;
        // Der Weg des Kopfs, über zwei Sekunden geglättet (nach vorn und zurück, also ohne Nachlauf). Der Ausschnitt ruht, solange der Kopf nahe der Mitte bleibt
        const z = k => { let u = 0, n = 0; const r = Math.min(TAKT, k - i, j - 1 - k); for (let v = k - r; v <= k + r; v++) { u += ziel(v); n++; } return u / n; }; const e1 = z(Math.min(i + 1, j - 1)); let p = Math.max(e1 - 0.025, Math.min(e1 + 0.025, z(Math.min(i + 4, j - 1)))), alt = p; aus.push([S[i].t, px(p)]);
        for (let k = i + 1; k < j; k++) { const m = z(k); p = Math.max(m - 0.025, Math.min(m + 0.025, p)); if ((k - i) % 3 === 0 && k < j - 1) { if (p !== alt || k + 3 < j && Math.abs(z(k + 3) - p) > 0.025) aus.push([S[k].t, px(p)]); alt = p; } } aus.push([e - 0.001, px(p)]); i = j; }
      a = b;
    }
    return aus.map(([t, x]) => [+t.toFixed(3), +x.toFixed(4)]);
  };

  /* Ein Video ansehen: von a bis b, sechsmal je Sekunde */
  const folgen = async (A, a, b, sicht, o = {}) => {
    const SP = window.SP, T = A.dm && A.dm.video; if (!T || !A.webcodecs || (A.rot || 0) % 180 || b - a > 1200) return null;
    const N = await oeffnen(), R = new SP.FrameReader(A.file, T), BH = Math.round(BW * A.h / A.w), c = new OffscreenCanvas(BW, BH), x = c.getContext('2d', { willReadFrequently: true }), k = new OffscreenCanvas(320, 240), y = k.getContext('2d', { willReadFrequently: true }), P = []; let vor = null, g = [], klein = null;
    const zeichne = (z, f, w, h) => { z.setTransform(1, 0, 0, 1, 0, 0); if (A.rot === 180) z.setTransform(-1, 0, 0, -1, w, h); z.drawImage(f, 0, 0, w, h); };
    try {
      for (let i = 0; a + i / TAKT < b; i++) {
        if (o.signal && o.signal.aborted) return null; const t = a + i / TAKT, f = await R.at(t); if (!f) break; zeichne(x, f, BW, BH); const d = x.getImageData(0, 0, BW, BH).data, l = new Uint8Array(BW * BH); for (let q = 0; q < l.length; q++) l[q] = (d[q * 4] * 77 + d[q * 4 + 1] * 150 + d[q * 4 + 2] * 29) >> 8;
        // Schnitt in der Aufnahme: Das Bild ist im Ganzen ein anderes (grobes Raster 16 × 9)
        const r = new Float32Array(144); for (let v = 0; v < BH; v += 3) for (let u = 0; u < BW; u += 3) r[Math.min(8, Math.floor(v * 9 / BH)) * 16 + Math.floor(u * 16 / BW)] += l[v * BW + u]; let s = 0, m = 0; for (let q = 0; q < 144; q++) { r[q] /= (BW / 48) * (BH / 27); m += r[q]; if (klein) s += Math.abs(r[q] - klein[q]); } const schnitt = !!klein && s / 144 > 16 + m / 144 * 0.08; klein = r;
        if (i % 2 === 0 || schnitt) { zeichne(y, f, 320, 240); g = (await N.gesichter(y.getImageData(0, 0, 320, 240).data)).filter(q => q[4] - q[2] > 0.09); }
        const diff = (x0, y0, x1, y1) => { let n = 0, u = 0; x0 = Math.max(0, Math.round(x0 * BW)); x1 = Math.min(BW, Math.round(x1 * BW)); y0 = Math.max(0, Math.round(y0 * BH)); y1 = Math.min(BH, Math.round(y1 * BH)); for (let v = y0; v < y1; v++) for (let w = x0; w < x1; w++) { u += Math.abs(l[v * BW + w] - vor[v * BW + w]); n++; } return n ? u / n : 0; };
        P.push({ t, schnitt, g: g.map(([, x0, y0, x1, y1]) => { const w = x1 - x0, h = y1 - y0; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, mund: vor && !schnitt ? Math.max(0, diff(x0 + w * 0.25, y0 + h * 0.62, x1 - w * 0.25, y0 + h * 0.98) - 0.6 * diff(x0 + w * 0.2, y0 + h * 0.08, x1 - w * 0.2, y0 + h * 0.45)) : 0 }; }) }); vor = l; if (o.onP && i % 6 === 0) o.onP(i / TAKT / (b - a));
      }
    } finally { R.close(); N.zu(); }
    return P.length ? { blick: plan(P, sicht), takte: P.length, gesichter: Math.max(...P.map(p => p.g.length)), schnitte: P.filter(p => p.schnitt).length } : null;
  };
  // Der Ausschnitt zur Zeit s. Wer ihn von Hand verschiebt (frame.x), bekommt seinen festen Ausschnitt
  const rahmen = (f, s) => {
    const B = f && f.blick; if (!B || !B.length || f.mode !== 'fill' || Math.abs(f.x - Math.max(0, B[0][1])) > 2e-3) return f; let i = 0, j = B.length - 1; while (i < j) { const m = (i + j + 1) >> 1; if (B[m][0] <= s + 1e-4) i = m; else j = m - 1; }
    const p = B[i], q = B[i + 1]; if (p[1] < 0) return { ...f, mode: 'blur', x: 0.5, y: 0.42 }; return { ...f, x: q && q[1] >= 0 && q[0] - p[0] > 0.01 ? p[1] + (q[1] - p[1]) * Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0]))) : p[1] };
  };
  // Für die Automatik: alle Aufnahmen im Querformat
  const alle = async (P, halt, onP) => {
    const SP = window.SP, f = SP.canvasSize(P), M = new Map(); if (P.multi || !window.SP_ORT) return M;
    for (const k of P.takes) { const A = SP.A.get(k.asset); if (!A || !A.w || A.h < 700 || (A.w / A.h) / (f.w / f.h) <= 1.5 || P.demo) continue; const sicht = f.w / (A.w * f.h / A.h); try { const a = k.kept.length ? k.kept[0][0] : k.a0, b = k.kept.length ? k.kept[k.kept.length - 1][1] : k.b0, r = await folgen(A, a, b, sicht, { onP, signal: { get aborted() { try { halt(); return false; } catch (e) { return true; } } } }); halt(); if (r && r.blick.some(q => q[1] >= 0)) M.set(k.id, r);   /* nirgends ein Gesicht: wie bisher (SP.findSubject) */ } catch (e) { if (e && e.name === 'AbortError') throw e; console.warn('Ausschnitt folgt nicht:', e); } }
    return M;
  };
  const sauber = B => (Array.isArray(B) ? B.filter(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).slice(0, 5000).map(q => [+q[0], q[1] < 0 ? -1 : Math.min(1, +q[1])]) : null);
  window.SP_BLICK = Object.freeze({ folgen, plan, rahmen, alle, sauber });
})();
