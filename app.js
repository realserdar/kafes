{
const $ = s => document.querySelector(s), app = $('#app'), win = $('#win');
const PER = 30, ZOR = ['kolay', 'orta', 'zor'], ZAD = { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' };
const pad2 = x => String(x).padStart(2, '0');
const dkey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const today = () => dkey(new Date());
const toDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const say = (k, o) => new Intl.DateTimeFormat('tr-TR', o).format(toDate(k));
const mmss = s => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`;

/* ---------- kayıt ----------
S: kalıcı ilerleme (yalnızca büyür, bu yüzden iki cihazın kaydı güvenle birleşir)
G: yarım kalan oyunlar (yalnızca bu tarayıcıda) */
let S = { v: 1, lv: {}, days: {}, used: 0 }, G = {}, P = { err: true, clean: true, size: 5, zor: 'orta' };
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const best = (a, b) => (!a ? b : !b ? a : Math.min(a, b));
function merge(o) {
  if (!o || typeof o !== 'object') return;
  for (const [k, r] of Object.entries(o.lv || {})) {
    if (!/^\d+-\d+$/.test(k) || !r) continue;
    const m = S.lv[k] || { s: 0, t: 0 };
    S.lv[k] = { s: Math.max(m.s, Math.min(3, +r.s || 0)), t: best(m.t, +r.t || 0) };
  }
  for (const [k, r] of Object.entries(o.days || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !r) continue;
    const m = day(k);
    m.on = m.on || !!r.on;
    m.p = m.p.map((x, i) => best(x, +(r.p || [])[i] || 0));
    for (const [c, x] of Object.entries(r.c || {})) if (/^[a-z0-9]+$/.test(c)) m.c[c] = Math.max(m.c[c] || 0, +x || 0);
  }
  S.used = Math.max(S.used, +o.used || 0);
}
const day = k => S.days[k] || (S.days[k] = { on: false, p: [0, 0, 0], c: {} });
const peek = k => S.days[k] || { on: false, p: [0, 0, 0], c: {} };
const canon = v => Array.isArray(v) ? '[' + v.map(canon) + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => k + ':' + canon(v[k])) + '}' : String(v);

let ref = null, fresh = false, busy = false, again = false, remote = '';
async function push() {
  if (!ref || !fresh) return;
  if (busy) { again = true; return; }
  if (canon(S) === remote) return;
  busy = true;
  const copy = JSON.parse(JSON.stringify(S));
  try { await ref.set(copy); remote = canon(copy); } catch {}
  busy = false;
  if (again) { again = false; push(); }
}
async function connect() {
  try {
    const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
    const id = db && user && await user.id();
    if (!id) return;
    ref = db.doc(`data/users/${id}/ilerleme`);
    ref.onSnapshot(s => {
      if (s.metadata?.fromCache) return;
      const d = s.exists ? s.data() : null, before = canon(S);
      remote = d ? canon(d) : '';
      merge(d); fresh = true;
      if (canon(S) !== before) { lsSet('kafes-ilerleme', S); purse(); if (!cur) route(); }
      push();
    }, () => {});
  } catch {}
}
const save = () => { lsSet('kafes-ilerleme', S); purse(); push(); };

/* ---------- ilerleme ---------- */
const solved = (w, i) => !!S.lv[`${w}-${i}`]?.s;
const count = w => { let c = 0; for (let i = 1; i <= PER; i++) c += solved(w, i); return c; };
const wOpen = w => w === 1 || count(w - 1) >= 15 || count(w) > 0;
const open = (w, i) => {
  if (!wOpen(w)) return false;
  let miss = 0;
  for (let k = 1; k < i; k++) miss += !solved(w, k);
  return miss < 2 || solved(w, i);
};
function nextLevel() {
  for (let w = 1; w <= 10; w++) if (wOpen(w)) for (let i = 1; i <= PER; i++) if (!solved(w, i) && open(w, i)) return [w, i];
  return [10, PER];
}
const TASKS = [
  ['lv', [3, 4, 5], n => `${n} bölüm bitir`],
  ['nh', [2, 3, 4], n => `${n} bulmacayı ipucu almadan çöz`],
  ['s3', [1, 2, 3], n => `${n} bulmacada üç yıldız al`],
  ['big', [1, 2], n => `5×5 veya daha büyük ${n} bulmaca çöz`],
  ['huc', [60, 80, 100], n => `Çözdüğün bulmacalarda toplam ${n} hücre doldur`],
  ['fr', [1, 2], n => `Serbest oyunda ${n} bulmaca çöz`],
];
const tcache = {};
function tasks(k) {
  if (tcache[k]) return tcache[k];
  const r = Engine.rng(Engine.hash('kafes-gorev-' + k));
  const pick = Engine.shuffle([...TASKS], r).slice(0, 2).map(([id, ns, f]) => { const n = ns[Math.floor(r() * ns.length)]; return { id, n, text: f(n) }; });
  return tcache[k] = [{ id: 'gun', n: 3, text: 'Günün üç bulmacasını da çöz' }, ...pick];
}
const tdone = k => tasks(k).filter(t => (peek(k).c[t.id] || 0) >= t.n).length;
function hints() {
  let h = 5 - S.used + Math.floor(Object.values(S.lv).filter(x => x.s).length / 10);
  for (const k of Object.keys(S.days)) { const d = tdone(k); h += d + (d === 3 ? 2 : 0); }
  for (let w = 1; w <= 10; w++) if (count(w) === PER) h += 3;
  return Math.max(0, h);
}
const purse = () => { $('#purse').textContent = `${hints()} ipucu`; };
function streak() {
  const d = new Date(); let n = 0;
  if (!peek(dkey(d)).on) d.setDate(d.getDate() - 1);
  while (peek(dkey(d)).on) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- bulmacalar ---------- */
const OPS = '+−×÷';
const shape = (n, z) => n === 3 ? { sizes: [.2, .6, .2], singles: 3, ops: OPS }
  : z === 'zor' ? { sizes: [.03, .4, .42, .15], singles: 1, ops: OPS }
  : { sizes: [.07, .53, .4], singles: z === 'kolay' ? 4 : 3, ops: z === 'kolay' && n < 5 ? '+−' : OPS };
const pcache = {};
function generated(name, n, z) {
  return pcache[name] || (pcache[name] = (() => {
    const r = Engine.rng(Engine.hash('kafes-' + name));
    const l = Array.from({ length: 24 }, () => Engine.make(n, shape(n, z), r)).filter(Boolean).sort((a, b) => a.score - b.score);
    return l[Math.floor(l.length * { kolay: .15, orta: .5, zor: .8 }[z])];
  })());
}
const dsize = k => { const d = toDate(k).getDay(); return d === 0 || d === 6 ? [5, 6, 7] : [4, 5, 6]; };
function load(h) {
  let m;
  if (m = /^bolum-(\d+)-(\d+)$/.exec(h)) {
    const w = +m[1], i = +m[2];
    if (w < 1 || w > 10 || i < 1 || i > PER || !open(w, i)) return null;
    return { key: h, kind: 'lv', w, i, p: Engine.unpack(LEVELS[w - 1][i - 1]), bird: BIRDS[w - 1], title: `${BIRDS[w - 1].ad}, bölüm ${i}`, back: '#bolumler' };
  }
  if (m = /^gunluk-(\d{4}-\d\d-\d\d)-([123])$/.exec(h)) {
    const k = m[1], j = m[2] - 1;
    if (dkey(toDate(k)) !== k || k > today()) return null;
    return { key: h, kind: 'gun', date: k, j, p: generated(`gunluk-${k}-${j}`, dsize(k)[j], ZOR[j]), bird: PIGEON, title: `${say(k, { day: 'numeric', month: 'long' })}, ${ZAD[ZOR[j]].toLowerCase()}`, back: '#gunluk' };
  }
  if (m = /^serbest-([3-9])-(kolay|orta|zor)-(\d{1,9})$/.exec(h)) {
    const seed = +m[3];
    return { key: h, kind: 'fr', n: +m[1], z: m[2], p: generated(h, +m[1], m[2]), bird: BIRDS[seed % 10], title: `Serbest, ${ZAD[m[2]].toLowerCase()}`, back: '#serbest' };
  }
  return null;
}
const par = p => p.n * p.n * 4 + p.score * 5;
function tint(p) {
  const id = []; p.cages.forEach((c, k) => c.cells.forEach(i => { id[i] = k; }));
  const col = [];
  p.cages.forEach((c, k) => {
    const used = new Set();
    c.cells.forEach(i => { const x = i % p.n; [i - p.n, i + p.n, x ? i - 1 : -1, x < p.n - 1 ? i + 1 : -1].forEach(j => { if (id[j] != null && id[j] !== k) used.add(col[id[j]]); }); });
    const free = [0, 1, 2, 3, 4, 5].filter(c => !used.has(c));
    col[k] = free[(k * 5 + p.cages.length) % free.length];
  });
  return { id, col };
}
function cells(p, tag, body) {
  const { id, col } = tint(p), n = p.n;
  return Array.from({ length: n * n }, (_, i) => {
    const x = i % n, y = (i / n) | 0, c = p.cages[id[i]];
    const cls = ['cell', x === n - 1 ? 'xr' : id[i + 1] !== id[i] ? 'r' : '', y === n - 1 ? 'xd' : id[i + n] !== id[i] ? 'd' : ''].join(' ');
    return `<${tag} class="${cls}" style="background:var(--c${col[id[i]]})" ${tag === 'button' ? `data-i="${i}" tabindex="-1"` : ''}>${body(i, c.cells[0] === i ? label(c) : '')}</${tag}>`;
  }).join('');
}
const label = c => c.op === '=' ? `${c.t}` : `${c.t}${c.op}`;
const mini = p => `<div class="mini" style="--n:${p.n}" aria-hidden="true">${cells(p, 'span', () => '')}</div>`;
const STAR = '<path d="M12 1.800l3.100 6.700 7.300.9-5.400 5 1.400 7.200L12 18l-6.400 3.600L7 14.400l-5.400-5 7.300-.9Z"/>';
const stars = s => `<span class="st" role="img" aria-label="${s} yıldız">${[1, 2, 3].map(k => `<svg class="${k <= s ? 'on' : 'no'}" viewBox="0 0 24 24">${STAR}</svg>`).join('')}</span>`;

/* ---------- ekranlar ---------- */
let world = 0, dsel = '', msel = '', dseen = '';
function home() {
  const [w, i] = nextLevel(), q = BIRDS[w - 1], started = G[`bolum-${w}-${i}`], all = Object.values(S.lv).filter(x => x.s).length;
  world = world || w;
  const td = tdone(today());
  app.innerHTML = `<section class="in hero"><div class="txt"><h1>${q.ad}, bölüm ${i}</h1>
    <p>Kafesleri doğru doldur, kuşu serbest bırak. On kuş, 300 bölüm: 3×3 ile başlar, 9×9 ile biter.</p>
    <div class="row"><a class="btn" href="#bolum-${w}-${i}">${started ? 'Devam et' : all ? 'Oyna' : 'Başla'}</a><a class="btn alt" href="#gunluk">Günün görevleri ${td}/3</a></div></div>
    ${cageSvg(q, count(w) === PER)}</section>
  <section class="band"><div class="in"><div class="worlds" role="group" aria-label="Dünyalar">${BIRDS.map((b, k) => `<button data-w="${k + 1}" aria-pressed="${world === k + 1}" class="${wOpen(k + 1) ? '' : 'shut'}">${badge(b, count(k + 1) === PER)}${b.ad}<small>${count(k + 1)}/${PER}</small></button>`).join('')}</div>
    <div id="lvs"></div></div></section>`;
  levels();
  const row = $('.worlds'), on = row.querySelector('[aria-pressed=true]');
  row.scrollLeft = on.offsetLeft - row.offsetLeft - row.clientWidth / 2 + 52;
  row.onclick = e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    world = +b.dataset.w;
    row.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    levels();
  };
}
function levels() {
  const w = world, ns = LEVELS[w - 1].map(s => Math.sqrt(s.split(' ')[1].length)), a = Math.min(...ns), b = Math.max(...ns), ok = wOpen(w), nx = nextLevel();
  $('#lvs').innerHTML = `<div class="whead"><h2>${BIRDS[w - 1].ad}</h2><p>${a === b ? `${a}×${a}` : `${a}×${a} ve ${b}×${b}`} tahtalar${ok ? '' : `. Açmak için ${BIRDS[w - 2].ad} dünyasında ${15 - count(w - 1)} bölüm daha bitir.`}</p></div>
  <div class="lvs">${ns.map((_, k) => {
    const i = k + 1, r = S.lv[`${w}-${i}`];
    return open(w, i) ? `<a class="lv ${nx[0] === w && nx[1] === i ? 'now' : ''}" href="#bolum-${w}-${i}" aria-label="Bölüm ${i}, ${r ? r.s + ' yıldız' : 'çözülmedi'}">${i}${stars(r ? r.s : 0)}</a>`
      : `<span class="lv off" aria-label="Bölüm ${i}, kilitli">${i}<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 10V7a6 6 0 0 1 12 0v3h1v11H5V10Zm3 0h6V7a3 3 0 0 0-6 0Z"/></svg></span>`;
  }).join('')}</div>`;
}
function daily() {
  const t = today();
  if (dseen !== t) { dseen = dsel = t; msel = t.slice(0, 7); }
  const k = dsel, d = peek(k), st = streak(), now = peek(t);
  const [y, m] = msel.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, len = new Date(y, m, 0).getDate();
  app.innerHTML = `<section class="in hero"><div class="txt"><h1>${say(k, { day: 'numeric', month: 'long', weekday: 'long' })}</h1>
    <p>${k === t ? 'Posta güvercini her gece yarısı üç yeni bulmaca ve üç görev getirir. Hafta sonu tahtalar büyür.' : 'Geçmiş bir günün bulmacaları. Çözebilirsin ama seriyi yalnızca o gün çözülenler uzatır.'}</p>
    <div class="row"><strong class="num" style="font-size:24px"> Seri: ${st} gün</strong>${k === t ? '' : '<button class="btn alt" id="now">Bugüne dön</button>'}</div></div>
    <svg viewBox="0 0 400 300" aria-hidden="true"><path d="M30 300C10 170 90 30 220 30S400 160 380 300Z" fill="var(--sky)"/><g fill="#fff"><path d="M40 232q6-34 42-26q18-30 48-6q34-4 32 32Z"/><path d="M270 96q4-22 28-18q14-20 34-2q22-2 20 20Z" opacity=".8"/></g><path d="M80 262H350" stroke="#9b5a2c" stroke-width="14" stroke-linecap="round"/><path d="M84 267H346" stroke="#6f3b19" stroke-width="4"/><g transform="translate(98 34) scale(2.150)">${birdParts(PIGEON)}</g></svg></section>
  <section class="in" style="padding-bottom:36px"><div class="cards">${[0, 1, 2].map(j => {
    const z = ZOR[j], q = load(`gunluk-${k}-${j + 1}`);
    return `<a class="card" href="#${q.key}">${mini(q.p)}<b>${ZAD[z]}</b><span>${q.p.n}×${q.p.n}</span><span><strong>${d.p[j] ? `Çözüldü, ${mmss(d.p[j])}` : G[q.key] ? 'Devam et' : 'Oyna'}</strong></span></a>`;
  }).join('')}</div></section>
  <section class="band"><div class="in two"><div><h2>Bugünün görevleri</h2><ul class="mis">${tasks(t).map(x => { const c = Math.min(x.n, now.c[x.id] || 0); return `<li><div><span>${x.text}</span><span>${c}/${x.n}</span></div><div class="bar" aria-hidden="true"><i style="width:${c / x.n * 100}%"></i></div></li>`; }).join('')}</ul>
    <p style="margin-top:18px">Her görev 1 ipucu kazandırır. Üçünü de bitirince 2 ipucu daha gelir.</p></div>
    <div><div class="calh"><button data-m="-1" aria-label="Önceki ay">‹</button><h2>${say(msel + '-15', { month: 'long', year: 'numeric' })}</h2><button data-m="1" aria-label="Sonraki ay" ${msel >= t.slice(0, 7) ? 'disabled style="opacity:.3"' : ''}>›</button></div>
    <div class="cal">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map(x => `<span>${x}</span>`).join('')}${'<i></i>'.repeat(lead)}${Array.from({ length: len }, (_, q) => {
      const key = `${msel}-${pad2(q + 1)}`, c = peek(key).p.filter(Boolean).length;
      return `<button data-d="${key}" class="${c === 3 ? 'f' : c ? 'p' : ''}" aria-pressed="${key === k}" aria-label="${say(key, { day: 'numeric', month: 'long' })}, ${c}/3 çözüldü" ${key > t ? 'disabled' : ''}>${q + 1}</button>`;
    }).join('')}</div></div></div></section>`;
  app.querySelector('.band').onclick = e => {
    const a = e.target.closest('[data-d]'), b = e.target.closest('[data-m]');
    if (a) { dsel = a.dataset.d; daily(); scrollTo(0, 0); }
    if (b) { msel = dkey(new Date(y, m - 1 + +b.dataset.m, 15, 12)).slice(0, 7); daily(); app.querySelector(`[data-m="${b.dataset.m}"]`).focus(); }
  };
  const nb = $('#now'); if (nb) nb.onclick = () => { dseen = ''; daily(); };
}
function free() {
  const go = Object.keys(G).filter(k => k.startsWith('serbest-')).map(load).filter(Boolean);
  app.innerHTML = `<section class="in hero"><div class="txt"><h1>Serbest oyun</h1><p>Boyutu ve zorluğu seç. Bulmacalar bitmez, her seferinde yenisi hazırlanır.</p>
    <fieldset><legend>Boyut</legend><div class="seg" id="fs">${[3, 4, 5, 6, 7, 8, 9].map(n => `<button data-v="${n}" aria-pressed="${P.size === n}">${n}×${n}</button>`).join('')}</div></fieldset>
    <fieldset><legend>Zorluk</legend><div class="seg" id="fz">${ZOR.map(z => `<button data-v="${z}" aria-pressed="${P.zor === z}">${ZAD[z]}</button>`).join('')}</div></fieldset>
    <button class="btn" id="fgo">Yeni bulmaca</button></div>${cageSvg(BIRDS[P.size === 9 ? 9 : P.size - 1], true)}</section>
    ${go.length ? `<section class="band"><div class="in"><h2 style="margin-bottom:14px">Yarım kalanlar</h2><div class="cards">${go.map(q => `<a class="card" href="#${q.key}">${mini(q.p)}<b>${ZAD[q.z]}</b><span>${q.p.n}×${q.p.n}</span><strong>${mmss(G[q.key].t)}</strong></a>`).join('')}</div></div></section>` : ''}`;
  const pick = (id, key, f) => { $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; P[key] = f(b.dataset.v); lsSet('kafes-ayar', P); free(); $(`${id} [aria-pressed=true]`).focus(); }; };
  pick('#fs', 'size', Number); pick('#fz', 'zor', String);
  $('#fgo').onclick = () => fresher(P.size, P.zor);
}
const fresher = (n, z) => { location.hash = `serbest-${n}-${z}-${Math.floor(Math.random() * 1e9)}`; };
function rules() {
  const p = Engine.unpack('0 aabcbbcdd 123312231 3+6+6×2−'), ok = p.cages.every(c => Engine.holds(c.op, c.t, c.cells.map(i => p.sol[i])));
  app.innerHTML = `<section class="in"><h1 style="margin-top:20px">Nasıl oynanır</h1><div class="rules"><div class="board" id="ex" style="--b:min(100%,300px);--u:min(28vw,96px);--n:3;border-radius:18px">${cells(p, 'span', (i, t) => `<span class="t">${t}</span><span class="v">${ok ? p.sol[i] : ''}</span>`)}</div>
  <div><ol><li>Her satırda ve her sütunda 1’den tahtanın boyutuna kadar her sayı bir kez bulunur.</li><li>Kalın çizgili her kafesin köşesinde bir hedef ve bir işlem yazar. Kafesteki sayılar o işlemle hedefi vermelidir. Örnekte <b>3+</b> kafesi 1 ve 2 ile doluyor.</li><li>Çıkarma ve bölmede sıra önemli değildir: <b>2−</b> kafesine 3, 1 ya da 1, 3 yazabilirsin.</li><li>Yanında işlem olmayan sayı hazır verilmiştir, aynen yaz.</li><li>Bir sayı aynı kafeste tekrar edebilir; yeter ki aynı satırda ya da sütunda olmasın.</li></ol>
  <h3>Yıldızlar</h3><p>Çözmek bir yıldız, ipucusuz çözmek bir yıldız, hedef süreyi geçmemek bir yıldız. Tüm bulmacaların tek çözümü vardır ve tahmin yapmadan çözülür.</p>
  <h3>İpucu kazanmak</h3><p>5 ipucuyla başlarsın. Günlük görevler, her 10 bölüm ve serbest bıraktığın her kuş yenisini getirir.</p>
  <h3>Klavye</h3><p>Ok tuşları gezinir, sayılar yazar, Sil temizler, N not kipini açar, H ipucu verir, Ctrl+Z geri alır, Ctrl+Y yineler.</p>
  <h3>Ayarlar</h3><label class="sw"><input type="checkbox" id="serr" ${P.err ? 'checked' : ''}>Kural ihlallerini kırmızı göster</label><label class="sw"><input type="checkbox" id="scl" ${P.clean ? 'checked' : ''}>Sayı yazınca satır ve sütundaki notları temizle</label></div></div></section>`;
  $('#serr').onchange = e => { P.err = e.target.checked; lsSet('kafes-ayar', P); };
  $('#scl').onchange = e => { P.clean = e.target.checked; lsSet('kafes-ayar', P); };
}

/* ---------- oyun ---------- */
let cur = null, tick = 0;
const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
function play(q) {
  const n = q.p.n, N = n * n, s = G[q.key], good = s && s.g?.length === N && s.k?.length === N;
  cur = { ...q, n, g: good ? [...s.g] : Array(N).fill(0), k: good ? [...s.k] : Array(N).fill(0), t: good ? +s.t || 0 : 0, h: good ? +s.h || 0 : 0, sel: 0, note: false, un: [], re: [], hint: -1, map: tint(q.p).id, over: false };
  app.innerHTML = `<section class="in play ${n > 6 ? 'big' : ''}" id="play"><div class="ph"><a class="back" href="${q.back}" aria-label="Geri dön">${I('M15 5l-7 7 7 7')}</a><div style="flex:1"><h1>${q.title}</h1><p>${n}×${n}, hedef süre ${mmss(par(q.p))}</p></div><span id="clock" role="timer">${mmss(cur.t)}</span></div>
  <div class="house">${domeSvg(q.bird)}<div class="board" id="board" role="group" aria-label="Bulmaca tahtası" style="--n:${n}">${cells(q.p, 'button', (i, t) => `<span class="t ${t.length > 4 ? 'long' : ''}">${t}</span><span class="v"></span><span class="k"></span>`)}</div></div>
  <div class="side"><p class="say" id="say" aria-live="polite"></p><div class="pad" style="--pc:${n > 6 ? 5 : n};--pd:${n === 4 ? 2 : 3}">${Array.from({ length: n }, (_, v) => `<button data-v="${v + 1}">${v + 1}</button>`).join('')}</div>
  <div class="tools"><button data-a="undo">${I('M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3')}Geri al</button><button data-a="redo">${I('M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3')}Yinele</button><button data-a="note" aria-pressed="false">${I('M4 20l1-5L16 4l4 4L9 19ZM13 7l4 4')}Not</button><button data-a="del">${I('M9 6h11v12H9l-6-6ZM12 10l4 4M16 10l-4 4')}Sil</button>
  <button data-a="hint">${I('M9 18h6M10 21h4M8.500 15C6 13 5 11 5 9a7 7 0 0 1 14 0c0 2-1 4-3.500 6Z')}İpucu</button><button data-a="fill">${I('M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z')}Notları doldur</button><button data-a="wipe">${I('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13')}Baştan</button><button data-a="new">${I('M5 12h14M13 6l6 6-6 6')}${q.kind === 'fr' ? 'Yeni' : 'Çık'}</button></div></div></section>`;
  $('#board').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { cur.sel = +b.dataset.i; draw(); } };
  $('.pad').onclick = e => { const b = e.target.closest('[data-v]'); if (b) put(+b.dataset.v); };
  $('.tools').onclick = e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); };
  if (!good && q.key === 'bolum-1-1' && !S.lv['1-1']) tell('Bir hücre seç, sonra sayıya dokun. Her satır ve sütunda 1, 2, 3 birer kez olmalı.');
  else tell('');
  draw();
  clearInterval(tick);
  tick = setInterval(() => {
    if (!cur || cur.over || document.hidden) return;
    cur.t++; $('#clock').textContent = mmss(cur.t);
    if (cur.t % 5 === 0) keep();
  }, 1000);
}
const tell = t => { $('#say').textContent = t; };
function keep() {
  if (!cur || cur.over) return;
  if (cur.g.some(Boolean) || cur.k.some(Boolean) || cur.h) G[cur.key] = { g: cur.g, k: cur.k, t: cur.t, h: cur.h }; else delete G[cur.key];
  lsSet('kafes-oyun', G);
}
function clash() {
  const { n, g, p } = cur, bad = new Set(), cage = new Set();
  for (let i = 0; i < n * n; i++) if (g[i]) for (let j = i + 1; j < n * n; j++) if (g[j] === g[i] && (i % n === j % n || ((i / n) | 0) === ((j / n) | 0))) { bad.add(i); bad.add(j); }
  p.cages.forEach((c, k) => { const v = c.cells.map(i => g[i]); if (v.every(Boolean) && !Engine.holds(c.op, c.t, v)) cage.add(k); });
  return { bad, cage };
}
function draw() {
  const { n, g, k, sel, map, p, hint } = cur, { bad, cage } = clash(), sx = sel % n, sy = (sel / n) | 0;
  document.querySelectorAll('#board .cell').forEach((b, i) => {
    const x = i % n, y = (i / n) | 0, c = p.cages[map[i]], C = b.classList;
    b.children[1].textContent = g[i] || '';
    b.children[2].textContent = g[i] ? '' : Array.from({ length: n }, (_, v) => k[i] >> v & 1 ? v + 1 : '').join('');
    C.toggle('sel', i === sel); C.toggle('peer', i !== sel && (x === sx || y === sy)); C.toggle('hint', i === hint);
    C.toggle('same', !!g[i] && g[i] === g[sel] && i !== sel); C.toggle('bad', P.err && bad.has(i));
    b.children[0].classList.toggle('bad', P.err && cage.has(map[i]));
    b.tabIndex = i === sel ? 0 : -1;
    b.setAttribute('aria-label', `Satır ${y + 1}, sütun ${x + 1}, kafes ${label(c)}, ${g[i] || 'boş'}`);
  });
  document.querySelectorAll('.pad button').forEach((b, v) => b.classList.toggle('full', g.filter(x => x === v + 1).length >= n));
  $('#play').classList.toggle('noting', cur.note);
  $('[data-a=note]').setAttribute('aria-pressed', cur.note);
  $('[data-a=undo]').disabled = !cur.un.length; $('[data-a=redo]').disabled = !cur.re.length;
}
const snap = () => ({ g: [...cur.g], k: [...cur.k] });
function change(f) {
  if (cur.over) return;
  const old = snap(); f();
  if (old.g.join() === cur.g.join() && old.k.join() === cur.k.join()) return;
  cur.un.push(old); if (cur.un.length > 400) cur.un.shift();
  cur.re = []; cur.hint = -1; tell(''); draw(); keep(); check();
}
function put(v) {
  const i = cur.sel, n = cur.n, b = 1 << (v - 1);
  if (cur.note) { if (cur.g[i]) return tell('Not yazmak için önce hücreyi sil.'); return change(() => { cur.k[i] ^= b; }); }
  change(() => {
    if (cur.g[i] === v) { cur.g[i] = 0; return; }
    cur.g[i] = v; cur.k[i] = 0;
    if (P.clean) for (let j = 0; j < n; j++) { cur.k[((i / n) | 0) * n + j] &= ~b; cur.k[j * n + i % n] &= ~b; }
  });
}
function step(from, to) {
  if (cur.over || !cur[from].length) return;
  cur[to].push(snap()); Object.assign(cur, cur[from].pop()); cur.hint = -1; tell(''); draw(); keep(); check();
}
function act(a) {
  if (a === 'undo') step('un', 're');
  if (a === 'redo') step('re', 'un');
  if (a === 'note') { cur.note = !cur.note; draw(); }
  if (a === 'del') change(() => { cur.g[cur.sel] = 0; cur.k[cur.sel] = 0; });
  if (a === 'wipe') { change(() => { cur.g.fill(0); cur.k.fill(0); }); if (cur.un.length) tell('Tahta temizlendi. Geri al ile dönebilirsin.'); }
  if (a === 'fill') change(() => {
    const { n, g } = cur;
    for (let i = 0; i < n * n; i++) if (!g[i]) {
      let m = (1 << n) - 1;
      for (let j = 0; j < n; j++) for (const v of [g[((i / n) | 0) * n + j], g[j * n + i % n]]) if (v) m &= ~(1 << (v - 1));
      cur.k[i] = m;
    }
  });
  if (a === 'new') { keep(); if (cur.kind === 'fr') fresher(cur.n, cur.z); else location.hash = cur.back; }
  if (a === 'hint') hint();
}
const WHY = {
  cell: () => 'Satırı, sütunu ve kafesi birlikte düşününce buraya tek sayı kalıyor',
  row: w => `${w.k + 1}. satırda bu sayının gidebileceği tek yer burası`,
  col: w => `${w.k + 1}. sütunda bu sayının gidebileceği tek yer burası`,
  cage: w => { const c = cur.p.cages[w.k]; return c.op === '=' ? 'Tek hücrelik kafesin sayısı hazır verilmiş' : `${label(c)} kafesinin geriye kalan olasılıklarında bu hücre hep aynı`; },
  lock: w => `${label(cur.p.cages[w.k])} kafesi aynı çizgide diğer adayları kullanıyor, buraya tek sayı kalıyor`,
  set: w => `Aynı ${w.line === 'row' ? 'satırdaki' : 'sütundaki'} birkaç hücre kendi sayılarını paylaşıyor, buraya tek sayı kalıyor`,
};
function hint() {
  if (cur.over) return;
  if (cur.hint >= 0) return tell(cur.hintText);
  if (!hints()) return tell('İpucun kalmadı. Günlük görevlerden yeni ipucu kazanabilirsin.');
  const { g, p } = cur, wrong = g.findIndex((v, i) => v && v !== p.sol[i]);
  let i, text, v = 0;
  if (wrong >= 0) { i = wrong; text = `Buradaki ${g[i]} çözüme uymuyor. Silip yeniden dene.`; }
  else {
    const s = Engine.solve(p, g, true).steps[0]; if (!s) return;
    i = s.cell; v = s.val; text = `${WHY[s.why.t](s.why)}: ${v}.`;
  }
  cur.h++; S.used++; cur.sel = cur.hint = i; cur.hintText = text;
  tell(text + ' ');
  if (v) { const b = document.createElement('button'); b.textContent = 'Yaz'; b.onclick = () => { cur.sel = i; cur.note = false; if (cur.g[i] !== v) put(v); $('#board').children[i].focus(); }; $('#say').append(b); }
  draw(); save(); keep();
}
function check() {
  if (!cur.g.every(Boolean)) return;
  const { bad, cage } = clash();
  if (bad.size || cage.size) return tell(P.err ? 'Tahta doldu ama kırmızı yerler kurala uymuyor.' : 'Tahta doldu ama bir yer kurala uymuyor.');
  cur.over = true; clearInterval(tick);
  const c = cur, t = Math.max(1, c.t), fast = t <= par(c.p), s = 1 + !c.h + fast, now = today(), before = tasks(now).map(x => (peek(now).c[x.id] || 0) >= x.n), d = day(now);
  const add = (k, x = 1) => { d.c[k] = (d.c[k] || 0) + x; };
  const wasFree = c.kind === 'lv' && count(c.w) === PER;
  let rec = false;
  if (c.kind === 'lv') {
    const k = `${c.w}-${c.i}`, o = S.lv[k]; rec = !!o && t < o.t;
    S.lv[k] = { s: Math.max(o?.s || 0, s), t: best(o?.t, t) }; add('lv');
  }
  if (c.kind === 'gun') {
    const e = day(c.date), first = !e.p[c.j]; rec = !first && t < e.p[c.j];
    e.p[c.j] = best(e.p[c.j], t);
    if (c.date === now) { e.on = true; if (first) add('gun'); }
  }
  if (c.kind === 'fr') add('fr');
  if (!c.h) add('nh'); if (s === 3) add('s3'); if (c.n >= 5) add('big'); add('huc', c.n * c.n);
  delete G[c.key]; lsSet('kafes-oyun', G); save();
  const news = tasks(now).filter((x, i) => !before[i] && d.c[x.id] >= x.n).map(x => `Görev tamam: ${x.text}`);
  if (news.length && tdone(now) === 3) news.push('Üç görev de bitti, 2 ipucu daha kazandın');
  const freed = c.kind === 'lv' && !wasFree && count(c.w) === PER;
  if (freed) news.push('Bütün bölümler bitti, 3 ipucu kazandın');
  let next = '';
  if (c.kind === 'lv') { let [w, i] = c.i < PER ? [c.w, c.i + 1] : [c.w + 1, 1]; if (w > 10 || !open(w, i)) [w, i] = nextLevel(); if (w !== c.w || i !== c.i) next = `<a class="btn" href="#bolum-${w}-${i}">Sonraki bölüm</a>`; world = w; }
  if (c.kind === 'gun') { const j = [0, 1, 2].find(j => !peek(c.date).p[j]); if (j != null) next = `<a class="btn" href="#gunluk-${c.date}-${j + 1}">Sıradaki: ${ZAD[ZOR[j]].toLowerCase()}</a>`; }
  if (c.kind === 'fr') next = '<button class="btn" id="wn">Yeni bulmaca</button>';
  win.innerHTML = `<div class="pic">${birdSvg(c.bird, 'fly')}</div><h2 id="wt">${freed ? `${c.bird.ad} özgür!` : 'Çözdün!'}</h2>${stars(s)}<p>Süren ${mmss(t)}${rec ? ', yeni rekor' : ''}. ${s === 3 ? 'Üç yıldızın üçü de senin.' : [c.h && `${c.h} ipucu aldın`, !fast && `hedef süre ${mmss(par(c.p))} idi`].filter(Boolean).join(', ').replace(/^./, x => x.toLocaleUpperCase('tr')) + '.'}</p>
  ${news.length ? `<ul>${news.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<div class="row">${next}<a class="btn alt" href="${c.back}">${c.kind === 'lv' ? 'Bölümler' : 'Geri dön'}</a></div>`;
  const wn = $('#wn'); if (wn) wn.onclick = () => fresher(c.n, c.z);
  setTimeout(() => { if (cur !== c) return; win.showModal ? win.showModal() : win.setAttribute('open', ''); }, 350);
}
win.addEventListener('close', () => { if (cur?.over && location.hash.slice(1) === cur.key) location.hash = cur.back; });
addEventListener('keydown', e => {
  if (!cur || cur.over || win.open || e.altKey) return;
  const K = e.key.toLowerCase(), n = cur.n;
  if (e.ctrlKey || e.metaKey) {
    if (K === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); }
    if (K === 'y') { e.preventDefault(); act('redo'); }
    return;
  }
  const mv = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[K];
  if (mv) {
    e.preventDefault();
    cur.sel = ((((cur.sel / n) | 0) + mv[1] + n) % n) * n + (cur.sel % n + mv[0] + n) % n;
    draw(); $('#board').children[cur.sel].focus({ preventScroll: true });
  } else if (/^[1-9]$/.test(K) && +K <= n) put(+K);
  else if (K === 'backspace' || K === 'delete' || K === '0') { e.preventDefault(); act('del'); }
  else if (K === 'n') act('note');
  else if (K === 'h') act('hint');
});

/* ---------- yönlendirme ---------- */
function route() {
  keep(); clearInterval(tick); cur = null;
  if (win.open || win.hasAttribute('open')) win.close ? win.close() : win.removeAttribute('open');
  const h = location.hash.slice(1), q = load(h), v = q ? '' : h === 'gunluk' ? h : h === 'serbest' ? h : h === 'nasil' ? h : 'bolumler';
  document.querySelectorAll('nav a').forEach(a => { const on = a.hash === '#' + v || (q && a.hash === q.back); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  document.body.classList.toggle('playing', !!q);
  q ? play(q) : ({ gunluk: daily, serbest: free, nasil: rules }[v] || home)();
  purse(); scrollTo(0, 0);
}
// iPhone'da iki parmakla ve çift dokunuşla yakınlaşmayı kapat
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
addEventListener('hashchange', route);
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); else if (!cur) route(); });
const start = d => {
  merge(lsGet('kafes-ilerleme')); merge(d?.S);
  G = lsGet('kafes-oyun') || d?.G || {}; Object.assign(P, d?.P, lsGet('kafes-ayar'));
  route(); connect();
};
window.claude?.hot?.snapshot?.(() => { keep(); return { S, G, P }; });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
