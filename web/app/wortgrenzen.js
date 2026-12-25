/* Schnittplatz als Android-App: Wortgrenzen hören statt schätzen (docs/ABNAHME.md, U1 und W1).
   Whisper schreibt den Text, sagt aber nicht genau, wann jedes Wort beginnt und endet. Bisher wurden die Zeiten aus der
   Lautstärke geschätzt. Hier hört Vosk (Kaldi als WebAssembly, deutsches Modell in asr/vosk/) nach: Es bekommt den Text
   jedes Fensters als Grammatik und legt ihn auf denselben Ton, den Whisper gehört hat. Wörter, die Vosk nicht findet,
   legt die Schätzung zwischen ihre gehörten Nachbarn. Wo eine Pause ist, gilt die Kante aus der Lautstärke.
   Fehlt das Modell (Seite im Browser) oder ist die Sprache nicht Deutsch, bleibt es bei der Schätzung.
   Aufruf aus der Seite (tools/prepare_assets.py): SP.asrPlace nach dem Mitschreiben → place(A, wins, per, pcm, lang, opt);
   SP.alignTo für eigenen Text → later(assetId), im Hintergrund */
(function () {
  'use strict';
  /* Schutz vor Erkennungsfehlern, die als Schimpfwort im Untertitel stünden (erster Testclip: „negerianischen“ statt
     „nigerianischen“). Whisper schreibt hier ein Wort, das es nicht gibt; die Berichtigung ist eindeutig. Gilt nur für
     solche Nicht-Wörter. Was jemand wirklich sagt, bleibt stehen: Die App schreibt mit, sie redigiert nicht.
     Aufruf aus der Seite, bevor die Wörter ins Projekt kommen (tools/prepare_assets.py). */
  const SCHUTZ = [[/([Nn])eger(?=ia)/g, (m, n) => n + 'iger']];      // Negeria, negerianisch, Negerianer … → Nigeria, nigerianisch, Nigerianer
  /* Gemerkte Schreibweisen (docs/ABNAHME.md, N5): Namen und Fachwörter schreibt Whisper immer gleich falsch. Wer im
     einfachen Modus ein Wort berichtigt und „merken“ tippt, bekommt es in jedem weiteren Video gleich richtig.
     Die Liste liegt nur auf diesem Handy. Verglichen wird das ganze Wort ohne Satzzeichen, Groß und Klein gleich. */
  const MERK = 'sp.schreibweisen', klein = s => String(s).toLocaleLowerCase('de-DE');
  const teile = t => { const m = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u.exec(String(t)); return m ? [m[1], m[2], m[3]] : ['', String(t), '']; };
  const lesen = () => { try { const l = JSON.parse(localStorage.getItem(MERK) || '[]'); return Array.isArray(l) ? l.filter(x => x && typeof x.von === 'string' && typeof x.zu === 'string' && x.von && x.zu).slice(0, 300) : []; } catch (e) { return []; } };
  const schreiben = l => { try { localStorage.setItem(MERK, JSON.stringify(l.slice(0, 300))); } catch (e) { /* voll oder gesperrt: dann gilt es nur für dieses Video */ } };
  window.SP_SCHREIBWEISEN = {
    liste: lesen, teile,
    merken: (von, zu) => { von = String(von).trim().slice(0, 60); zu = String(zu).trim().slice(0, 60); if (!von || !zu || /\s/.test(von) || /\s/.test(zu) || klein(von) === klein(zu)) return false; const l = lesen().filter(x => klein(x.von) !== klein(von) && klein(x.von) !== klein(zu)); l.unshift({ von, zu }); schreiben(l); return true; },      // die Gegenrichtung (zu → …) hebt eine alte Regel auf: sonst drehten sich zwei im Kreis
    vergessen: von => schreiben(lesen().filter(x => klein(x.von) !== klein(von))),
    // Wörter mit gemerkter Schreibweise berichtigen: [Wörter, Anzahl der Berichtigungen]
    anwenden: (words, liste) => {
      const M = new Map((liste || lesen()).map(x => [klein(x.von), x.zu])); let n = 0; if (!M.size) return [words || [], 0];
      const out = (words || []).map(w => { const [a, k, z] = teile(w.t), zu = M.get(klein(k)); if (zu == null || zu === k) return w; n++; return { ...w, t: a + zu + z }; });
      return [out, n];
    }
  };
  const rein = words => {
    let n = 0;
    const out = (words || []).map(w => { let t = String(w.t); for (const [re, to] of SCHUTZ) t = t.replace(re, to); if (t === w.t) return w; n++; return { ...w, t }; });
    const [fertig, m] = window.SP_SCHREIBWEISEN.anwenden(out);
    return { fertig, n, m };
  };
  window.SP_WORTSCHUTZ = words => { const r = rein(words); window.SP_WORTSCHUTZ.zuletzt = r.n; window.SP_WORTSCHUTZ.gemerkt = r.m; return r.fertig; };
  // Dasselbe für den Text, der schon beim Zuhören auf dem Bild steht (app/einfach.js), ohne mitzuzählen
  window.SP_WORTSCHUTZ.text = s => rein(String(s || '').split(/\s+/).filter(Boolean).map(t => ({ t }))).fertig.map(w => w.t).join(' ');

  const BASE = 'asr/vosk/', LIST = BASE + 'de/dateien.json', DE = 50261, SR = 16000;
  // Vosk rechnet in Schritten von 30 ms und setzt Wortgrenzen im Mittel 20 ms nach der echten Grenze: gemessen an drei
  // Stimmen (Aufnahmen A, B, C) mit +20, +21 und +20 ms im Fluss der Rede. Halb ist das die Rasterung (Mitte des Schritts).
  const LATE = 0.02;
  // So weit darf eine gehörte Grenze von der Kante einer Pause liegen, damit sie auf die Kante rückt. Als Pause gilt Stille ab
  // 120 ms; kürzere Stille zwischen zwei Wörtern ist meist der Verschluss vor „d“, „t“, „b“ und gehört zur Lautgrenze.
  const SNAP = 0.12, PAUSE = 0.12;
  const G = { last: null, error: '', diagnose: false, diag: [] };
  let avail = null;

  const available = async () => {
    if (avail === null) { try { const r = await fetch(LIST, { cache: 'no-store' }); avail = r.ok; } catch (e) { avail = false; } }
    return avail;
  };

  /* ---------- Arbeiter: jede Nachricht außer „set“ bekommt genau eine Antwort, in derselben Reihenfolge ---------- */
  // Wie bei Whisper lädt die Seite alles selbst (Arbeiter als Text, Modell als Dateien) und übergibt es: In der App beantwortet
  // nur die Seite Anfragen an die eigenen Dateien sicher.
  // frei: mit dem großen Sprachmodell (graph/Gr.fst) für freies Hören ohne vorgegebenen Text (app/clips.js, lange Videos)
  const open = async (frei = false) => {
    const get = async (u, size) => { const r = await fetch(u); const b = await r.arrayBuffer(); if (!r.ok || (size !== undefined && b.byteLength !== size)) throw new Error(`Wortgrenzen: ${u} fehlt oder ist unvollständig`); return b; };
    const src = new TextDecoder().decode(await get(BASE + 'worker.js')), list = JSON.parse(new TextDecoder().decode(await get(LIST)));
    const files = []; for (const [name, size] of list.dateien) if (frei || name !== 'graph/Gr.fst') files.push([name, size ? await get(BASE + 'de/' + name, size) : new ArrayBuffer(0)]);   // leere Dateien gibt es nicht in jedem Paket
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), w = new Worker(url), q = [], job = { w, dead: null };
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    w.onmessage = e => { const k = q.shift(); if (!k) return; const m = e.data; if (m && m.event === 'error') k.no(new Error('Wortgrenzen: ' + m.error)); else k.ok(m); };
    w.onerror = e => { e.preventDefault && e.preventDefault(); job.dead = new Error('Wortgrenzen: ' + (e.message || 'Arbeiter abgestürzt')); for (const k of q.splice(0)) k.no(job.dead); };
    job.send = (msg, transfer = []) => new Promise((ok, no) => { if (job.dead) { no(job.dead); return; } q.push({ ok, no }); w.postMessage(msg, transfer); });
    job.set = msg => w.postMessage(msg);
    job.close = () => { try { w.postMessage({ action: 'terminate' }); } catch (e) { /* schon zu */ } setTimeout(() => w.terminate(), 3000); };
    job.set({ action: 'set', key: 'logLevel', value: -2 });       // nur Fehler, kein Protokoll von Kaldi
    try { job.info = (await job.send({ action: 'load', modelUrl: LIST, files }, files.map(f => f[1]))).result || {}; } catch (e) { w.terminate(); throw e; }
    return job;
  };

  // Ein Fenster hören: Ton (16 kHz, Wertebereich wie 16 Bit, so erwartet es Kaldi) und Grammatik (Sätze aus Wörtern)
  let seq = 0;
  const hear = async (job, audio, grammar) => {
    const id = 'f' + (++seq), out = [];
    const take = m => { const r = m && m.result; if (r && Array.isArray(r.result)) out.push(...r.result); };
    await job.send({ action: 'create', recognizerId: id, sampleRate: SR, grammar: JSON.stringify(grammar) });
    job.set({ action: 'set', key: 'words', recognizerId: id, value: true });
    take(await job.send({ action: 'audioChunk', recognizerId: id, data: audio, sampleRate: SR }, [audio.buffer]));
    take(await job.send({ action: 'retrieveFinalResult', recognizerId: id }));
    await job.send({ action: 'remove', recognizerId: id });
    return out;
  };

  /* ---------- Text in Wörter, wie Vosk sie kennt (klein, ohne Satzzeichen, Zahlen ausgeschrieben) ---------- */
  const E = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  const Z = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
  const u100 = (n, alone) => n < 20 ? (n === 1 && !alone ? 'ein' : E[n]) : (n % 10 ? (n % 10 === 1 ? 'ein' : E[n % 10]) + 'und' : '') + Z[Math.floor(n / 10)];
  const u1000 = (n, alone) => n < 100 ? u100(n, alone) : (Math.floor(n / 100) === 1 ? 'ein' : E[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? u100(n % 100, true) : '');
  const zahl = n => n < 1000 ? u1000(n, true) : n < 1e6 ? (Math.floor(n / 1000) === 1 ? 'ein' : u1000(Math.floor(n / 1000), false)) + 'tausend' + (n % 1000 ? u1000(n % 1000, true) : '') : null;
  const jahr = n => u100(Math.floor(n / 100), true) + 'hundert' + (n % 100 ? u100(n % 100, true) : '');
  const number = s => {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');                    // 1.000 (Tausender)
    const m = s.match(/^(\d+)(?:[.,](\d+))?$/); if (!m) return null;
    const n = Number(m[1]), head = m[1].length === 4 && n >= 1100 && n < 2000 && !m[2] ? jahr(n) : zahl(n);
    if (!head) return null;
    if (!m[2]) return [head];
    return [head, 'komma', ...(m[2].length <= 2 && m[2][0] !== '0' ? [zahl(Number(m[2]))] : [...m[2]].map(d => E[Number(d)]))];
  };
  const tokensOf = text => {
    const t = String(text).toLowerCase().replace(/[’`´]/g, "'"), pct = t.includes('%');
    const w = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!w) return [];
    const n = /^\d/.test(w) ? number(w) : null;
    return n ? [...n, ...(pct ? ['prozent'] : [])] : [w];
  };

  // Wörter, die das Modell nicht kennt, sind im Deutschen oft zusammengesetzt („losgeflogen“, „Schnittplatz“, „Social-Media“).
  // Dann hört Vosk die Teile („los geflogen“), sonst steht [unk] für das ganze Wort (das macht der Arbeiter). Erst an den
  // Bindestrichen, sonst Teile ab 3 Buchstaben, so gleich lang wie möglich, höchstens drei.
  const splits = w => {
    const out = [], n = w.length;
    if (w.includes('-')) { const p = w.split('-').filter(Boolean); return p.length > 1 && p.length <= 4 ? [p] : out; }
    if (n < 6 || !/^\p{L}+$/u.test(w)) return out;
    for (let i = 3; i <= n - 3; i++) out.push([w.slice(0, i), w.slice(i)]);
    for (let i = 3; i <= n - 6; i++) for (let j = i + 3; j <= n - 3; j++) out.push([w.slice(0, i), w.slice(i, j), w.slice(j)]);
    return out;
  };
  const compose = async (job, words) => {
    const ask = async list => { const u = [...new Set(list)]; if (!u.length) return new Map(); const r = await job.send({ action: 'vocab', words: u }); return new Map(u.map((w, i) => [w, r.known[i]])); };
    const known = await ask(words), map = new Map();
    const unknown = [...known].filter(([, k]) => !k).map(([w]) => w), cands = new Map(unknown.map(w => [w, splits(w)]));
    const parts = await ask([...cands.values()].flat(2));
    for (const [w, list] of cands) {
      let best = null;
      for (const c of list) if (c.every(x => parts.get(x)) && (!best || c.length < best.length || (c.length === best.length && Math.min(...c.map(x => x.length)) > Math.min(...best.map(x => x.length))))) best = c;
      if (best) map.set(w, best);
    }
    return map;
  };

  /* ---------- Gehörte Wörter den geschriebenen zuordnen (Editierdistanz; [unk] steht für ein Wort, das Vosk nicht kennt) ---------- */
  const pairUp = (P, V) => {
    const n = P.length, m = V.length, GAP = 0.75, D = [], B = [];
    for (let i = 0; i <= n; i++) { D.push(new Float64Array(m + 1)); B.push(new Uint8Array(m + 1)); }
    for (let i = 1; i <= n; i++) { D[i][0] = i * GAP; B[i][0] = 1; }
    for (let j = 1; j <= m; j++) { D[0][j] = j * GAP; B[0][j] = 2; }
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const v = V[j - 1].word, c = v === P[i - 1].t ? 0 : v === '[unk]' ? 0.35 : 1;
      let best = D[i - 1][j - 1] + c, b = 0;
      if (D[i - 1][j] + GAP < best) { best = D[i - 1][j] + GAP; b = 1; }
      if (D[i][j - 1] + GAP < best) { best = D[i][j - 1] + GAP; b = 2; }
      D[i][j] = best; B[i][j] = b;
    }
    const hit = new Array(n).fill(-1);
    for (let i = n, j = m; i > 0 || j > 0;) {
      const b = B[i][j];
      if (i > 0 && j > 0 && b === 0) { const v = V[j - 1].word; if (v === P[i - 1].t || v === '[unk]') hit[i - 1] = j - 1; i--; j--; } else if (i > 0 && (b === 1 || j === 0)) i--; else j--;
    }
    return hit;
  };

  // Ein Fenster: W sind die geschätzten Wörter (Zeit im Video), V die gehörten (Zeit im gepackten Fenster)
  const placeWindow = (SP, A, win, W, V, stat, tokenize) => {
    const toks = W.map(w => tokenize(w.t)), P = [];
    toks.forEach((ts, i) => ts.forEach(t => P.push({ t, i })));
    const at = V.map(v => ({ word: v.word, s: SP.asrMap(win, Math.max(0, v.start - LATE)), e: SP.asrMap(win, Math.max(0, v.end - LATE), true) }));
    const hit = pairUp(P, at), got = W.map(() => ({ n: 0, s: Infinity, e: -Infinity }));
    if (G.diagnose) G.diag.push({ win: win.i, tokens: P.map(p => p.t), heard: at.map(v => [v.word, +v.s.toFixed(3), +v.e.toFixed(3)]), hit });
    P.forEach((p, k) => { const j = hit[k]; if (j < 0) return; const g = got[p.i]; g.n++; g.s = Math.min(g.s, at[j].s); g.e = Math.max(g.e, at[j].e); });
    const out = W.map((w, i) => ({ ...w, heard: toks[i].length > 0 && got[i].n === toks[i].length && got[i].e > got[i].s }));
    out.forEach((w, i) => { if (w.heard) { w.s = got[i].s; w.e = got[i].e; } });
    // Nicht gehörte Wörter: geschätzt, aber zwischen den gehörten Nachbarn. Ihre Außenkanten sind dann die gehörten Kanten
    // der Nachbarn (hs, he), nur die Grenzen zwischen mehreren nicht gehörten Wörtern bleiben geschätzt.
    out.forEach(w => { w.hs = w.he = w.heard; });
    for (let i = 0; i < out.length;) {
      if (out[i].heard) { i++; continue; }
      let j = i; while (j + 1 < out.length && !out[j + 1].heard) j++;
      const L = out[i - 1], R = out[j + 1], a = L ? L.e : Math.min(out[i].s, R ? R.s : out[i].s), b = Math.max(a, R ? R.s : out[j].e);
      const run = out.slice(i, j + 1), fit = b - a >= 0.06 * run.length ? SP.alignText(A, run.map(w => w.t).join(' '), a, b) : [];
      run.forEach((w, k) => {
        if (fit.length === run.length) { w.s = fit[k].s; w.e = fit[k].e; } else { w.s = a + (b - a) * k / run.length; w.e = a + (b - a) * (k + 1) / run.length; }
      });
      if (L) { run[0].s = a; run[0].hs = true; }
      if (R) { run[run.length - 1].e = b; run[run.length - 1].he = true; }
      i = j + 1;
    }
    // Kanten an Pausen: Dort sagt die Lautstärke genauer, wo die Sprache beginnt und endet, als jedes Raster
    const sp = A.env ? SP.iv.clip(SP.wordSpeechOf(A), win.x0 - 0.3, win.x1 + 0.3) : [];
    for (let r = 0; r < sp.length; r++) {
      const [ra, rb] = sp[r], pb = r ? sp[r - 1][1] : -Infinity, na = r + 1 < sp.length ? sp[r + 1][0] : Infinity;
      const first = out.find(w => w.heard && w.e > ra && w.s < rb), last = [...out].reverse().find(w => w.heard && w.s < rb && w.e > ra);
      if (ra - pb >= PAUSE && first && first.s > pb - 0.02 && Math.abs(first.s - ra) <= SNAP && out.every(w => w === first || !(w.e > ra && w.s < first.s))) { first.s = ra; stat.snap++; }
      if (na - rb >= PAUSE && last && last.e < na + 0.02 && Math.abs(last.e - rb) <= SNAP && out.every(w => w === last || !(w.s < rb && w.e > last.e))) { last.e = rb; stat.snap++; }
    }
    stat.words += out.length; stat.heard += out.filter(w => w.heard).length;
    // h: welche Grenzen dieses Worts gehört sind (1 Beginn, 2 Ende, 3 beide). Dort schneidet die Seite genau (SP.cutSlips),
    // sonst an der leisesten Stelle im Umkreis.
    return out.map(w => { const h = (w.hs ? 1 : 0) | (w.he ? 2 : 0); return { s: w.s, e: Math.max(w.e, w.s + 0.02), t: w.t, ...(h ? { h } : {}) }; });
  };

  /* ---------- Ablauf: Fenster für Fenster, derselbe Ton wie bei Whisper ---------- */
  const place = async (A, wins, per, pcm, lang, opt = {}) => {
    const SP = window.SP;
    if (lang !== DE || !pcm || !A || !(await available())) return null;
    const halt = () => { if (opt.signal && opt.signal.aborted) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' }); };
    halt(); opt.before && opt.before();
    const t0 = performance.now(), stat = { windows: wins.length, words: 0, heard: 0, snap: 0, loadMs: 0, ms: 0 };
    G.last = null; G.error = ''; G.diag = [];
    const job = await open(); stat.loadMs = Math.round(performance.now() - t0); stat.heapMB = Math.round((job.info.heap || 0) / 1048576);
    try {
      const out = [], parts = await compose(job, per.flat().flatMap(w => tokensOf(w.t)));
      const toks = t => tokensOf(t).flatMap(x => parts.get(x) || [x]);
      stat.composed = parts.size;
      for (let i = 0; i < wins.length; i++) {
        halt();
        const win = wins[i], W = per[i] || [], grammar = [W.flatMap(w => toks(w.t)).join(' '), '[unk]'];
        if (!W.length || grammar[0] === '') { out.push(W); continue; }
        const mix = new Float32Array(Math.ceil(win.len * SR));
        for (const p of win.parts) { const a = Math.floor(p.a * SR), o = Math.floor(p.off * SR), n = Math.min(Math.floor(p.b * SR) - a, mix.length - o); for (let k = 0; k < n; k++) mix[o + k] = pcm[a + k] * 32768; }
        const V = await hear(job, mix, grammar);
        out.push(placeWindow(SP, A, win, W, V, stat, toks));
        opt.onP && opt.onP((i + 1) / wins.length);
      }
      return out;
    } finally {
      job.close(); stat.ms = Math.round(performance.now() - t0); G.last = stat;
    }
  };

  /* ---------- Eigener Text (eingefügt oder als Textdatei) ---------- */
  // SP.alignTo legt ihn sofort geschätzt auf die Sprache. Danach hört Vosk im Hintergrund nach, mit derselben Zuordnung wie
  // nach dem Mitschreiben. Die Zeiten kommen nur an, wenn bis dahin niemand die Wörter geändert hat; während des Mitschreibens
  // oder eines Exports wartet nichts im Hintergrund (Speicher).
  const busyElsewhere = SP => !!(SP.asr && SP.asr.run) || (SP.locked && SP.locked());
  const refine = async (assetId, opt = {}) => {
    const SP = window.SP, A = SP.A.get(assetId), W0 = (SP.P.words[assetId] || []).slice();
    if (G.refining || !A || !A.audio || !W0.length || (SP.asr && SP.asr.lang) !== 'de' || busyElsewhere(SP)) return false;
    G.refining = true;                                          // sofort, noch vor dem ersten await: nie zwei auf einmal
    const sig = P => JSON.stringify((P.words[assetId] || []).map(w => [w.t, w.s, w.e, !!w.em, !!w.hide])), before = sig(SP.P), pid = SP.P.id;
    const ctl = new AbortController(), watch = setInterval(() => { if (busyElsewhere(SP) || SP.P.id !== pid) ctl.abort(); }, 400);
    try {
      if (!(await available())) return false;
      const ks = SP.P.takes.filter(k => k.asset === assetId), a0 = ks.length ? Math.min(...ks.map(k => k.a0)) : 0, b0 = ks.length ? Math.max(...ks.map(k => k.b0)) : A.dur;
      const wins = SP.asrWindows(A, a0, b0); if (!wins.length) return false;
      const per = wins.map(() => []);                           // jedes Wort in das Fenster, in dem es (geschätzt) liegt
      for (const w of W0) { const m = (w.s + w.e) / 2; let best = 0, d = Infinity; wins.forEach((x, i) => { const g = m < x.x0 ? x.x0 - m : m > x.x1 ? m - x.x1 : 0; if (g < d) { d = g; best = i; } }); per[best].push({ s: w.s, e: w.e, t: w.t }); }
      const pcm = (await SP.resample(A.audio, 16000, true)).getChannelData(0);
      const out = await place(A, wins, per, pcm, DE, { signal: ctl.signal, onP: opt.onP });
      if (!out || ctl.signal.aborted || sig(SP.P) !== before) return false;   // inzwischen geändert: nichts überschreiben
      const words = out.flat();
      for (let i = 1; i < words.length; i++) if (words[i - 1].e > words[i].s) words[i - 1].e = Math.max(words[i - 1].s + 0.04, words[i].s);
      words.forEach((w, i) => { if (W0[i] && W0[i].em) w.em = true; });
      SP.setWords(assetId, words, SP.P.wordSrc[assetId] || 'text');
      return true;
    } catch (e) {
      if (!(e && e.name === 'AbortError')) { G.error = String((e && e.message) || e); console.warn(G.error); }
      return false;
    } finally { clearInterval(watch); G.refining = false; }
  };
  // Aus SP.alignTo: nicht warten, die Seite bleibt bedienbar. Kommt neuer Text, während Vosk noch hört, ist danach er dran.
  let again = null, soon = false;
  const run = assetId => refine(assetId).then(ok => {
    if (ok && window.SP) window.SP.toast('Wortgrenzen nachgehört.');
    if (again) { const a = again; again = null; run(a); }
  });
  const later = assetId => {
    if (G.refining || soon) { again = assetId; return; }
    soon = true; setTimeout(() => { soon = false; run(assetId); }, 50);
  };

  // Selbsttest (Zahnrad → Selbsttest): Modell laden und eine Sekunde hören. Zeigt am Handy, ob Speicher und WebView reichen.
  const check = async () => {
    if (!(await available())) throw new Error('Modell fehlt in dieser Installation');
    if (G.refining) return 'hört gerade eingefügten Text nach';   // kein zweites Modell im Speicher
    if (window.SP.asr && window.SP.asr.run) return 'Mitschreiben läuft gerade';
    const t0 = performance.now(), job = await open();
    try {
      await hear(job, new Float32Array(SR), ['ja', '[unk]']);
      return `Modell geladen und gehört in ${((performance.now() - t0) / 1000).toFixed(1).replace('.', ',')} s, ${Math.round((job.info.heap || 0) / 1048576)} MB`;
    } finally { job.close(); }
  };

  G.place = place; G.available = available; G.tokensOf = tokensOf; G.refine = refine; G.later = later; G.check = check; G.oeffnen = open;
  window.SP_WORTGRENZEN = G;
})();
