/* Schnittplatz – aus langen Videos kurze Clips (docs/ABNAHME.md, V1 bis V8).
   1. lesen(file): nur das Verzeichnis der MP4, nicht das Video. So ist ein Video von zwei Stunden in Sekunden offen.
   2. hoeren(q): den Ton Stück für Stück dekodieren und durchhören, mehrere Stellen nebeneinander. Behalten werden nur Wörter
      und Lautstärke. Deutsch hört Vosk mit (schnell, für die Suche genau genug; die Untertitel schreibt später Whisper); in
      anderen Sprachen zählen Pausen und Stimme.
   3. stellen(o): zusammenhängende Stellen, die nach einer Pause beginnen und vor einer enden, nach festen Regeln bewertet.
   4. ausschnitt(q, a, b): die Stelle als eigene MP4. Es wird nichts neu gerechnet und nichts kopiert: ein neues Verzeichnis,
      dahinter das Stück der alten Datei. Ab da ist es ein gewöhnliches kurzes Video.
   Nichts davon verlässt das Handy. */
(function () {
  'use strict';
  const SR = 16000, LANG = 180, SCHRITT = 0.02;
  const ab = () => Object.assign(new Error('abgebrochen'), { name: 'AbortError' });

  /* ---------- 1. Verzeichnis ---------- */
  // Das Verzeichnis eines großen Videos sind einige Megabyte: Wird das Video danach doch ganz genommen, liest es das Laden nicht noch einmal
  const gelesen = new WeakMap(); let einmal = false;
  const lesen = async file => {
    const SP = window.SP; let dm = null; if (!einmal) { const D = SP.demux; einmal = true; SP.demux = f => { const p = gelesen.get(f); if (p) { gelesen.delete(f); return p; } return D(f); }; }
    try { const p = SP.demux(file); p.catch(() => {}); gelesen.set(file, p); dm = await p; } catch (e) { return null; }
    if (!dm.video || !dm.audio || dm.video.multi || dm.audio.pcm) return null;
    const dur = SP.lesbar({}, dm, file.size, Math.min(dm.dur, Math.max(dm.video.end, dm.audio.end))); return { file, dm, dur, name: String(file.name || 'Video').replace(/\.[^.]+$/, '') };
  };

  /* ---------- 4. Ausschnitt als eigene Datei ---------- */
  const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], u64 = n => [...u32(Math.floor(n / 4294967296)), ...u32(n >>> 0)];
  const str = s => [...s].map(c => c.charCodeAt(0));
  const verbinde = L => { let n = 0; for (const x of L) n += x.length; const o = new Uint8Array(n); let p = 0; for (const x of L) { o.set(x, p); p += x.length; } return o; };
  const box = (t, ...k) => { const d = verbinde(k); return verbinde([u32(d.length + 8), str(t), d]); };
  const voll = (t, v, f, ...k) => box(t, [v, (f >> 16) & 255, (f >> 8) & 255, f & 255], ...k);
  const tabelle = L => { const o = new Uint8Array(L.length * 4), d = new DataView(o.buffer); L.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return o; };
  const kinder = (d, a, e) => { const o = []; while (a + 8 <= e) { let n = d.getUint32(a), h = 8; if (n === 1) { n = d.getUint32(a + 8) * 4294967296 + d.getUint32(a + 12); h = 16; } else if (n === 0) n = e - a; if (n < h) break; o.push({ t: String.fromCharCode(d.getUint8(a + 4), d.getUint8(a + 5), d.getUint8(a + 6), d.getUint8(a + 7)), a, b: a + h, e: Math.min(e, a + n) }); a += n; } return o; };
  // die Beschreibung der Spuren (Codec, Drehung) steht im Verzeichnis und geht unverändert mit
  const kopfHolen = async q => {
    if (q.kopf) return q.kopf; const f = q.file; let o = 0, m = null;
    while (o + 8 <= f.size) { const h = new DataView(await f.slice(o, o + 16).arrayBuffer()); let n = h.getUint32(0); const t = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7)); if (n === 1) n = h.getUint32(8) * 4294967296 + h.getUint32(12); else if (n === 0) n = f.size - o; if (t === 'moov') { m = new DataView(await f.slice(o, o + n).arrayBuffer()); break; } if (n < 8) break; o += n; }
    if (!m) throw new Error('kein Index'); const w = kinder(m, 0, m.byteLength)[0], K = {};
    const kopie = b => new Uint8Array(m.buffer.slice(b.a, b.e)), in_ = (b, t) => b && kinder(m, b.b, b.e).find(x => x.t === t);
    for (const t of kinder(m, w.b, w.e)) { if (t.t !== 'trak') continue; const md = in_(t, 'mdia'), mi = in_(md, 'minf'), st = in_(mi, 'stbl'), hd = in_(md, 'hdlr'), tk = in_(t, 'tkhd'), id = m.getUint32(tk.b + (m.getUint8(tk.b) === 1 ? 20 : 12)); K[id] = { tkhd: kopie(tk), hdlr: kopie(hd), kopf: kopie(in_(mi, 'vmhd') || in_(mi, 'smhd')), stsd: kopie(in_(st, 'stsd')) }; }
    return (q.kopf = K);
  };
  const ausschnitt = async (q, a, b, name) => {
    const K = await kopfHolen(q), V = q.dm.video, T = q.dm.audio, ms = x => Math.round(x * 1000);
    let k = 0; for (let i = 0; i < V.n; i++) { if (V.key[i] && V.pts[i] <= a + 1e-3) k = i; else if (V.dts[i] > a + 2) break; }
    let e = k; while (e < V.n && V.dts[e] <= b + 0.1) e++;
    const t0 = V.pts[k]; let i0 = 0; while (i0 + 1 < T.n && T.pts[i0 + 1] <= t0 + 1e-6) i0++; let i1 = i0; while (i1 < T.n && T.pts[i1] < b + 0.1) i1++;
    if (e - k < 2 || i1 - i0 < 2) throw new Error('Diese Stelle ließ sich nicht herauslösen.');
    // Bild und Ton liegen im Video abwechselnd: ein Stück der Datei, das beides enthält; liegen sie weit auseinander, zwei
    const span = (S, x, y) => { let lo = Infinity, hi = 0, n = 0; for (let i = x; i < y; i++) { if (S.off[i] < lo) lo = S.off[i]; if (S.off[i] + S.size[i] > hi) hi = S.off[i] + S.size[i]; n += S.size[i]; } return { lo, hi, n }; };
    const sv = span(V, k, e), sa = span(T, i0, i1), lo = Math.min(sv.lo, sa.lo), hi = Math.max(sv.hi, sa.hi), zwei = hi - lo > 2 * (sv.n + sa.n) + 4e6, stuecke = zwei ? [sv, sa] : [{ lo, hi }];
    const bauen = basis => {
      const neu = (o, ton) => (zwei ? (ton ? basis + 16 + (sv.hi - sv.lo) + (o - sa.lo) : basis + 16 + (o - sv.lo)) : basis + 16 + (o - lo));
      const spur = (S, x, y, id, ton) => {
        const ts = ton ? Math.round(S.rate) : 90000, d0 = S.dts[x], D = []; for (let i = x; i < y; i++) D.push(Math.round((S.dts[i] - d0) * ts));
        const ende = i => (x + i + 1 < y ? D[i + 1] : D[i] + Math.max(1, Math.round(S.step * ts))), stts = [], ctts = [], groesse = [], ort = [], key = [];
        for (let i = 0; i < D.length; i++) { const d = ende(i) - D[i], c = Math.round((S.pts[x + i] - S.dts[x + i]) * ts), l = stts.length, m = ctts.length; if (l && stts[l - 1] === d) stts[l - 2]++; else stts.push(1, d); if (m && ctts[m - 1] === c) ctts[m - 2]++; else ctts.push(1, c); groesse.push(S.size[x + i]); ort.push(...u64(neu(S.off[x + i], ton))); if (S.key[x + i]) key.push(i + 1); }
        const n = D.length, lang = ende(n - 1), H = K[S.id], start = Math.max(0, Math.round((t0 - d0) * ts)), dauer = ms((lang - start) / ts), tk = H.tkhd.slice(), dv = new DataView(tk.buffer), v1 = tk[8] === 1;
        dv.setUint32(v1 ? 28 : 20, id); if (v1) { dv.setUint32(36, 0); dv.setUint32(40, dauer); } else dv.setUint32(28, dauer);
        const stbl = box('stbl', H.stsd, voll('stts', 0, 0, u32(stts.length / 2), tabelle(stts)), ctts.some((c, i) => i % 2 && c) ? voll('ctts', 1, 0, u32(ctts.length / 2), tabelle(ctts)) : [], ton || key.length === n ? [] : voll('stss', 0, 0, u32(key.length), tabelle(key)), voll('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)), voll('stsz', 0, 0, u32(0), u32(n), tabelle(groesse)), voll('co64', 0, 0, u32(n), new Uint8Array(ort)));
        return { dauer, d: box('trak', tk, box('edts', voll('elst', 0, 0, u32(1), u32(dauer), u32(start), [0, 1, 0, 0])), box('mdia', voll('mdhd', 0, 0, u32(0), u32(0), u32(ts), u32(lang), [0x55, 0xc4, 0, 0]), H.hdlr, box('minf', H.kopf, box('dinf', voll('dref', 0, 0, u32(1), voll('url ', 0, 1))), stbl))) };
      };
      const v = spur(V, k, e, 1, false), t = spur(T, i0, i1, 2, true);
      return box('moov', voll('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(Math.max(v.dauer, t.dauer)), [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0], u32(0), u32(0), u32(0), [0, 1, 0, 0], u32(0), u32(0), u32(0), [64, 0, 0, 0], new Uint8Array(24), u32(3)), v.d, t.d);
    };
    const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41')), moov = bauen(ftyp.length + bauen(0).length), menge = stuecke.reduce((n, s) => n + s.hi - s.lo, 0);
    const f = new File([ftyp, moov, verbinde([u32(1), str('mdat'), u64(menge + 16)]), ...stuecke.map(s => q.file.slice(s.lo, s.hi))], name || 'clip.mp4', { type: 'video/mp4', lastModified: q.file.lastModified || 0 });
    return { file: f, von: Math.max(0, a - t0), bis: b - t0 };      // das Stück beginnt am Schlüsselbild davor: Der Clip beginnt bei „von“
  };

  /* ---------- 2. Durchhören ---------- */
  // von der Rate der Aufnahme auf 16 kHz (gefensterter Sinc, 64 Zwischenstellen)
  const wandler = rate => {
    const r = rate / SR, N = Math.ceil(8 * Math.max(1, r)), P = 64, tab = [], fc = 0.92 * Math.min(1, 1 / r);
    for (let p = 0; p < P; p++) { const h = new Float32Array(2 * N); let s = 0; for (let i = 0; i < 2 * N; i++) { const x = i - N + 1 - p / P, w = 0.5 + 0.5 * Math.cos(Math.PI * Math.max(-1, Math.min(1, x / N))), y = x === 0 ? fc : Math.sin(Math.PI * fc * x) / (Math.PI * x); h[i] = y * w; s += h[i]; } for (let i = 0; i < 2 * N; i++) h[i] /= s; tab.push(h); }
    let rest = new Float32Array(N), pos = N;
    return x => { const b = new Float32Array(rest.length + x.length); b.set(rest); b.set(x, rest.length); const o = []; while (pos + N + 1 < b.length) { const i = Math.floor(pos), h = tab[Math.floor((pos - i) * P)]; let s = 0; for (let k = 0, j = i - N + 1; k < 2 * N; k++, j++) s += h[k] * b[j]; o.push(s); pos += r; } const weg = Math.max(0, Math.floor(pos) - N); rest = b.slice(weg); pos -= weg; return o; };
  };
  // Eine Spur: die Tonstücke i0 bis i1 der Reihe nach, sekundenweise an nimm(ton, zeit)
  const spur = async (q, i0, i1, nimm, signal) => {
    const T = q.dm.audio, W = wandler(T.rate); let err = null, puf = [], zeit = T.pts[i0], naechste = null;
    const cfg = { codec: T.codec, sampleRate: Math.round(T.rate), numberOfChannels: T.channels || 2 }; if (T.description) cfg.description = T.description;
    const dec = new AudioDecoder({ error: e => { err = e; }, output: d => { try {
      const n = d.numberOfFrames, c = Math.min(2, d.numberOfChannels), x = new Float32Array(n), y = new Float32Array(n); d.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); if (c > 1) { d.copyTo(y, { planeIndex: 1, format: 'f32-planar' }); for (let i = 0; i < n; i++) x[i] = (x[i] + y[i]) / 2; }
      const t = d.timestamp / 1e6; if (naechste !== null && t - naechste > 0.05 && t - naechste < 600) for (const s of W(new Float32Array(Math.round((t - naechste) * d.sampleRate)))) puf.push(s);
      naechste = t + n / d.sampleRate; for (const s of W(x)) puf.push(s);
    } catch (e) { err = e; } finally { d.close(); } } });
    const ausgeben = async rest => { while (puf.length >= SR || (rest && puf.length)) { const x = Float32Array.from(puf.splice(0, SR)), n = x.length; await nimm(x, zeit); zeit += n / SR; if (signal.aborted) throw ab(); } };
    try {
      dec.configure(cfg);
      for (let i = i0; i < i1;) {
        let j = i, e = T.off[i] + T.size[i]; while (j + 1 < i1 && T.off[j + 1] >= e && T.off[j + 1] - e <= 131072 && T.off[j + 1] + T.size[j + 1] - T.off[i] <= 2097152) { j++; e = T.off[j] + T.size[j]; }
        const b = await q.file.slice(T.off[i], e).arrayBuffer(); if (b.byteLength < e - T.off[i]) break;
        for (let k = i; k <= j; k++) { if (err) throw err; dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(T.pts[k] * 1e6), data: new Uint8Array(b, T.off[k] - T.off[i], T.size[k]) })); if (dec.decodeQueueSize > 60) { for (let n = 0; dec.decodeQueueSize > 20 && n < 400 && !err; n++) await window.SP.sleep(4); await ausgeben(false); } }
        i = j + 1; await ausgeben(false);
      }
      await dec.flush(); if (err) throw err; await ausgeben(true);
    } finally { if (dec.state !== 'closed') dec.close(); }
  };
  const hoeren = async (q, o = {}) => {
    const SP = window.SP, G = window.SP_WORTGRENZEN, signal = o.signal || { aborted: false }, T = q.dm.audio, worte = [], pegel = new Float32Array(Math.ceil(q.dur / SCHRITT) + 60).fill(-90);
    const mit = o.lang === 'de' && G && G.oeffnen && await G.available(), kerne = navigator.hardwareConcurrency || 4, gb = navigator.deviceMemory || 4;
    const K = Math.max(1, Math.min(q.dur < 240 ? 1 : 3, kerne <= 2 ? 2 : kerne - 3, gb >= 8 ? 3 : gb >= 4 ? 2 : 1)), fertig = new Float64Array(K), t0 = performance.now();   // jede Spur braucht gut 450 MB (gemessen an einer Stunde Video)
    let n = T.n; while (n > 1 && T.pts[n - 1] >= q.dur) n--;
    let fehler = null; const zu = { get aborted() { return signal.aborted || !!fehler; } };
    const teil = async k => {
      const i0 = Math.round(n * k / K), i1 = Math.round(n * (k + 1) / K); let job = null; const von = T.pts[i0];
      const wort = m => { const r = m && m.result; if (r && Array.isArray(r.result)) for (const w of r.result) if (w.word !== '[unk]') worte.push({ s: von + w.start, e: von + w.end, t: w.word, c: w.conf }); };
      try {
        if (mit) { job = await G.oeffnen(true); await job.send({ action: 'create', recognizerId: 'l', sampleRate: SR }); job.set({ action: 'set', key: 'words', recognizerId: 'l', value: true }); }
        await spur(q, i0, i1, async (x, t) => {
          const m = SR * SCHRITT; for (let a = 0; a + m <= x.length; a += m) { let s = 0; for (let i = 0; i < m; i++) s += x[a + i] * x[a + i]; const z = Math.round((t + a / SR) / SCHRITT); if (z >= 0 && z < pegel.length) pegel[z] = 10 * Math.log10(s / m + 1e-9); }
          if (job) { for (let i = 0; i < x.length; i++) x[i] *= 32768; wort(await job.send({ action: 'audioChunk', recognizerId: 'l', data: x, sampleRate: SR }, [x.buffer])); } else await SP.sleep(0);
          fertig[k] = t - von; const p = fertig.reduce((a, b) => a + b, 0) / q.dur, s = (performance.now() - t0) / 1000; if (o.onP) o.onP(Math.min(1, p), p > 0.02 ? s / p - s : 0, von + fertig[k]);
        }, zu);
        if (job) wort(await job.send({ action: 'retrieveFinalResult', recognizerId: 'l' }));
      } finally { if (job) job.close(); }
    };
    await Promise.all([...Array(K).keys()].map(k => teil(k).catch(e => { fehler = fehler || e; }))); if (fehler) throw fehler;
    worte.sort((a, b) => a.s - b.s); return { dur: q.dur, worte, pegel, mit: !!mit, sekunden: (performance.now() - t0) / 1000, spuren: K };
  };

  /* ---------- 3. Gute Stellen ---------- */
  // Sinneinheiten: Sprache zwischen zwei Pausen ab 0,4 s
  const einheiten = H => {
    const P = H.pegel, n = Math.min(P.length, Math.ceil(H.dur / SCHRITT)), s = Float32Array.from(P.subarray(0, n)).filter(x => x > -88).sort(); if (s.length < 50) return [];
    const leise = s[Math.floor(s.length * 0.1)], laut = s[Math.floor(s.length * 0.9)], grenze = Math.max(leise + 6, leise + (laut - leise) * 0.35), U = []; let a = -1, still = 0;
    for (let i = 0; i <= n; i++) { const an = i < n && P[i] > grenze; if (an) { if (a < 0) a = i; still = 0; } else if (a >= 0 && (++still * SCHRITT >= 0.4 || i === n)) { const e = i - still + 1; if ((e - a) * SCHRITT >= 0.25) U.push({ s: a * SCHRITT, e: e * SCHRITT }); a = -1; still = 0; } }
    let w = 0; for (const u of U) { let m = 0, k = 0; for (let i = Math.round(u.s / SCHRITT); i < Math.round(u.e / SCHRITT); i++) if (P[i] > grenze) { m += P[i]; k++; } u.db = k ? m / k : -60; u.w = []; while (w < H.worte.length && (H.worte[w].s + H.worte[w].e) / 2 < u.e + 0.2) { if ((H.worte[w].s + H.worte[w].e) / 2 >= u.s - 0.2) u.w.push(H.worte[w]); w++; } }
    return U;
  };
  const LAENGE = { kurz: [12, 30, 21], mittel: [20, 60, 38], lang: [40, 90, 62] };
  const FRAGE = /^(warum|wieso|weshalb|wie|was|wer|wen|wem|wann|wo|woher|welche[rsnm]?|kennst|kennt|weißt|wisst|wusstest|wusstet|hast du|habt ihr|bist du|seid ihr|willst|wollt ihr|glaubst)\b/, SCHLECHT = /^(und|aber|also|dann|deswegen|deshalb|weil|oder|denn|dass|sondern|außerdem|genau|ja|nein|nee|äh|ähm|sowas|trotzdem|sonst|danach|dadurch|dafür|davon|damit|wobei|obwohl)\b/;
  const STARK = new Set('nie niemals immer kostenlos sofort geheimnis wichtig wichtigste wichtigsten beste besten größte größten größter fehler trick tricks problem lösung garantiert niemand jeder alles nichts verliert gewinnt achtung stopp wahrheit krass schlimmste schlimmsten verboten unglaublich verrückt tatsächlich ehrlich überrascht falsch gefährlich leben tod geld million millionen'.split(' '));
  const ZAHL = /^(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|dreißig|fünfzig|hundert|tausend|prozent|euro|million|millionen|\d+)$|(zehn|zig|hundert|tausend)$/, ANREDE = /^(du|dir|dich|dein|deine|deinen|deiner|ihr|euch|euer|eure)$/;
  const FUELL = new Set('diese dieser dieses diesen einen einem einer eines werden wurde wurden haben hatte hatten sollte könnte können müssen möchte irgendwie eigentlich natürlich vielleicht einfach wirklich immer wieder schon nicht sondern zwischen unter gegen durch ihnen andere anderen jetzt heute damit danach'.split(' '));
  // Womit die Stelle anfängt, in ihren eigenen Worten: Daran erkennt man sie wieder, wenn kein Thema heraussticht
  const anfang = (U, i, j) => { let t = ''; for (let x = i; x <= j; x++) for (const w of U[x].w) { if (t.length + w.t.length > 34) return t + ' …'; t += t ? ' ' + w.t : w.t[0].toUpperCase() + w.t.slice(1); } return t; };
  const stellen = (H, laenge = 'mittel') => {
    const U = H.U || (H.U = einheiten(H)), [min, max, ziel] = LAENGE[laenge] || LAENGE.mittel, n = U.length; if (!n) return [];
    const med = L => { const s = [...L].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, mdb = med(U.map(u => u.db)), mit = H.mit && H.worte.length > 20, tempo = med(U.filter(u => u.w.length > 3).map(u => u.w.length / (u.e - u.s))) || 2.5;
    const df = new Map(); if (mit) for (const w of H.worte) if (w.t.length > 4 && !FUELL.has(w.t)) df.set(w.t, (df.get(w.t) || 0) + 1);
    const luecke = i => (i <= 0 ? 2 : i >= n ? 2 : U[i].s - U[i - 1].e), K = [];
    for (let i = 0; i < n; i++) for (let j = i, rede = 0, bruch = 0; j < n; j++) {
      rede += U[j].e - U[j].s; if (j > i) bruch += Math.max(0, Math.min(2, luecke(j)) - 0.8);      // eine lange Pause mitten darin: Dort beginnt meist etwas Neues
      const L = U[j].e - U[i].s; if (L > max) break; if (L < min) continue;
      let p = Math.min(luecke(i), 1.5) * 0.9 + Math.min(luecke(j + 1), 1.5) * 1.1 - Math.abs(L - ziel) / ziel * (L < ziel ? 0.7 : 1) - bruch * 1.6 - Math.max(0, 1 - rede / L - 0.2) * 3; const grund = [];
      let lauter = 0, k = 0; for (let x = i; x <= j; x++) { lauter += (U[x].db - mdb) * (U[x].e - U[x].s); k += U[x].e - U[x].s; } lauter /= k; p += Math.max(-1, Math.min(1.2, lauter * 0.25)); if (lauter > 2) grund.push([0.8, 'Hier wird es lebhaft']);
      if (mit) {
        const W = []; for (let x = i; x <= j; x++) W.push(...U[x].w); if (W.length < 12) continue; const kopf = W.slice(0, 12).map(w => w.t), satz = kopf.join(' ');
        if (FRAGE.test(satz)) { p += 1.8; grund.push([1.8, 'Beginnt mit einer Frage']); } else if (SCHLECHT.test(satz)) p -= 1.6;
        const st = kopf.filter(t => STARK.has(t)).length, za = W.filter(w => ZAHL.test(w.t)).length, an = kopf.filter(t => ANREDE.test(t)).length;
        if (st) { p += Math.min(1.6, st * 0.9); grund.push([1.2, 'Starker Anfang']); } if (an) { p += 0.5; grund.push([0.4, 'Spricht deine Zuschauer an']); } if (za >= 2) { p += 0.5; grund.push([0.5, 'Nennt konkrete Zahlen']); }
        p += Math.max(-0.8, Math.min(0.8, (W.length / k / tempo - 1) * 1.6));
        const z = new Map(); for (const w of W) if (df.has(w.t)) z.set(w.t, (z.get(w.t) || 0) + 1); let thema = 0; for (const [t, c] of z) if (c > 1) thema += c * c / df.get(t); thema = Math.min(1.4, thema * 0.35); p += thema; if (thema > 0.9) grund.push([thema * 0.7, 'Bleibt bei einem Thema']);
      }
      K.push({ i, j, a: U[i].s, b: U[j].e, p, grund: grund.sort((x, y) => y[0] - x[0]).map(x => x[1])[0] || 'Klarer Anfang, klares Ende' });
    }
    K.sort((x, y) => y.p - x.p); const o = [], viele = Math.max(3, Math.min(10, Math.round(H.dur / 240) + 2));
    for (const c of K) { if (o.every(q => c.b < q.a + 1 || c.a > q.b - 1)) o.push(c); if (o.length >= viele) break; }
    // Worum es geht: Wörter, die in der Stelle mehrmals fallen und im Rest selten. Nur solche: Was das schnelle Mithören einmal
    // hört, kann falsch sein; was mehrmals gleich ankommt, stimmt fast immer
    const thema = c => { if (!mit) return ''; const z = new Map(); for (let x = c.i; x <= c.j; x++) for (const w of U[x].w) if (df.has(w.t)) z.set(w.t, (z.get(w.t) || 0) + 1); return [...z].filter(([t, n]) => n > 1 && n / df.get(t) >= 0.5).sort((a, b) => b[1] * b[1] / df.get(b[0]) - a[1] * a[1] / df.get(a[0]) || b[0].length - a[0].length).slice(0, 2).map(([t]) => t[0].toUpperCase() + t.slice(1)).join(', '); };
    return o.map(c => ({ ...c, thema: thema(c), satz: mit ? anfang(U, c.i, c.j) : '', an: false }));
  };
  // Anfang oder Ende auf die nächste Pause rücken
  const ruecken = (H, c, was, d) => {
    const U = H.U || [], k = { ...c };
    // Frei gewählt (dort spricht niemand): in Schritten von zwei Sekunden
    if (c.fest || !U.length) { if (was === 'a') k.a = Math.max(0, Math.min(c.b - 3, c.a + 2 * d)); else k.b = Math.min(H.dur, Math.max(c.a + 3, c.b + 2 * d)); return k.b - k.a > 180 ? c : k; }
    if (was === 'a') k.i = Math.max(0, Math.min(k.j, k.i + d)); else k.j = Math.max(k.i, Math.min(U.length - 1, k.j + d)); k.a = U[k.i].s; k.b = U[k.j].e; if (c.satz) k.satz = anfang(U, k.i, k.j); return k.b - k.a > 180 || k.b - k.a < 3 ? c : k; };
  // Eigene Stelle ab t: der Satz, in dem t liegt, bis nahe an die gewünschte Länge
  const eigene = (H, t, laenge) => { const U = H.U || (H.U = einheiten(H)), ziel = (LAENGE[laenge] || LAENGE.mittel)[2]; if (!U.length) return { i: 0, j: 0, a: t, b: Math.min(H.dur, t + ziel), an: true, grund: 'Selbst gewählt' }; let i = U.findIndex(u => u.e > t);
    // Wird ab hier länger nicht gesprochen (etwas wird gezeigt), gilt genau die gewählte Stelle: nicht der nächste Satz irgendwo weiter hinten
    const frei = { i: Math.max(0, i), j: Math.max(0, i), a: Math.min(t, Math.max(0, H.dur - 3)), b: Math.min(H.dur, t + ziel), an: true, grund: 'Selbst gewählt', fest: true };
    if (i < 0 || U[i].s > t + 3) return frei;
    let j = i; while (j + 1 < U.length && U[j + 1].e - U[i].s <= ziel) j++; if (U[j].e - U[i].s > ziel * 1.5) return frei;      // ohne Pause durchgeredet: die gewünschte Länge, nicht alles
    return { i, j, a: U[i].s, b: U[j].e, an: true, grund: 'Selbst gewählt', satz: H.mit ? anfang(U, i, j) : '' }; };

  window.SP_CLIPS = Object.freeze({ LANG, LAENGE, lesen, ausschnitt, hoeren, einheiten, stellen, ruecken, eigene, wandler });
})();
