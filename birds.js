// Kuş ve kafes çizimleri. Her dünya bir kuş; hepsi aynı gövdeden, farklı parçalarla çizilir.
const BIRDS = [
  { ad: 'Serçe', b: '#a8693f', l: '#f3dfc2', w: '#74442a', k: '#3d2a22', cap: '#74442a' },
  { ad: 'Saka', b: '#cf9355', l: '#fff4e2', w: '#2b2130', k: '#f3c9a5', face: '#d92f1a', bar: '#ffd02e' },
  { ad: 'Kanarya', b: '#ffd93b', l: '#fff0a0', w: '#f0a818', k: '#e8702a' },
  { ad: 'İspinoz', b: '#d8705c', l: '#f2b3a0', w: '#5b4a60', k: '#5a6f8c', cap: '#6f8fb0', bar: '#fff' },
  { ad: 'Muhabbet kuşu', b: '#3fa7e0', l: '#9adcf7', w: '#1c5f94', k: '#f0a818', face: '#ffe45c', hook: 1, bar: '#ffe45c' },
  { ad: 'Papağan', b: '#e0382a', l: '#ff7a5c', w: '#2457b8', k: '#2b2130', face: '#fff4e2', hook: 1, bar: '#ffd02e', long: 1 },
  { ad: 'Karga', b: '#352c42', l: '#4c4160', w: '#1d1626', k: '#8b8398' },
  { ad: 'Baykuş', b: '#9a6b45', l: '#ecd3ab', w: '#6d4629', k: '#f0a818', owl: 1 },
  { ad: 'Şahin', b: '#6b4a3a', l: '#f1e2cb', w: '#432b22', k: '#f0a818', hook: 1, cap: '#432b22', spots: 1 },
  { ad: 'Anka', b: '#ff6a1f', l: '#ffc53d', w: '#c71f3a', k: '#ffd02e', plume: 1, long: 1, bar: '#ffd02e' },
];
const PIGEON = { ad: 'Posta güvercini', b: '#9fa9bd', l: '#dfe5ee', w: '#6d7891', k: '#e8702a', cap: '#6d7891', bar: '#fff', mail: 1 };
let uid = 0;
// 120x110 kutuda, sağa bakan kuş
function birdParts(q) {
  const id = 'bd' + uid++;
  const body = 'M28 66C28 44 44 38 56 30C60 14 92 10 95 34C97 44 94 50 93 60C91 84 74 94 56 92C40 90 28 82 28 66Z';
  const tail = q.long ? 'M40 66L-6 98Q2 104 12 102L22 108L54 86Z' : 'M38 62L4 78Q6 88 16 88L50 84Z';
  const eye = q.owl
    ? `<g><circle cx="66" cy="36" r="11" fill="#fff4e2"/><circle cx="86" cy="36" r="10" fill="#fff4e2"/><circle cx="68" cy="37" r="5.5" fill="#1d1626"/><circle cx="85" cy="37" r="5.5" fill="#1d1626"/><circle cx="70" cy="35" r="1.8" fill="#fff"/><circle cx="87" cy="35" r="1.8" fill="#fff"/></g>`
    : `<circle cx="80" cy="33" r="6" fill="#fff"/><circle cx="82" cy="33" r="3.8" fill="#1d1626"/><circle cx="83.4" cy="31.6" r="1.3" fill="#fff"/>`;
  const beak = q.owl ? `<path d="M72 41L82 41L77 52Z" fill="${q.k}"/>`
    : q.hook ? `<path d="M92 28Q108 28 105 48Q100 42 92 43Z" fill="${q.k}"/>`
    : `<path d="M92 30L112 38L93 44Z" fill="${q.k}"/><path d="M93 37.5L112 38L93 44Z" fill="#0003"/>`;
  const top = q.owl ? `<path d="M57 32L52 10L70 21ZM81 19L96 10L95 32Z" fill="${q.w}"/>`
    : q.plume ? `<path d="M72 20Q56 4 60 -6Q72 0 76 16ZM78 18Q74 0 82 -10Q90 2 84 18ZM84 20Q92 4 102 2Q100 14 90 24Z" fill="${q.l}"/>` : '';
  return `<clipPath id="${id}"><path d="${body}"/></clipPath>
  <path d="M56 88V102M68 88V102M50 103H60M62 103H74" stroke="#5a3a1c" stroke-width="3.5" stroke-linecap="round"/>
  <path d="${tail}" fill="${q.w}"/>${top}<path d="${body}" fill="${q.b}"/>
  <g clip-path="url(#${id})"><path d="M96 48C92 58 78 58 66 78C60 90 70 100 90 94Z" fill="${q.l}"/>
  ${q.cap ? `<path d="M50 34Q60 6 98 22Q82 24 70 40Q60 48 50 34Z" fill="${q.cap}"/>` : ''}${q.face ? `<ellipse cx="88" cy="35" rx="15" ry="13" fill="${q.face}"/>` : ''}
  ${q.spots ? `<path d="M78 62l5 3M72 72l6 3M84 72l5 3M70 84l6 2M82 82l5 2" stroke="${q.w}" stroke-width="3" stroke-linecap="round"/>` : ''}
  <path d="M28 70Q44 96 84 88L70 104L26 98Z" fill="#0002"/></g>
  <path d="M34 56C46 48 66 52 68 66C64 80 40 82 18 80C28 74 28 62 34 56Z" fill="${q.w}"/>
  ${q.bar ? `<path d="M34 71Q52 74 65 66" fill="none" stroke="${q.bar}" stroke-width="5" stroke-linecap="round"/>` : ''}
  ${beak}${eye}${q.mail ? `<g transform="rotate(8 108 52)"><rect x="92" y="42" width="34" height="23" rx="2" fill="#fff"/><path d="M92 43L109 56L126 43" fill="none" stroke="#d92f1a" stroke-width="2.5"/></g>` : ''}`;
}
const birdSvg = (q, cls = '') => `<svg class="${cls}" viewBox="-14 -14 144 124" aria-hidden="true">${birdParts(q)}</svg>`;
// Dünya rozeti: serbest kalan kuşun önünde tel yoktur.
const badge = (q, free) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#8ed6f2"/><path d="M8 72H92A48 48 0 0 1 8 72Z" fill="#5fb3d6"/><g transform="translate(9 11) scale(.68)">${birdParts(q)}</g>${free ? '' : '<g fill="none" stroke="#2a1238" stroke-width="3"><path d="M20 13V87M35 4V96M50 2V98M65 4V96M80 13V87"/><circle cx="50" cy="50" r="48"/></g>'}</svg>`;
// Büyük kafes (açılış resmi)
function cageSvg(q, free) {
  const bars = [-120, -80, -40, 0, 40, 80, 120].map(x => `<path d="M200 62C${200 + x} 80 ${200 + x * 1.08} 130 ${200 + x * 1.08} 200V372"/>`).join('');
  return `<svg viewBox="0 0 400 430" role="img" aria-label="${free ? 'Kapısı açık' : 'Kapalı'} kafeste ${q.ad}">
  <circle cx="200" cy="215" r="196" fill="var(--sky)"/><path d="M20 292A196 196 0 0 0 380 292Q300 262 200 290T20 292Z" fill="#fff" opacity=".35"/>
  <ellipse cx="215" cy="414" rx="170" ry="13" fill="#2a1238" opacity=".25"/>
  <path d="M200 62C90 80 66 130 66 200V372H334V200C334 130 310 80 200 62Z" fill="#fff" opacity=".28"/>
  <path d="M200 62V150M148 120V292M252 120V292" stroke="#2a1238" stroke-width="3" opacity=".6"/>
  <rect x="104" y="288" width="192" height="13" rx="6" fill="#9b5a2c"/><rect x="104" y="296" width="192" height="5" rx="2" fill="#6f3b19"/>
  <g transform="translate(94 88) scale(1.95)">${birdParts(q)}</g>
  <g fill="none" stroke="#2a1238" stroke-width="7" stroke-linecap="round">${free ? '<path d="M200 62C90 80 66 130 66 200V372M200 62C310 80 334 130 334 200V372M200 62C140 80 114 130 114 200V372"/>' : bars}<path d="M71 200H329" stroke-width="8"/></g>
  <circle cx="200" cy="38" r="19" fill="none" stroke="#2a1238" stroke-width="8"/><path d="M172 66Q200 44 228 66Z" fill="#d92f1a"/>
  <path d="M48 366H352L338 408Q336 414 328 414H72Q64 414 62 408Z" fill="#d92f1a"/><path d="M48 366H352L347 381H53Z" fill="#ff6a52"/><path d="M200 381H347L338 408Q336 414 328 414H230Z" fill="#8d1808" opacity=".35"/></svg>`;
}
// Tahtanın üstündeki kubbe
const domeSvg = q => `<svg class="dome" viewBox="0 0 400 80" aria-hidden="true"><path d="M2 80C2 30 110 14 200 14S398 30 398 80Z" fill="var(--sky)"/>
 <g transform="translate(168 18) scale(.6)">${birdParts(q)}</g>
 <g fill="none" stroke="var(--line)" stroke-width="4"><path d="M2 80C2 30 110 14 200 14S398 30 398 80M200 14C130 18 66 40 66 80M200 14C160 20 132 44 132 80M200 14C240 20 268 44 268 80M200 14C270 18 334 40 334 80"/><circle cx="200" cy="6" r="7"/></g></svg>`;
