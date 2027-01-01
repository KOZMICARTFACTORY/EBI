{
const $ = s => document.querySelector(s), DAY = 864e5;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fr = n => String(+(+n).toFixed(2)).replace('.', ',');
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const since = t => Math.round((midnight(Date.now()) - midnight(t)) / DAY);
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const local = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const nice = t => new Date(t).toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'});
const ago = t => { const n = since(t); return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`; };

/* ---------- repères ---------- good = zone idéale, ok = acceptable */
const P = {
  nh4: {n: 'Ammonium', s: 'NH₄', u: 'mg/L', good: [0, .05], ok: [0, .1], pick: [0, .05, .1, .2, .5, 1, 3], max: 10, why: "Premier déchet produit dans la cuve. Toxique pour les crevettes, il doit retomber à 0."},
  no2: {n: 'Nitrites', s: 'NO₂', u: 'mg/L', good: [0, .01], ok: [0, .05], pick: [0, .01, .05, .1, .2, .5, 1, 2], max: 10, why: "Ils montent puis redescendent pendant le cyclage. Mortels pour les crevettes : attends 0."},
  no3: {n: 'Nitrates', s: 'NO₃', u: 'mg/L', good: [0, 20], ok: [0, 40], pick: [0, 1, 5, 10, 20, 30, 40, 60], max: 250, why: "Le produit final, bien moins toxique. Les plantes en mangent, les changements d'eau évacuent le reste."},
  ph: {n: 'pH', s: 'pH', u: '', good: [6.5, 7.8], ok: [6, 8], pick: [6, 6.4, 6.6, 6.8, 7, 7.2, 7.4, 7.6, 8], min: 3, max: 10, why: "Acide ou basique. La stabilité compte plus que le chiffre exact. Ton sol l'acidifie un peu."},
  gh: {n: 'Dureté GH', s: 'GH', u: '°d', good: [6, 10], ok: [4, 15], pick: [3, 4, 5, 6, 7, 8, 10, 12, 15], max: 40, why: "Calcium et magnésium : ce qui permet aux crevettes de fabriquer leur nouvelle carapace."},
  kh: {n: 'Dureté KH', s: 'KH', u: '°d', good: [2, 8], ok: [1, 12], pick: [0, 1, 2, 3, 4, 5, 6, 8, 10], max: 40, why: "Le bouclier du pH. Trop bas, le pH peut chuter d'un coup."},
  temp: {n: 'Température', s: 'Temp.', u: '°C', good: [20, 25], ok: [18, 26], pick: [21, 22, 23, 23.5, 24, 24.5, 25, 26], min: 5, max: 40, why: "Ton chauffage est réglé sur 24 °C. Le plus important : peu de variations."}
};
const level = (k, v) => { const p = P[k]; return v >= p.good[0] && v <= p.good[1] ? 'ok' : v >= p.ok[0] && v <= p.ok[1] ? 'mid' : 'bad'; };
const tone = (k, v) => { const l = level(k, v); return l === 'bad' && !cfg.shrimps && (k === 'nh4' || k === 'no2') ? 'mid' : l; };
const verdict = (k, v) => {
  const l = level(k, v); if (l === 'ok') return 'Idéal';
  if ((k === 'nh4' || k === 'no2') && !cfg.shrimps) return 'Normal en cyclage';
  return l === 'mid' ? 'À surveiller' : v < P[k].ok[0] ? 'Trop bas' : 'Trop haut';
};

/* ---------- données ---------- une fiche par mesure, dans la base de la page, avec copie sur l'appareil */
const DEF = {start: '2026-12-30', liters: 8.5, on: 14, hours: 6, shrimps: 0, plant: 'inconnue', heat: 24, sound: true, look: 'peint', sky: 'heure', quests: {}, place: 'salon', cats: true, names: ['Moon', 'Naya', 'Marley'], snail: 'Jackson', pets: 0};
const K = window.Kit, SFX = K.sound;
const LS = {get: (k, d) => { try { return JSON.parse(localStorage.getItem('mue.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('mue.' + k, JSON.stringify(v)); } catch {} }};
let seen = false; // la configuration enregistrée a été lue au moins une fois
let cfg = {...DEF, ...LS.get('cfg', {})}, log = LS.get('log', []), pend = LS.get('pend', {}), db = null, link = 'wait';
let tab = 'cuve', param = 'no2', explore = false, armed = null;
const keep = () => { LS.set('cfg', cfg); LS.set('log', log); LS.set('pend', pend); };
let flushing = false;
async function flush() {
  if (!db || flushing) return; flushing = true;
  try {
    for (const id of Object.keys(pend)) {
      if (id === 'config' && !seen) continue;
      const mark = pend[id], ref = id === 'config' ? db.doc('meta/config') : db.doc('log/' + id);
      if (mark.del) await ref.delete(); else await ref.set(id === 'config' ? {...cfg} : {...log.find(e => e.id === id)});
      if (pend[id] === mark) delete pend[id];
    }
    link = 'ok';
  } catch { link = 'off'; }
  flushing = false; LS.set('pend', pend); if (link === 'ok' && Object.keys(pend).some(k => k !== 'config' || seen)) flush(); else foot();
}
const UNDO = ['niveau', 'eau', 'filtre', 'repas', 'mue', 'naissance', 'test', 'photo', 'note']; let undo = null; // la dernière entrée notée, annulable depuis le message
function save(e) { const old = log.find(x => x.id === e.id); undo = UNDO.includes(e.kind) && !old && !/crevettes dans la cuve$/.test(e.text || '') ? {id: e.id, at: Date.now()} : null; log = [...log.filter(x => x.id !== e.id), e].sort((a, b) => b.t - a.t); pend[e.id] = {n: Date.now()}; keep(); draw(); flush(); }
function drop(id) { const x = log.find(e => e.id === id); if (x?.asset && assets) assets.delete(x.asset).catch(() => {}); log = log.filter(x => x.id !== id); pend[id] = {del: true}; keep(); draw(); flush(); }
const LOOKS = [['peint', 'Peinture'], ['estampe', 'Estampe'], ['tampon', 'Tampon'], ['aquarelle', 'Aquarelle'], ['argentique', 'Argentique'], ['pixel', 'Pixels'], ['camescope', 'Caméscope'], ['64', '64 bits']];
function setCfg(o) { cfg = {...cfg, ...o}; pend.config = {n: Date.now()}; keep(); draw(); flush(); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function connect() {
  try { db = await HOST()?.use?.('db') || null; } catch { db = null; }
  if (!db) { link = 'off'; seen = true; foot(); draw(); return; }
  const fail = () => { link = 'off'; foot(); };
  db.collection('log').onSnapshot(s => {
    if (s.metadata?.fromCache && !s.docs.length) return;
    const got = s.docs.map(d => ({...d.data(), id: d.id})).filter(e => e.t && e.kind && !pend[e.id]);
    log = [...got, ...log.filter(e => pend[e.id] && !pend[e.id].del)].sort((a, b) => b.t - a.t); link = 'ok'; keep(); draw();
  }, fail);
  db.doc('meta/config').onSnapshot(s => {
    if (!s.exists && s.metadata?.fromCache) return;
    const d = s.exists ? s.data() : {}, first = !seen; seen = true;
    if (!pend.config) cfg = {...DEF, ...d}; else if (first) cfg = {...DEF, ...d, ...cfg, quests: {...d.quests, ...cfg.quests}};
    keep(); draw(); if (first) flush();
  }, fail);
  db.doc('meta/weather').onSnapshot(s => { if (s.exists) { sky = s.data(); draw(); } }, () => {});
  flush();
}
const HOST = () => window.EbiCloud || window.claude; // la sauvegarde : Supabase sur le web, sinon celle de Claude
addEventListener('ebi:enligne', () => flush());
addEventListener('ebi:meteo', e => { sky = e.detail; draw(); }); // version web : météo en direct

/* ---------- lecture de la situation ---------- */
const day = () => Math.max(1, since(local(cfg.start)) + 1);
const tests = () => log.filter(e => e.kind === 'test');
const series = k => tests().filter(e => e.v?.[k] != null).map(e => ({t: e.t, v: e.v[k]}));
/* thermomètre connecté : dernière mesure, et la courbe des 24 dernières heures */
let sonde = null, hist = [], histAt = 0;
const fresh = () => !!sonde?.seen && Date.now() - Date.parse(sonde.seen) < 15 * 6e4;
const live = () => fresh() && !sonde.mute && sonde.c != null ? {t: Date.parse(sonde.seen), v: Math.round(sonde.c * 10) / 10} : null;
const deg = v => Number(v).toFixed(1).replace('.', ',');
const mins = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : ago(t); };
function sondeSay() {
  if (!sonde?.seen) return null; const t = Date.parse(sonde.seen);
  if (Date.now() - t > 36e5) return {s: 'late', h: 'Le thermomètre se tait', p: `Dernière nouvelle ${mins(t)}. Vérifie sa prise et le Wi-Fi. La télé a peut-être coupé son port USB.`, a: 'souci'};
  if (!sonde.odd || !sonde.odd_since || Date.now() - Date.parse(sonde.odd_since) < 9e5) return null;
  if (sonde.odd === 'froid') return {s: 'bad', h: `L'eau refroidit : ${deg(sonde.c)} °C`, p: "Vérifie que le chauffage est branché, allumé et bien sous l'eau. Ne verse pas d'eau chaude : elle doit remonter doucement.", a: 'souci'};
  if (sonde.odd === 'chaud') return {s: 'bad', h: `Eau trop chaude : ${deg(sonde.c)} °C`, p: "Éteins la lampe et aère la pièce. Si le chauffage ne s'arrête plus, débranche-le.", a: 'souci'};
  return sonde.odd === 'sonde' ? {s: 'late', h: 'La sonde ne répond plus', p: 'Le thermomètre est allumé, mais ne lit plus la sonde. Vérifie les trois fils.', a: 'souci'} : null;
}
async function histLoad() { if (!sonde || !window.EbiCloud || Date.now() - histAt < 3e5) return; histAt = Date.now(); const h = await EbiCloud.probe.history(24); if (h) { hist = h; if (param === 'temp') chart(); } }
addEventListener('ebi:sonde', e => { const had = !!sonde?.seen; sonde = e.detail; if (!sonde) { hist = []; histAt = 0; } else if (!had && sonde.seen) param = 'temp'; if (sonde?.seen) histLoad(); draw(); thLive(); });
const lastV = k => (k === 'temp' && live()) || series(k)[0] || null;
const waterLast = () => log.find(e => e.kind === 'eau');
/* entretien : dernier geste, délai en jours. Changer l'eau remet aussi le niveau à jour. */
const CARE = [
  {k: 'niveau', n: 'Eau évaporée', every: 3, by: ['niveau', 'eau'], b: 'Complété'},
  {k: 'eau', n: "Changement d'eau", every: 7, by: ['eau'], b: 'Changer'},
  {k: 'filtre', n: 'Rinçage de la mousse', every: 30, by: ['filtre'], b: 'Rincée'}
];
const care = k => { const c = CARE.find(x => x.k === k), l = log.find(e => c.by.includes(e.kind)), d = Math.max(0, since(l ? l.t : local(cfg.start))); return {last: l, days: d, left: c.every - d}; };
const zeroHeld = k => { const s = series(k); if (!s.length || since(s[0].t) > 7) return false; for (const x of s) { if (level(k, x.v) !== 'ok') return false; if (s[0].t - x.t >= 1.9 * DAY) return true; } return false; };
const conds = () => {
  const hard = ['ph', 'gh', 'kh'].map(k => [k, lastV(k)]), miss = hard.filter(([, x]) => !x || since(x.t) > 10).map(([k]) => P[k].s), out = hard.filter(([k, x]) => x && level(k, x.v) === 'bad').map(([k]) => P[k].s);
  const z = k => { const l = lastV(k); return zeroHeld(k) ? 'confirmé' : !l ? 'à tester' : since(l.t) > 7 ? 'à retester' : level(k, l.v) === 'ok' ? 'à confirmer dans 2 jours' : `${fr(l.v)} mg/L`; };
  return [
    {ok: day() > 21, n: 'Au moins 3 semaines', d: day() > 21 ? 'fait' : `jour ${day()} sur 21`},
    {ok: zeroHeld('nh4'), n: 'NH₄ à zéro, deux fois', d: z('nh4')},
    {ok: zeroHeld('no2'), n: 'NO₂ à zéro, deux fois', d: z('no2')},
    {ok: !miss.length && !out.length, n: 'pH, GH et KH corrects', d: miss.length ? `à tester : ${miss.join(', ')}` : out.length ? `à corriger : ${out.join(', ')}` : 'fait'}
  ];
};
const lit = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60, x = (h - cfg.on + 24) % 24; return x < cfg.hours; };
function today() {
  const th = sondeSay(); if (th?.s === 'bad') return th;
  const tr = trip(); if (tr?.on && !(cfg.shrimps && poison())) return {s: 'ok', h: 'Bonnes vacances !', p: `Je ne te dérange pas. Retour ${day2(tr.b)}.`, a: 'vacances'};
  if (tr?.back && since(tests()[0]?.t || 0) > 0) return {s: 'late', h: 'Bon retour !', p: "Complète le niveau, regarde si tout coule, puis teste l'eau.", a: 'test'};
  const nh = lastV('nh4'), no = lastV('no2'), t = tests()[0], stocked = cfg.shrimps > 0, w = waterLast(), wd = w ? since(w.t) : since(local(cfg.start)), td = t ? since(t.t) : 999;
  const toxic = [nh, no].some((x, i) => x && level(i ? 'no2' : 'nh4', x.v) === 'bad');
  if (stocked && toxic) {
    const last = Math.max(nh?.t || 0, no?.t || 0);
    if (w && w.t > last) return {s: 'bad', h: "Reteste l'eau", p: "Tu as changé de l'eau depuis le mauvais test. Vérifie NH₄ et NO₂ maintenant.", a: 'test'};
    return {s: 'bad', h: "Change 2 à 3 L d'eau", p: "L'eau est toxique pour tes crevettes. Arrête aussi de nourrir, puis reteste demain.", a: 'eau'};
  }
  if (th) return th;
  if (!t) return {s: 'unknown', h: 'Fais ton premier test', p: "Teste surtout NH₄ et NO₂. Je t'explique chaque valeur, et la crevette attend dans sa bulle.", a: 'test'};
  const small = care('niveau').left <= 0 ? {s: stocked ? 'ok' : 'cycle', h: "Vérifie le niveau d'eau", p: "Si l'eau descend sous la grille, la pompe se retrouve à sec. Complète, de préférence avec de l'eau osmosée.", a: 'niveau'}
    : care('filtre').left <= 0 ? {s: stocked ? 'ok' : 'cycle', h: 'Rince la mousse', p: "Presse-la dans l'eau retirée de la cuve, jamais sous le robinet. Ne touche pas aux billes le même jour.", a: 'filtre'} : null;
  if (!stocked) {
    const c = conds();
    if (c.every(x => x.ok)) return {s: 'ok', h: 'Ta cuve est prête', p: "Toutes les conditions sont réunies. Tu peux accueillir tes crevettes.", a: 'crevettes'};
    if (td >= 3) return {s: 'late', h: "Teste l'eau", p: `Dernier test ${ago(t.t)}. En cyclage, un test tous les 2 ou 3 jours suffit.`, a: 'test'};
    if (wd >= 7) return {s: 'cycle', h: 'Change 2 L d\'eau', p: `C'est l'entretien de la semaine (${w ? 'dernier ' + ago(w.t) : 'aucun noté pour le moment'}).`, a: 'eau'};
    if (small) return small;
    return {s: 'cycle', h: "Rien à faire", p: `Les bactéries s'installent. Prochain test ${3 - td === 1 ? 'demain' : `dans ${3 - td} jours`}, et surtout pas de crevettes.`, a: 'test'};
  }
  if (td >= 7) return {s: 'late', h: "Teste l'eau", p: `Dernier test ${ago(t.t)}. Une fois par semaine suffit maintenant.`, a: 'test'};
  if (wd >= 7) return {s: 'late', h: "Change 1 à 2 L d'eau", p: `Dernier changement ${w ? ago(w.t) : 'non noté'}. Verse doucement, à la même température.`, a: 'eau'};
  if (small) return small;
  if (mealState().d >= 3) return {s: 'ok', h: 'Un petit creux', p: "Aucun repas noté depuis 3 jours ou plus. Une toute petite portion, finie en 2 heures.", a: 'repas'};
  return {s: 'ok', h: 'Tout va bien', p: "Rien à faire aujourd'hui. Regarde-les vivre.", a: 'test'};
}

/* ---------- repas, équipe, quêtes, notifications ---------- */
const meals = () => log.filter(e => e.kind === 'repas');
const mealState = () => { const m = meals(), d = m[0] ? since(m[0].t) : 999, w = m.filter(e => since(e.t) < 7).length; return {d, w, much: d < 1 || w >= 3}; };
const poison = () => ['nh4', 'no2'].some(k => { const l = lastV(k); return l && level(k, l.v) === 'bad'; });
const team = () => log.filter(e => e.kind === 'crev').sort((a, b) => a.t - b.t);
const babies = () => log.filter(e => e.kind === 'naissance' && since(e.t) <= 70).reduce((a, e) => a + (+e.n || 0), 0);
const COLORS = {rouge: '#f0392b', orange: '#ff8a1f', jaune: '#ffd21f', vert: '#37b24d', bleu: '#2f6bff', noir: '#3a4156', blanc: '#f7fbff', chocolat: '#96532f'};
const tint = c => COLORS[c] || COLORS.rouge;
const has = k => log.some(e => e.kind === k);
const QUESTS = [
  {id: 'palmier', pic: 'goutte', jp: '初測定', fr: 'PREMIER TEST', n: 'Première goutte', d: 'Note ton premier test', w: 'un palmier', ok: () => tests().length > 0},
  {id: 'canard', pic: 'vague', jp: '換水', fr: 'EAU NEUVE', n: 'Eau neuve', d: "Fais ton premier changement d'eau", w: 'un cygne géant', ok: () => has('eau')},
  {id: 'parasol', pic: 'photo', jp: '写真', fr: 'PHOTO', n: 'Souriez', d: 'Ajoute une première photo', w: 'un parasol', ok: () => has('photo')},
  {id: 'moulin', pic: 'fiole', jp: '五回', fr: 'CINQ TESTS', n: 'Laborantin', d: 'Note 5 tests', w: 'un moulin', ok: () => tests().length >= 5},
  {id: 'voilier', pic: 'voile', jp: '三十日', fr: '30 JOURS', n: 'Au long cours', d: 'Garde ta cuve 30 jours, avec 8 tests', w: 'un voilier', ok: () => day() >= 30 && tests().length >= 8},
  {id: 'lanternes', pic: 'zero', jp: '水質良好', fr: 'ZÉRO NITRITE', n: 'Zéro nitrite', d: 'NO₂ à zéro, deux fois de suite, après 3 semaines', w: 'des lanternes', ok: () => day() > 21 && zeroHeld('no2')},
  {id: 'torii', pic: 'torii', jp: '合格', fr: 'FEU VERT', n: 'Feu vert', d: 'Remplis les 4 conditions du cyclage', w: 'un portail torii', ok: () => conds().every(c => c.ok)},
  {id: 'cerisier', pic: 'ebi', jp: '海老', fr: 'BIENVENUE', n: "Bienvenue à bord", d: 'Accueille tes crevettes', w: 'un cerisier', ok: () => cfg.shrimps > 0},
  {id: 'montgolfiere', pic: 'mue', jp: '脱皮', fr: 'PREMIÈRE MUE', n: 'Nouvelle peau', d: 'Trouve une mue', w: 'une montgolfière', ok: () => has('mue')},
  {id: 'telephone', pic: 'combine', jp: '電話', fr: 'ALLÔ ALLÔ', secret: 1, n: 'Allô, la mer ?', d: 'Décroche le vieux téléphone', h: 'Quelque chose de très ancien peut encore sonner.', ok: () => cfg.eggs?.telephone},
  {id: 'tele', pic: 'ecran', jp: '番組', fr: 'CANAL EBI', secret: 1, n: 'Canal Ebi', d: 'Allume la télé', h: 'Il y a un programme spécial crevettes, quelque part.', ok: () => cfg.eggs?.tele},
  {id: 'tableau', pic: 'cadre', jp: '絵画', fr: 'VERNISSAGE', secret: 1, n: 'Vernissage', d: 'Regarde les tableaux de près', h: 'Un peintre a caché quelqu\'un dans son jardin.', ok: () => cfg.eggs?.tableau},
  {id: 'enceinte', pic: 'note', jp: '音楽', fr: 'CÔTÉ B', secret: 1, n: 'Côté B', d: "Lance la musique sur l'enceinte", h: 'Le grand meuble noir a encore de la voix.', ok: () => cfg.eggs?.enceinte},
  {id: 'appareil', pic: 'eclair', jp: '撮影', fr: 'CLIC CLAC', secret: 1, n: 'Clic clac', d: "Déclenche l'appareil photo ancien", h: 'Souris, deux objectifs te regardent.', ok: () => cfg.eggs?.appareil},
  {id: 'maneki', pic: 'piece', jp: '招福', fr: 'PORTE-BONHEUR', secret: 1, n: 'Porte-bonheur', d: 'Touche 5 fois le chat doré', h: 'Il te salue depuis le haut de la bibliothèque. Insiste.', ok: () => cfg.eggs?.maneki},
  {id: 'disco', pic: 'boule', jp: '踊り', fr: 'DISCO', secret: 1, n: 'Fièvre du soir', d: 'Fais clignoter le lampadaire', h: 'Une lampe, des doigts rapides, et la fête commence.', ok: () => cfg.eggs?.disco},
  {id: 'folie', pic: 'patte', jp: '暴走', fr: "QUART D'HEURE", secret: 1, n: "Le quart d'heure de folie", d: "Caresse un chat une fois de trop", h: 'Un chat aime les caresses. Jusqu\'à un certain point.', ok: () => cfg.eggs?.folie},
  {id: 'oups', pic: 'chute', jp: '落下', fr: 'OUPS', secret: 1, n: 'Oups', d: 'Surprends un chat en flagrant délit', h: 'Il faut être là au bon moment, quand un chat saute à gauche de la cuve.', ok: () => cfg.eggs?.oups},
  {id: 'noel', pic: 'sapin', jp: '聖夜', fr: 'JOYEUX NOËL', secret: 1, n: 'Sous le sapin', d: 'Ouvre Ebi dans le salon pendant les fêtes', ok: () => { const d = new Date(); return cfg.place === 'salon' && d.getMonth() === 11; }},
  {id: 'an', pic: 'fete', jp: '新年', fr: 'BONNE ANNÉE', secret: 1, n: 'Nouvel an', d: "Ouvre Ebi un 1er janvier", ok: () => { const d = new Date(); return d.getMonth() === 0 && d.getDate() === 1; }},
  {id: 'nuit', pic: 'lune', jp: '深夜', fr: 'NOCTAMBULE', secret: 1, n: 'Noctambule', d: 'Ouvre Ebi entre minuit et 5 h', ok: () => new Date().getHours() < 5},
  {id: 'trio', pic: 'patte', jp: '猫', fr: 'TROIS CHATS', secret: 1, n: 'Ami des chats', d: 'Caresse les trois chats', ok: () => [0, 1, 2].every(i => cfg.petted?.[i])},
  {id: 'arc', pic: 'bebe', jp: '誕生', fr: 'NAISSANCE', n: 'Petits points', d: 'Note une naissance', w: 'un arc dans le ciel', ok: () => has('naissance')}
];
/* collections à niveaux : bronze, argent, or */
const LV = [['Bronze', '#a4552a', 0], ['Argent', '#5f7891', 1], ['Or', '#b07a10', 3]];
const kinds = k => log.filter(e => e.kind === k).length;
const pure = () => { let n = 0; for (const x of series('no2')) { if (level('no2', x.v) !== 'ok') break; n++; } return n; };
const weeks = () => { const w = new Set(tests().map(e => Math.floor(since(e.t) / 7))); let n = 0, i = w.has(0) ? 0 : 1; while (w.has(i)) { n++; i++; } return n; };
const FAM = [
  {id: 'labo', n: 'Laborantin', pic: 'fiole', jp: '測定', u: 'tests notés', g: [10, 30, 80], v: () => tests().length},
  {id: 'rythme', n: 'Régulier', pic: 'jours', jp: '毎週', u: 'semaines de suite avec un test', g: [4, 12, 26], v: weeks},
  {id: 'pur', n: 'Eau pure', pic: 'pur', jp: '純水', u: 'tests NO₂ à zéro de suite', g: [4, 10, 25], v: pure},
  {id: 'porteur', n: "Porteur d'eau", pic: 'vague', jp: '換水', u: "changements d'eau", g: [4, 12, 40], v: () => kinds('eau')},
  {id: 'ras', n: 'À ras bord', pic: 'niveau', jp: '水位', u: 'niveaux complétés', g: [10, 30, 90], v: () => kinds('niveau')},
  {id: 'filtre', n: 'Filtre net', pic: 'mousse', jp: '掃除', u: 'mousses rincées', g: [2, 6, 12], v: () => kinds('filtre')},
  {id: 'photo', n: 'Reporter', pic: 'photo', jp: '写真', u: 'photos', g: [4, 12, 40], v: () => kinds('photo')},
  {id: 'plume', n: 'Carnettiste', pic: 'plume', jp: '日記', u: 'notes écrites', g: [3, 10, 30], v: () => kinds('note')},
  {id: 'ancien', n: 'Longue vie', pic: 'voile', jp: '長寿', u: 'jours de cuve', g: [60, 180, 365], v: () => day()},
  {id: 'nounou', n: 'Nounou', pic: 'bol', jp: '給餌', u: 'repas donnés', g: [10, 50, 150], v: () => kinds('repas')},
  {id: 'mues', n: 'Collection de mues', pic: 'mue', jp: '脱皮', u: 'mues trouvées', g: [5, 20, 50], v: () => kinds('mue')},
  {id: 'famille', n: 'Grande famille', pic: 'bebe', jp: '家族', u: 'naissances', g: [2, 5, 10], v: () => kinds('naissance')},
  {id: 'fouine', n: 'Fouineur', pic: 'ebi', jp: '秘密', u: 'secrets trouvés', g: [3, 7, 13], v: () => QUESTS.filter(q => q.secret && cfg.quests?.[q.id]).length},
  {id: 'chats', n: 'Ronron', pic: 'patte', jp: '猫', u: 'caresses', g: [10, 50, 200], v: () => cfg.pets || 0}
];
const short = t => { const d = new Date(t); return `${d.getDate()} · ${d.getMonth() + 1} · ${d.getFullYear()}`; };
const inked = q => K.stamp({...q, i: QUESTS.indexOf(q), date: short(cfg.quests?.[q.id] || Date.now())});
const metal = (f, l) => K.stamp({pic: f.pic, jp: f.jp, fr: f.n.toUpperCase(), ink: LV[l][1], edge: LV[l][2], i: l, date: `${LV[l][0].toUpperCase()} · ${short(cfg.tiers?.[f.id]?.[l] || Date.now())}`});
function party(got) { // got : [{n, svg, w}]
  if (dlg.open || $('#splash')) { toast(got.length > 1 ? `${got.length} nouveaux tampons dans ton carnet !` : `Nouveau tampon : ${got[0].n}`, 4200); SFX.quest(); return; }
  const l = got.slice(0, 4), w = got.filter(x => x.w);
  open(`<h2>${got.length > 1 ? `${got.length} tampons !` : 'Nouveau tampon !'}</h2><div class="${l.length > 1 ? 'multi' : ''}">${l.map(x => `<div class="bigst hit">${x.svg}</div>`).join('')}</div><p style="text-align:center">${got.length > 1 ? (w.length ? "De nouveaux décors apparaissent sur l'îlot." : 'Ils sont dans ton carnet.') : `<b>${got[0].n}</b>${got[0].w ? `<br>Tu gagnes ${got[0].w} sur l'îlot.` : ''}`}</p><div class="foot"><button type="button" class="gel" data-do="quetes">Voir mon carnet</button></div>`);
  SFX.stamp(); setTimeout(SFX.quest, 650); try { Scene3D.cheer(); } catch {}
}
function showStamp(id) {
  const q = QUESTS.find(x => x.id === id), on = cfg.quests?.[id]; if (!q) return;
  open(`<h2>${q.secret && !on ? 'Tampon secret' : q.n}</h2>${on ? `<div class="bigst">${inked(q)}</div><p style="text-align:center">${q.d}.${q.w ? `<br>Tu as gagné ${q.w}.` : ''}</p>` : q.secret ? `<p>${q.h || 'Reviens à un moment particulier.'}</p>` : `<p>${q.d}.</p><p class="muted" style="margin-top:8px">À gagner : ce tampon et ${q.w} sur l'îlot.</p>`}`);
}
function showFam(id) {
  const f = FAM.find(x => x.id === id), t = cfg.tiers?.[id] || [], v = f.v();
  open(`<h2>${f.n}</h2><p>${v} ${f.u}.</p><div class="tri">${LV.map((l, i) => `<div>${t[i] ? metal(f, i) : `<span class="no">${f.g[i]}</span>`}<b style="color:${l[1]}">${l[0]}</b><small>${t[i] ? ago(t[i]) : `à ${f.g[i]}`}</small></div>`).join('')}</div>`);
}
function checkQuests() {
  if (!seen || link === 'wait') return; const now = Date.now(), got = QUESTS.filter(q => !cfg.quests?.[q.id] && q.ok()), up = [], tiers = {...cfg.tiers};
  for (const f of FAM) { const v = f.v(), t = [...(tiers[f.id] || [])]; let n = t.length; while (n < 3 && v >= f.g[n]) { t.push(now); up.push([f, n]); n++; } if (t.length) tiers[f.id] = t; }
  if (!got.length && !up.length) return;
  cfg = {...cfg, tiers, quests: {...cfg.quests, ...Object.fromEntries(got.map(q => [q.id, now]))}}; pend.config = {n: now}; keep(); flush();
  setTimeout(() => party([...got.map(q => ({n: q.n, svg: inked(q), w: q.w})), ...up.map(([f, l]) => ({n: `${f.n}, ${LV[l][0].toLowerCase()}`, svg: metal(f, l)}))]), $('#splash') ? 4200 : got.some(q => q.h) ? 3400 : 900);
}
function todos() {
  const tr = trip(); if (tr?.on) return [];
  const o = tr && tr.left > 0 && tr.left <= 3 ? [{n: 'Prépare ton départ', p: `C'est ${tr.left === 1 ? 'demain' : `dans ${tr.left} jours`}.`, k: 'vacances'}] : [], t = tests()[0], every = cfg.shrimps ? 7 : 3, td = t ? since(t.t) : since(local(cfg.start)) + every;
  if (cfg.shrimps && poison()) o.push({n: 'Eau dangereuse', p: "Change 2 à 3 L d'eau maintenant.", k: 'eau', bad: 1});
  if (td >= every) o.push({n: "Teste l'eau", p: t ? `Dernier test ${ago(t.t)}.` : 'Aucun test pour le moment.', k: 'test'});
  for (const c of CARE) { const r = care(c.k); if (r.left <= 0) o.push({n: c.n, p: r.last ? `Dernière fois ${ago(r.last.t)}.` : `Prévu tous les ${c.every} jours.`, k: c.k}); }
  if (cfg.shrimps && mealState().d >= 3 && !poison()) o.push({n: 'Petit repas', p: "Rien de noté depuis 3 jours ou plus.", k: 'repas'});
  for (const s of stockBad()) o.push({n: s.n, p: stockSay(s) + '.', k: 'reserves'});
  const ph = shots()[0]; if (assets && since(ph ? ph.t : local(cfg.start)) >= 7) o.push({n: 'Photo de la semaine', p: 'Toujours du même endroit.', k: 'photo'});
  return o;
}

/* ---------- affichage ---------- */
const ACT = {souci: 'Un problème ?', vacances: 'Voir la fiche', test: 'Noter un test', eau: "Changer l'eau", crevettes: 'Accueillir', niveau: "J'ai complété", filtre: 'Mousse rincée', repas: 'Nourrir', photo: 'Photo', ask: 'Demander à Ebi', quetes: 'Mes tampons'};
const PIC = {souci: 'alerte', vacances: 'livre', test: 'fiole', eau: 'seau', crevettes: 'crevette', niveau: 'goutte', filtre: 'mousse', repas: 'repas', photo: 'photo', ask: 'bulle', quetes: 'cuve'};
// petite ligne d'état sous chaque case
const hint = k => { const cap = s => s[0].toUpperCase() + s.slice(1), of = e => e ? cap(ago(e.t)) + par(e) : 'Pas encore fait'; if (k === 'ask') return 'Pose ta question'; if (k === 'souci') return 'Trouver la cause'; if (k === 'test') return of(tests()[0]); if (k === 'photo') return of(shots()[0]); if (k === 'vacances') return 'Avant de partir'; if (k === 'crevettes') return 'Pas à pas'; if (k === 'quetes') return 'Ta collection'; return CARE.some(c => c.k === k) ? of(care(k).last) : of(log.find(e => e.kind === k)); };
// Ebi parle à l'ouverture, page par page, puis se tait une fois lue
let spoken = '', pages = [], pg = 0, greet = false, met = false;
function hello() {
  const d = new Date(), h = d.getHours(), w = wxNow(), a = today(), md = `${d.getMonth() + 1}-${d.getDate()}`, late = h >= 18 || h < 5;
  const hi = md === '1-1' ? 'Bonne année !' : md === '12-31' && h >= 18 ? 'Bon réveillon !' : md === '12-25' ? 'Joyeux Noël !' : late ? 'Bonsoir !' : 'Bonjour !';
  const one = {s: '', h: hi, p: `${w ? `${late ? 'Ce soir' : "Aujourd'hui"} : ${WX[w.c] || w.c}, de ${Math.round(w.lo)} à ${Math.round(w.hi)}\u00a0°C. ` : ''}C'est le jour ${day()} de ta cuve.`};
  const more = todos().filter(t => t.k !== a.a && !t.bad), rest = more.length ? [{s: '', h: more.length > 1 ? `Et aussi, ${more.length} choses` : 'Et aussi', p: more.slice(0, 3).map(t => t.n).join(', ') + '.'}] : [];
  const lf = life(), say = lf.scrub ? [{s: '', h: 'La vitre est verte !', p: 'L\'eau est changée, il reste les algues. Touche « Voir de près » et frotte avec ton doigt.'}] : lf.alg > .25 ? [{s: '', h: 'Ça verdit…', p: `${lf.days} jours sans changement d'eau : des algues poussent sur la vitre.`}] : [];
  return a.s === 'bad' ? [a, one, ...say, ...rest] : [one, a, ...say, ...rest];
}
function ebi(list, isHello) { pages = list; pg = 0; greet = !!isHello; $('#say').classList.remove('shut'); page(); insets(); }
function page() { const a = pages[pg], n = pages.length; $('#box').dataset.t = a.s; $('#live').textContent = `${a.h}. ${a.p}`; $('#pg').textContent = n > 1 ? `${pg + 1} / ${n}` : ''; $('#b-ok').textContent = pg < n - 1 ? 'Suite' : "C'est vu"; K.type($('#txt'), a.h, a.p); }
function nextPage() { if (K.skip()) return; if (++pg < pages.length) { SFX.pick(); page(); insets(); return; } const f = $('#box').contains(document.activeElement); greet = false; SFX.pick(); $('#say').classList.add('shut'); insets(); if (f) $('#b-ebi').focus({preventScroll: true}); }
function talk(a) {
  if ($('#splash')) return; const line = a.h + '|' + a.p;
  if (!met) { met = true; spoken = line; return ebi(hello(), true); }
  if (greet) { spoken = line; const o = pages[pg], l = hello(); pages = l; pg = Math.min(pg, l.length - 1); if (o.h !== l[pg].h || o.p !== l[pg].p) page(); return; } // météo ou carnet arrivés entre-temps
  if (line !== spoken) { spoken = line; ebi([a]); }
}
{ let left = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (met && left && Date.now() - left > 18e5) ebi(hello(), true); }); }
function draw() {
  checkQuests();
  const a = today(), n = lastV('no2'), light = lit(), end = (cfg.on + cfg.hours) % 24;
  const two = a.a === 'eau' ? 'test' : 'eau', opts = [a.a, two, 'ask', a.a === 'souci' ? 'test' : 'souci'];
  const m = opts.map((k, i) => `<button class="px" data-do="${k}"${i ? '' : ' data-first'}><i>${K.icon(PIC[k])}</i><span>${ACT[k]}<small>${hint(k)}</small></span></button>`).join(''); if ($('#menu').dataset.m !== m) { $('#menu').innerHTML = m; $('#menu').dataset.m = m; }
  talk(a);
  if (window.EBI_WEB && link === 'ok') { const n = todos().length; try { n ? navigator.setAppBadge?.(n).catch(() => {}) : navigator.clearAppBadge?.().catch(() => {}); } catch {} }
  const hud = (i, t, l) => `<span aria-label="${esc(l)}">${ico(i)}${esc(t)}</span>`;
  $('#chips').innerHTML = hud('soleil', `Jour ${day()}`, `Jour ${day()}`) + hud('crevette', `${cfg.shrimps}`, `${cfg.shrimps} crevettes`) + hud('goutte', `NO2 ${n ? fr(n.v) : '?'}`, `Nitrites : ${n ? fr(n.v) : 'à tester'}`) + (sonde?.seen ? hud('thermo', live() ? deg(live().v) + '°' : '?', live() ? `Eau à ${deg(live().v)} degrés` : 'Thermomètre muet') : '') + hud('lampe', light ? `→ ${end}h` : `${cfg.on}h`, light ? `Lampe allumée jusqu'à ${end} h` : `Lampe à ${cfg.on} h`);
  const td = todos().length; $('#bell-n').hidden = !td; $('#bell-n').textContent = td; $('#b-bell').setAttribute('aria-label', `Notifications : ${td}`);
  K.set({sound: cfg.sound, ambient: cfg.sound && tab === 'cuve'});
  { const p = $('#pins [data-part=escargot] span'); if (p) p.textContent = cfg.snail || 'Escargot'; }
  try { Scene3D.set({day: day(), status: a.s, light, shrimps: demo ? 8 : Math.min(cfg.shrimps, 24), babies: Math.min(babies(), 16), colors: team().map(e => tint(e.color)), decor: QUESTS.filter(q => cfg.quests?.[q.id]).map(q => q.id), look: cfg.look, place: cfg.place, cats: cfg.cats, esc: !!cfg.snail, escD: snailDays(), escN: cfg.snail ? Math.min(12, cfg.snails || 0) : 0, gp: cfg.grow?.p ?? null, gt: cfg.grow?.t ?? null, sky: cfg.sky, wx: wxNow()?.c || '', plant: cfg.plant, ...(mood >= 0 ? {} : (({milk, alg, clear, scrub, drop}) => ({milk, alg, clear, scrub, drop, front: aqua && scrub ? 1 : 0}))(life()))}); } catch {}
  try { $('#b-view').setAttribute('aria-pressed', Scene3D.isWide()); } catch {}
  panel(); insets();
}
const NICK = {Moon: 'Moonix', Naya: 'Nana', Marley: 'Poop'}, OLD = {'Le blanc': 'Moon', 'Le tigré': 'Naya', 'Le roux': 'Marley'};
const catN = n => { const v = OLD[cfg.names[n]] || cfg.names[n]; return NICK[v] && Math.random() < .4 ? NICK[v] : v; }; // un surnom de temps en temps
let aqua = false, demo = false;
/* les humeurs de la cuve : ce que l'eau montre, et pourquoi */
const ramp = (v, pts) => { let o = 0; for (const [x, y] of pts) if (v >= x) o = y; return o; };
const greenAt = (from, to) => Math.min(1, Math.max(0, ((midnight(to) - midnight(from)) / DAY - 5) / 16));
function life() {
  const nh = lastV('nh4'), no = lastV('no2'), n3 = lastV('no3'), fresh = x => x && since(x.t) <= 14, t0 = local(cfg.start), eau = log.filter(e => e.kind === 'eau'), last = eau[0];
  const mA = fresh(nh) ? ramp(nh.v, [[.06, .25], [.2, .45], [.5, .7], [1, 1]]) : 0, mB = fresh(no) ? ramp(no.v, [[.02, .2], [.1, .4], [.5, .7], [1, 1]]) : 0;
  let alg = greenAt(last ? last.t : t0, Date.now()); if (alg > 0) alg = Math.min(1, alg + (fresh(n3) && n3.v > 20 ? .15 : 0) + (cfg.hours > 8 ? .15 : 0));
  const old = last ? greenAt(eau[1] ? eau[1].t : t0, last.t) : 0, scrub = old > .08 && cfg.vitre !== last.t && since(last.t) <= 10; // l'eau est changée : reste à frotter la vitre
  const zero = [nh, no].every(x => x && since(x.t) <= 7 && level(x === nh ? 'nh4' : 'no2', x.v) === 'ok');
  return {milk: Math.max(mA, mB), who: mA >= mB ? 'nh4' : 'no2', alg: scrub ? Math.max(old, alg) : alg, scrub: scrub ? 1 : 0, clear: zero ? 1 : 0, drop: Math.min(3, care('niveau').days * .35), days: last ? since(last.t) : since(t0)};
}
const moods = () => {
  const f = life(), o = [];
  if (f.milk) o.push(['L\'eau se trouble', `À cause de ${P[f.who].s} : ${fr(lastV(f.who).v)} mg/L. ${cfg.shrimps ? 'Change de l\'eau et reteste.' : 'C\'est normal pendant le cyclage.'}`]);
  if (f.scrub) o.push(['La vitre est à frotter', 'L\'eau est changée. Il reste à passer ton doigt sur les algues.', 'frotter']);
  else if (f.alg) o.push(['Des algues sur la vitre', `${f.days} jours sans changement d'eau.`, 'eau']);
  if (f.drop >= 1) o.push(['L\'eau baisse', `Niveau vérifié ${care('niveau').last ? ago(care('niveau').last.t) : 'jamais'}.`, 'niveau']);
  if (f.clear && !f.milk) o.push(['L\'eau scintille', 'NH₄ et NO₂ sont à zéro. Beau travail.']);
  return o;
};
// aperçu : les humeurs une par une, sans toucher au carnet
const MOODS = [['Eau cristalline : NH₄ et NO₂ à zéro', {clear: 1}], ['Eau trouble : des nitrites au test', {milk: .75}], ['Niveau bas : eau évaporée', {drop: 5}], ['Deux semaines sans changer l\'eau', {alg: .6}], ['Après le changement : frotte !', {alg: .7, scrub: 1}]];
let mood = -1, rub = 0;
const moodShow = () => { const [t, o] = MOODS[mood]; rub = 0; Scene3D.set({milk: 0, alg: 0, clear: 0, scrub: 0, drop: .4, front: 1, ...o}); $('#aq-t').textContent = t; $('#aq-n').hidden = false; $('#aq-n').textContent = mood < MOODS.length - 1 ? 'Suivante' : 'Encore'; };
function wiped(f) {
  if (f < .97) { const p = Math.floor(f * 10); if (p > rub) { rub = p; SFX.pick(); $('#aq-t').textContent = `Continue… ${p * 10} %`; } return; }
  const real = mood < 0, e = log.find(x => x.kind === 'eau'); rub = 0; Scene3D.set({alg: 0, scrub: 0, clear: 1}); SFX.save(); try { Scene3D.cheer(); } catch {} $('#aq-t').textContent = 'Vitre impeccable !'; if (real && e) setCfg({vitre: e.t});
}
function aquaView(v) {
  aqua = v; demo = false; mood = -1; rub = 0; const lf = life(); $('#app').classList.toggle('aqua', v); $('#aqua').hidden = !v; const n = cfg.shrimps;
  try { Scene3D.close(v); } catch {} SFX.pick(); if (explore) { explore = false; $('#b-explore').setAttribute('aria-pressed', false); }
  if (v) { $('#aq-t').textContent = n ? 'Touche une crevette pour la suivre' : cfg.snail ? `${cfg.snail} se promène sur la vitre` : 'Pas encore de crevettes'; $('#aq-n').textContent = n ? 'Suivante' : 'Aperçu'; $('#aq-n').hidden = n === 1; Scene3D.set({front: lf.scrub}); if (lf.scrub) { $('#aq-t').textContent = 'Frotte la vitre avec ton doigt'; $('#aq-n').hidden = true; } insets(); $('#aq-x').focus({preventScroll: true}); } else { draw(); $('#b-aqua').focus({preventScroll: true}); }
}
const ico = i => K.icon(i);
const bug = c => K.sprite(c);
function insets() {
  const home = tab === 'cuve' || innerWidth >= 900; $('#say').hidden = !home; $('#chips').hidden = !home; $('#pins').hidden = !explore;
  if (cadre) { $('#pins').hidden = true; try { Scene3D.insets(0, 0, true); } catch {} return; }
  if (aqua) { $('#pins').hidden = true; try { Scene3D.insets(78, 90, false); } catch {} return; }
  const v = $('#view').getBoundingClientRect(), s = $('#say').getBoundingClientRect();
  try { Scene3D.insets(home ? 126 : 78, home ? v.bottom - s.top : 26, home); } catch {}
}
function panel() {
  const el = $('#panel'), wide = innerWidth >= 900, t = tab === 'cuve' && wide ? 'suivi' : tab; el.hidden = t === 'cuve'; if (el.hidden) return;
  if (t === 'carnet') { const y = el.dataset.t === t ? el.scrollTop : 0; el.dataset.t = t; el.innerHTML = carnet(); el.scrollTop = y; return; }
  if (t === 'guide') { if (el.dataset.t !== 'guide') { el.innerHTML = '<div id="tb"></div>' + guide(); el.scrollTop = 0; } $('#tb').innerHTML = toolbox(); el.dataset.t = t; return; }
  const y = el.dataset.t === 'suivi' ? el.scrollTop : 0; el.dataset.t = t;
  const c = conds(), ok = c.filter(x => x.ok).length, toxic = ['nh4', 'no2'].some(k => { const l = lastV(k); return l && level(k, l.v) === 'bad'; });
  const feu = cfg.shrimps ? (toxic ? [100, 'Eau dangereuse', "Change 2 à 3 L d'eau maintenant.", 1] : [100, 'Cuve habitée', `${cfg.shrimps} crevettes. Garde NH₄ et NO₂ à zéro.`]) : ok === 4 ? [100, 'Feu vert', 'Tu peux accueillir tes crevettes.'] : ok === 3 && !toxic ? [75, 'Bientôt', 'Il manque une seule condition.'] : [ok * 25, 'Pas encore', `${ok} condition${ok > 1 ? 's' : ''} sur 4 remplie${ok > 1 ? 's' : ''}.`];
  el.innerHTML = `<h2>${cfg.shrimps ? 'Suivi de la cuve' : 'Le cyclage'}</h2>
  <div class="feu px"><i style="--p:${feu[0]}%${feu[3] ? ';--f:#c9382b' : ''}"></i><div><b class="n">${feu[1]}</b><p>${feu[2]}</p></div></div>
  ${cfg.shrimps ? '' : `<ul class="cond px">${c.map(x => `<li><span class="tick ${x.ok ? 'on' : ''}">${x.ok ? '✓' : ''}</span><span>${x.n}</span><em>${x.d}</em></li>`).join('')}</ul>${ok === 4 ? '<div class="foot"><button class="gel green" data-do="crevettes">Accueillir mes crevettes</button></div>' : ''}${cycleCard()}`}
  ${sonde?.seen ? (l => `<h3>L'eau en direct</h3><div class="feu px"><i style="--p:${l ? Math.min(100, Math.max(6, (l.v - 15) / 15 * 100)) : 0}%${l && l.v > 27 || l && l.v < 21 ? ';--f:#c9382b' : ''}"></i><div><b class="n">${l ? deg(l.v) + ' °C' : 'Silence'}</b><p>${l ? `${verdict('temp', l.v)}, mesuré ${mins(l.t)}.` : `Dernière nouvelle ${mins(Date.parse(sonde.seen))}.`}</p></div></div>` )(live()) : ''}
  <h3>Ce que montre ta cuve</h3>${(m => m.length ? `<ul class="cond px">${m.map(([h, p, k]) => `<li><span>${h}<small class="muted">${p}</small></span>${k === 'frotter' ? '<button class="gel green" id="b-rub">Frotter</button>' : k ? `<button class="gel" data-do="${k}">${k === 'eau' ? 'Changer' : 'Complété'}</button>` : ''}</li>`).join('')}</ul>` : '<p>Rien de spécial pour le moment.</p>')(moods())}<p class="muted" style="margin-top:10px">La cuve suit tes notes. En vrai, les nitrites sont invisibles : seul un test les voit.</p><div class="foot"><button class="gel pale" id="b-moods">Voir toutes ses humeurs</button></div>
  <h3>Entretien</h3><ul class="cond px">${CARE.map(c => { const r = care(c.k), late = r.left <= 0; return `<li><span>${c.n}<small class="${late ? 'v-mid' : 'muted'}">${late ? 'À faire' : `Dans ${r.left} jour${r.left > 1 ? 's' : ''}`}${r.last ? `, dernier ${ago(r.last.t)}${par(r.last)}` : ''}</small></span><button class="gel ${late ? 'green' : 'pale'}" data-do="${c.k}">${c.b}</button></li>`; }).join('')}</ul>
  <h3>Dernières mesures</h3>
  <div class="vals">${Object.entries(P).map(([k, p]) => { const l = lastV(k); return `<button class="px" data-param="${k}" aria-pressed="${k === param}"><small>${p.n}</small><b class="n">${l ? fr(l.v) : '?'}</b><span class="st ${l ? 'v-' + tone(k, l.v) : 'muted'}">${l ? verdict(k, l.v) : 'à tester'}</span></button>`; }).join('')}</div>
  <div class="lcd px" id="lcd"></div><p class="muted" style="margin-top:12px">${P[param].why}</p>
  <h3>Photos</h3>${photos()}<div class="acts" style="margin-top:10px">${boss() ? '<button class="gel pale" data-do="plantes">Mes plantes</button>' : ''}<button class="gel pale" data-do="recap">Récap du mois</button></div>
  <h3>Journal</h3><div class="acts"><button class="gel green" data-do="test">Test</button><button class="gel" data-do="eau">Eau</button><button class="gel pale" data-do="note">Note</button></div>
  ${diary().length ? `<ul class="log px">${diary().slice(0, 60).map(entry).join('')}</ul><div class="foot"><button class="gel pale" data-do="copy">Copier mes mesures</button></div>` : '<p class="muted" style="margin-top:12px">Rien de noté pour le moment. Ton premier test apparaîtra ici.</p>'}
  <p class="muted" id="link" style="margin-top:16px"></p>`;
  el.scrollTop = y; chart(); foot();
}
function foot() { const e = $('#link'); if (e) e.textContent = link === 'ok' ? 'Tes données sont sauvegardées et te suivent sur tes appareils.' : link === 'wait' ? 'Connexion à ta sauvegarde…' : window.EbiCloud && !EbiCloud.mail ? 'Tes données restent sur cet appareil. Connecte ta sauvegarde dans les réglages pour ne rien perdre.' : 'Sauvegarde en ligne indisponible : les données restent sur cet appareil pour le moment.'; }
const label = e => e.kind === 'test' ? Object.entries(e.v || {}).filter(([k]) => P[k]).map(([k, v]) => `${P[k].s} ${fr(v)}`).join(' · ') : e.kind === 'eau' ? `Eau changée : ${fr(e.l)} L, ${fr(e.ml)} ml d'AquaSafe` : e.kind === 'niveau' ? 'Eau évaporée complétée' : e.kind === 'filtre' ? 'Mousse du filtre rincée' : e.kind === 'photo' ? 'Photo de la cuve' : e.kind === 'repas' ? 'Repas donné' : e.kind === 'mue' ? `Mue trouvée${name(e.who)}` : e.kind === 'naissance' ? `Naissance : environ ${+e.n || 0} bébés` : e.kind === 'perte' ? `Une crevette perdue${e.nom ? ' : ' + e.nom : ''}` : e.text;
const name = id => { const c = log.find(x => x.id === id); return c ? ' : ' + c.name : ''; };
const diary = () => log.filter(e => e.kind !== 'crev');
const par = e => e?.by ? ', par ' + esc(e.by) : '';
const entry = e => `<li><div><time>${nice(e.t)}${par(e)}</time>${esc(label(e))}</div>${e.lock ? '' : `<button class="x" data-del="${esc(e.id)}">${armed === e.id ? 'Confirmer' : 'Effacer'}</button>`}</li>`;
/* la courbe, dessinée point par point sur un petit écran */
function chart() {
  const s = $('#lcd'); if (!s) return; const p = P[param], on24 = param === 'temp' && hist.length > 1, d = on24 ? hist : series(param).reverse().slice(-40), C = 46, R = 17;
  const mid = on24 ? (Math.max(...d.map(x => x.v)) + Math.min(...d.map(x => x.v))) / 2 : 0, half = on24 ? Math.max(1.5, (Math.max(...d.map(x => x.v)) - Math.min(...d.map(x => x.v))) * .6) : 0;
  const hi = on24 ? mid + half : Math.max(p.good[1] * 1.5, .1, ...d.map(x => x.v * 1.1)), lo = on24 ? mid - half : p.min != null || param === 'gh' ? Math.min(p.good[0] * .85, ...d.map(x => x.v * .95)) : 0;
  const row = v => Math.round((R - 1) * (1 - Math.min(1, Math.max(0, (v - lo) / (hi - lo))))), t0 = d[0]?.t, t1 = d[d.length - 1]?.t, col = t => t1 === t0 ? C / 2 | 0 : 1 + Math.round((C - 3) * (t - t0) / (t1 - t0));
  const g = row(Math.min(p.good[1], hi)), b = row(p.good[0]), lit = new Set(), big = new Set();
  d.forEach((e, i) => { const x = col(e.t), y = row(e.v); if (!on24 || i === d.length - 1) big.add(x + ',' + y); if (i) { const q = d[i - 1], x0 = col(q.t), y0 = row(q.v), n = Math.max(Math.abs(x - x0), Math.abs(y - y0), 1); for (let k = 0; k <= n; k++) lit.add(Math.round(x0 + (x - x0) * k / n) + ',' + Math.round(y0 + (y - y0) * k / n)); } });
  const P4 = {off: '', ok: '', on: '', pt: ''}; for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const k = x + ',' + y, w = big.has(k) ? 'pt' : lit.has(k) ? 'on' : y >= g && y <= b ? 'ok' : 'off', q = w === 'pt' ? .56 : w === 'on' ? .42 : .3; P4[w] += `M${(x + .6 - q).toFixed(2)} ${y + .6}a${q} ${q} 0 1 0 ${q * 2} 0a${q} ${q} 0 1 0 ${-q * 2} 0`; }
  const l = d[d.length - 1];
  s.innerHTML = `<p>${p.n}${l ? ` : ${fr(l.v)} ${p.u}` : ''}</p><svg id="chart" viewBox="0 0 ${C + .2} ${R + .2}" role="img" aria-label="Évolution de ${p.n}, ${d.length} mesures"><path d="${P4.off}" fill="#34528f"/><path d="${P4.ok}" fill="#6fb0dd"/><path d="${P4.on}" fill="#f0e6cd"/><path d="${P4.pt}" fill="#fff"/></svg><div>${d.length ? `<span>${on24 ? mins(t0) : nice(t0)}</span><span>${on24 ? `${deg(Math.min(...d.map(x => x.v)))} à ${deg(Math.max(...d.map(x => x.v)))} °C` : `${fr(+lo.toPrecision(2))} à ${fr(+hi.toPrecision(2))}`}</span><span>${on24 ? 'maintenant' : d.length > 1 ? nice(t1) : ''}</span>` : '<span>Pas encore de mesure</span>'}</div><div style="color:#8fc3e6">Points clairs : la zone idéale</div>`;
}

/* ---------- carnet ---------- */
function carnet() {
  const t = team(), b = babies(), m = mealState(), done = QUESTS.filter(q => cfg.quests?.[q.id]).length, free = Math.max(0, cfg.shrimps - t.length);
  return `<h2>Carnet</h2><p>${cfg.shrimps ? `${cfg.shrimps} crevette${cfg.shrimps > 1 ? 's' : ''}${b ? ` et environ ${b} bébés` : ''}.` : "Ton équipe arrivera après le cyclage. En attendant, tu peux déjà gagner des tampons."}</p>
  ${cfg.shrimps ? `<h3>Repas</h3><div class="feu px" style="margin-top:0"><i style="--p:${Math.min(100, m.w * 34)}%"></i><div style="flex:1"><b class="n">${m.d > 90 ? 'Aucun repas noté' : `Nourries ${ago(meals()[0].t)}`}</b><p>${m.w} repas en 7 jours, 2 ou 3 suffisent.</p></div></div><button class="gel green" data-do="repas">Noter un repas</button>
  <h3>Événements</h3><div class="acts"><button class="gel" data-do="mue">Mue trouvée</button><button class="gel" data-do="naissance">Naissance</button><button class="gel pale" data-do="perte">Perte</button></div>` : ''}
  ${snailCard()}
  <h3>L'équipe</h3><div class="team">${t.map(e => { const mu = log.filter(x => x.kind === 'mue' && x.who === e.id).length; return `<button class="px" data-crev="${esc(e.id)}">${bug(tint(e.color))}<span><b>${esc(e.name)}</b><small>${since(e.t) < 1 ? "Arrivée aujourd'hui" : `Là depuis ${since(e.t)} j`}<br>${mu} mue${mu > 1 ? 's' : ''}</small></span></button>`; }).join('')}<button class="px void" data-do="${cfg.shrimps ? 'fiche' : 'crevettes'}">${bug('#cdbf9e')}<span><b>${cfg.shrimps ? 'Nouvelle fiche' : '???'}</b><small>${cfg.shrimps ? (free ? `${free} sans nom` : 'Ajouter') : 'Après le cyclage'}</small></span></button></div>
  ${[['Tampons', QUESTS.filter(q => !q.secret)], ['Secrets', QUESTS.filter(q => q.secret)]].map(([t, l], i) => `<h3 ${i ? '' : 'id="q"'}>${t} : ${l.filter(q => cfg.quests?.[q.id]).length} sur ${l.length}</h3>${i ? '<p class="muted" style="margin-bottom:12px">Fouille le salon, et reviens à des heures étranges. Touche un « ? » pour un indice.</p>' : ''}<div class="book px">${l.map(q => cfg.quests?.[q.id] ? `<button data-stamp="${q.id}">${inked(q)}</button>` : `<button class="no" data-stamp="${q.id}">${q.secret ? '?' : q.n}</button>`).join('')}</div>`).join('')}
  <h3>Niveaux : ${FAM.reduce((a, f) => a + (cfg.tiers?.[f.id]?.length || 0), 0)} sur ${FAM.length * 3}</h3><p class="muted" style="margin-bottom:12px">Bronze, argent, or : ces tampons montent en niveau avec le temps.</p>
  <div class="lvls px">${FAM.map(f => { const t = cfg.tiers?.[f.id] || [], v = f.v(), l = t.length, goal = f.g[Math.min(l, 2)], base = l && l < 3 ? f.g[l - 1] : 0; return `<button data-fam="${f.id}"><span class="mini">${l ? metal(f, l - 1) : '<span class="no"></span>'}</span><span><b>${f.n}</b><small>${l === 3 ? `${v} ${f.u}` : `${v} sur ${goal} ${f.u}`}</small><i class="lv" style="--w:${l === 3 ? 100 : Math.max(3, Math.min(100, (v - base) / (goal - base) * 100))}%;--c:${LV[Math.min(l, 2)][1]}"></i></span></button>`; }).join('')}</div>`;
}

/* ---------- photos ---------- une par semaine, réduites avant l'envoi */
let assets = null, busy = false, before = null, cut = 50;
const blob = e => window.EbiCloud ? EbiCloud.url(e.asset) : '/_blob/' + encodeURIComponent(e.asset), shots = () => log.filter(e => e.kind === 'photo' && e.asset);
function photos() {
  const s = shots(), add = assets ? `<button class="gel green" id="b-photo" ${busy ? 'disabled' : ''}>${busy ? 'Envoi…' : 'Ajouter une photo'}</button>` : `<p class="muted">${window.EbiCloud && !EbiCloud.mail ? 'Connecte ta sauvegarde dans les réglages pour ajouter des photos.' : 'Les photos sont indisponibles pour le moment. Rouvre Ebi avec une connexion.'}</p>`;
  if (!s.length) return `<p class="muted" style="margin-bottom:10px">Une photo par semaine, toujours du même endroit, et tu verras tes plantes avancer.</p>${add}`;
  const a = s.find(e => e.id === before) || s[s.length - 1], z = s[0];
  const n = since(z.t), d = midnight(z.t) - midnight(a.t);
  return (a !== z ? `<div class="cmp" style="--x:${cut}%"><img src="${blob(z)}" alt="Après, ${nice(z.t)}"><img src="${blob(a)}" alt="Avant, ${nice(a.t)}"><i></i><span>${nice(a.t)}</span><span>${nice(z.t)}</span><input type="range" id="r-cmp" min="0" max="100" value="${cut}" aria-label="Glisser entre avant et après"></div><p class="muted" style="margin:6px 0 10px">Glisse sur l'image : ${Math.round(d / DAY)} jour${Math.round(d / DAY) > 1 ? 's' : ''} d'écart.</p>` : '')
    + `<div class="strip">${s.map(e => `<button data-photo="${esc(e.id)}" aria-label="Photo du ${nice(e.t)}"><img src="${blob(e)}" alt="" loading="lazy"><small>Jour ${Math.max(1, Math.round((midnight(e.t) - midnight(local(cfg.start))) / DAY) + 1)}</small></button>`).join('')}</div>${s.length > 1 ? '<button class="gel" data-do="film" style="margin-bottom:8px">Voir le film</button>' : ''}${n >= 7 ? '<p class="muted" style="margin:8px 0">Ta dernière photo a plus d\'une semaine.</p>' : ''}${add}`;
}
async function shrink(file) {
  const url = URL.createObjectURL(file), im = new Image();
  try {
    await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
    const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error()), 'image/jpeg', .84));
  } finally { URL.revokeObjectURL(url); }
}
$('#f-photo').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !assets || busy) return;
  let pic = null; try { pic = await shrink(f); } catch { toast("Cette image ne s'ouvre pas, essaie une autre photo"); }
  const who = picFor; picFor = null; if (pic) who ? portrait(pic) : sendPhoto(pic);
});
$('#panel').addEventListener('input', e => { if (e.target.id === 'r-cmp') { cut = +e.target.value; e.target.parentElement.style.setProperty('--x', cut + '%'); } });
function showPhoto(id) {
  const e = shots().find(x => x.id === id); if (!e) return; const s = shots();
  open(`<h2>${nice(e.t)}</h2><img src="${blob(e)}" alt="Photo de la cuve" style="display:block;width:100%;max-height:52vh;object-fit:contain;border-radius:16px;margin-top:12px">
  <div class="foot">${s.length > 1 && e !== s[0] ? `<button type="button" class="gel green" data-before="${esc(id)}">Comparer</button>` : ''}<button type="button" class="gel pale" data-rmphoto="${esc(id)}">Supprimer</button></div>`);
}
async function connectSample() { try { sample = await window.claude?.use?.('sample') || null; } catch { sample = null; } if ($('#chat') && dlg.open && !chat.length) chatView(); }
async function connectAssets() { try { assets = await HOST()?.use?.('assets') || null; } catch { assets = null; } panel(); }

/* ---------- fenêtres ---------- */
const dlg = $('#dlg'), form = $('#dform'); let draft = null;
/* équipe, notifications et sauvegarde, en bas des réglages */
const cloudZone = () => {
  const C = EbiCloud, t = C.team, H = (h, p) => `<h3 style="margin-top:24px">${h}</h3><p class="muted" style="margin-top:8px">${p}</p>`, B = (id, txt, c = '') => `<div class="foot"><button type="button" class="gel ${c}" id="${id}">${txt}</button></div>`;
  if (!C.on) return H('Ma sauvegarde', 'Garde ton carnet et tes photos en sécurité, sur tous tes appareils.') + B('cl-open', 'Connecter ma sauvegarde') + H('On t\'a invité ?', 'Entre le code reçu pour t\'occuper de la même cuve.') + B('cl-join', 'Rejoindre un aquarium', 'pale');
  const list = t.length > 1 ? `<ul class="cond px" style="margin-top:12px">${t.map(m => `<li><span>${esc(m.name)}<small class="muted">${m.me ? 'Toi' : m.boss ? 'Propriétaire de la cuve' : 'Coéquipier'}</small></span>${!C.mate && !m.me ? `<button type="button" class="gel pale" id="cl-rm-${esc(m.id)}">Retirer</button>` : ''}</li>`).join('')}</ul>` : '';
  const boss = t.find(m => m.boss)?.name || 'quelqu\'un';
  return `<div id="cl-push"></div>` + (C.mate ? H('Aquarium partagé', `Tu t'occupes de la cuve de ${esc(boss)}. Ses réglages restent à son nom.`) + list + B('cl-quit', 'Quitter cet aquarium', 'pale')
    : `<div id="th-zone">${thZone()}</div>` + H('À plusieurs', t.length > 1 ? 'Vous vous occupez de la même cuve.' : 'Invite la personne qui vit avec toi : vous verrez la même cuve et le même carnet.') + list + B('cl-inv', 'Inviter quelqu\'un') + H('Ma sauvegarde', 'Connecté avec ' + esc(C.mail)) + B('cl-out', 'Se déconnecter', 'pale'));
};
async function pushZone() {
  const s = await EbiCloud.push.state(), z = $('#cl-push'); if (!z) return; const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  z.innerHTML = `<h3 style="margin-top:24px">Notifications</h3><p class="muted" style="margin-top:8px">${s === 'oui' ? `Un rappel vers 18 h s'il y a quelque chose à faire${EbiCloud.team.length > 1 ? ', et un mot quand l\'autre note quelque chose' : ''}.` : s === 'bloqué' ? 'Elles sont bloquées. Autorise Ebi dans les réglages de ton téléphone, puis Notifications.' : s === 'non' ? (ios ? 'Ajoute d\'abord Ebi à ton écran d\'accueil, puis ouvre-la de là.' : 'Ce navigateur ne sait pas recevoir de notifications.') : 'Reçois un rappel quand la cuve a besoin de toi, avec une pastille sur l\'icône.'}</p>${s === 'à activer' ? '<div class="foot"><button type="button" class="gel green" id="cl-bell">Activer les notifications</button></div>' : s === 'oui' ? '<div class="foot"><button type="button" class="gel pale" id="cl-mute">Couper les notifications</button></div>' : ''}`;
}
/* le thermomètre : le relier, le suivre, le retirer */
const MANUEL = 'https://kozmicartfactory.github.io/EBI/thermometre/';
const thZone = () => { const l = live(), B = (id, txt, c = '') => `<button type="button" class="gel ${c}" id="${id}">${txt}</button>`; return `<h3 style="margin-top:24px">Thermomètre</h3><p class="muted" style="margin-top:8px">${l ? `Branché : ${deg(l.v)} °C, mesuré ${mins(l.t)}.` : sonde?.seen ? `Muet. Dernière nouvelle ${mins(Date.parse(sonde.seen))}.` : sonde ? "J'attends sa première mesure." : 'Relie le thermomètre que tu fabriques : tu verras la température en direct.'}</p><div class="foot">${sonde ? B('cl-th-new', 'Nouveau code', 'pale') + B('cl-th-rm', 'Retirer', 'pale') : B('cl-th-new', 'Créer son code')}</div><p style="margin-top:10px"><a href="${MANUEL}" target="_blank" rel="noopener">Voir le manuel de fabrication</a></p>`; };
const thView = code => open(`<h2>Le code du thermomètre</h2><div class="px" style="margin:14px 3px;padding:18px 6px;text-align:center;font:400 34px/1 var(--px);letter-spacing:.03em" id="th-code">${code.match(/.{4}/g).join('-')}</div><ol class="steps" style="margin:0;padding-left:1.3em"><li>Copie ce code : il n'est affiché qu'une fois.</li><li>Dans Réglages, Wi-Fi, choisis <b>Ebi-Thermo</b>. Une page s'ouvre.</li><li>Choisis le Wi-Fi de la maison, écris son mot de passe et colle le code.</li><li>Reviens ici : la température arrive en une ou deux minutes.</li></ol><p id="th-wait" role="status" style="min-height:1.4em;margin-top:10px;font-weight:600">En attente de la première mesure…</p><div class="foot"><button type="button" class="gel green" id="cl-th-copy">Copier le code</button></div>`);
let thFrom = 0;
function thLive() { const w = $('#th-wait'), z = $('#th-zone'); if (w && sonde?.seen && Date.parse(sonde.seen) > thFrom) w.textContent = sonde.mute ? 'La carte est en ligne, mais ne trouve pas la sonde. Vérifie les trois fils.' : `Ça marche ! L'eau est à ${deg(sonde.c)} °C.`; if (z) z.innerHTML = thZone(); }
const teamView = (mode, code = '') => {
  const me = EbiCloud.team.find(m => m.me)?.name || '';
  if (mode === 'inv') return open(`<h2>Inviter quelqu'un</h2><p>Je prépare un code pour une seule personne, valable 7 jours.</p><label class="f one" for="cl-n"><span>Ton prénom, pour signer tes notes</span><input id="cl-n" maxlength="20" autocomplete="given-name" value="${esc(me)}"></label><p id="cl-msg" role="status" style="min-height:1.4em;font-weight:600"></p><div class="foot"><button type="button" class="gel green" id="cl-mk">Créer le code</button></div>`);
  if (mode === 'code') return open(`<h2>Ton code</h2><div class="px" style="margin:14px 3px;padding:18px 10px;text-align:center;font:400 46px/1 var(--px);letter-spacing:.06em" id="cl-code">${esc(code)}</div><ol class="steps" style="margin:0;padding-left:1.3em"><li>Envoie le message à la personne.</li><li>Elle ouvre le lien et ajoute Ebi à son écran d'accueil.</li><li>Elle ouvre Ebi et entre ce code.</li></ol><div class="foot" style="margin-top:12px"><button type="button" class="gel green" id="cl-send">Envoyer l'invitation</button></div><p class="muted">Ce code sert une seule fois. Si tu en crées un autre, celui-ci ne marchera plus.</p>`);
  const need = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  open(`<h2>Rejoindre un aquarium</h2>${need ? `<p><b>D'abord, installe Ebi :</b> touche Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite Ebi depuis ton écran d'accueil et entre le code là-bas.</p>${code ? `<div class="px" style="margin:12px 3px;padding:14px 10px;text-align:center;font:400 42px/1 var(--px)">${esc(code)}</div>` : ''}<p class="muted">Si tu l'entres ici, Ebi restera dans Safari, et le code ne marchera plus sur l'écran d'accueil.</p>` : '<p>Entre le code reçu et ton prénom. Pas besoin de mot de passe.</p>'}<label class="f one" for="cl-c"><span>Le code</span><input id="cl-c" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${need ? '' : esc(code)}"></label><label class="f one" for="cl-n"><span>Ton prénom</span><input id="cl-n" maxlength="20" autocomplete="given-name"></label><p id="cl-msg" role="status" style="min-height:1.4em;font-weight:600"></p><div class="foot"><button type="button" class="gel ${need ? 'pale' : 'green'}" id="cl-enter">${need ? 'Entrer le code ici quand même' : 'Rejoindre'}</button></div>`);
};
const forget = () => { for (const k of ['cfg', 'log', 'pend', 'run']) localStorage.removeItem('mue.' + k); location.replace(location.pathname); };
addEventListener('ebi:parti', () => { EbiCloud.logout().then(forget); });
async function teamDo(b) {
  const say = t => { const e = $('#cl-msg'); if (e) e.textContent = t; }, sure = () => { if (b.textContent === 'Confirmer') return true; b.textContent = 'Confirmer'; return false; }, name = $('#cl-n')?.value.trim() || '';
  if (b.id === 'cl-inv') return teamView('inv'); if (b.id === 'cl-join') return teamView('join');
  if (b.id === 'cl-mk') { if (!name) return say('Écris ton prénom.'); b.disabled = true; say('Un instant…'); const r = await EbiCloud.invite(name); b.disabled = false; if (r.bad) return say(r.bad); EbiCloud.refresh(); return teamView('code', r.data.slice(0, 4) + '-' + r.data.slice(4)); }
  if (b.id === 'cl-send') { const c = $('#cl-code').textContent, text = `Viens t'occuper de l'aquarium avec moi ! Ouvre ce lien dans Safari, ajoute Ebi à ton écran d'accueil, puis entre le code ${c} dans Ebi.`, url = location.origin + location.pathname + '#code=' + c; try { if (navigator.share) await navigator.share({title: 'Ebi', text, url}); else { await navigator.clipboard.writeText(text + ' ' + url); toast('Invitation copiée'); } } catch {} return; }
  if (b.id === 'cl-enter') { const c = $('#cl-c').value.replace(/[^a-z0-9]/gi, ''); if (c.length !== 8) return say('Le code fait 8 caractères.'); if (!name) return say('Écris ton prénom.'); if (diary().length && !sure()) return say('Les notes déjà prises sur ce téléphone seront remplacées par celles de la cuve partagée. Touche Confirmer.'); b.disabled = true; say('Un instant…'); const r = await EbiCloud.join(c, name); b.disabled = false; if (r.bad) return say(r.bad); say('Bienvenue dans l\'équipe !'); return setTimeout(forget, 700); }
  if (b.id.startsWith('cl-rm-')) { if (!sure()) return; const r = await EbiCloud.remove(b.id.slice(6)); toast(r.bad || 'Retiré de l\'équipe'); $('#cl-zone').innerHTML = cloudZone(); return pushZone(); }
  if (b.id === 'cl-quit') { if (!sure()) return; const me = EbiCloud.team.find(m => m.me), r = await EbiCloud.remove(me.id); if (r.bad) return toast(r.bad); await EbiCloud.logout(); return forget(); }
  if (b.id === 'cl-th-new') { if (sonde?.seen && !sure()) return; b.disabled = true; thFrom = Date.now(); const r = await EbiCloud.probe.pair(); b.disabled = false; return r.bad ? toast(r.bad) : thView(r.data); }
  if (b.id === 'cl-th-rm') { if (!sure()) return; const r = await EbiCloud.probe.forget(); return toast(r.bad || 'Thermomètre retiré'); }
  if (b.id === 'cl-th-copy') { try { await navigator.clipboard.writeText($('#th-code').textContent); toast('Code copié'); } catch { toast('Garde le doigt appuyé sur le code pour le copier'); } return; }
  if (b.id === 'cl-bell') { b.disabled = true; const r = await EbiCloud.push.on(); toast(r.bad || 'Notifications activées'); return pushZone(); }
  if (b.id === 'cl-mute') { await EbiCloud.push.off(); toast('Notifications coupées'); return pushZone(); }
}
/* connexion à la sauvegarde en ligne */
const cloudView = (mode = 'in', mail = '', msg = '') => {
  const T = {in: ['Ma sauvegarde', 'Se connecter'], up: ['Créer mon compte', 'Créer le compte'], lost: ['Mot de passe oublié', 'Recevoir le lien'], neuf: ['Nouveau mot de passe', 'Enregistrer']}[mode];
  open(`<h2>${T[0]}</h2><p>${mode === 'in' ? 'Connecte-toi pour retrouver ton carnet et tes photos.' : mode === 'up' ? 'Choisis un mot de passe rien que pour Ebi, de 8 caractères ou plus. Ton iPhone peut en proposer un et le retenir.' : mode === 'lost' ? 'Je t\'envoie un lien pour en choisir un autre.' : 'Choisis-en un nouveau, de 8 caractères ou plus.'}</p>${mode === 'neuf' ? '' : `<label class="f one" for="cl-m"><span>Ton e-mail</span><input id="cl-m" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="off" value="${esc(mail)}"></label>`}${mode === 'lost' ? '' : `<label class="f one" for="cl-p"><span>Mot de passe</span><input id="cl-p" type="password" name="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}"></label>`}<p id="cl-msg" role="status" style="min-height:1.4em;font-weight:600">${esc(msg)}</p><div class="foot"><button type="button" class="gel green" id="cl-go" data-m="${mode}">${T[1]}</button></div>${mode === 'in' ? '<div class="foot"><button type="button" class="gel pale" id="cl-up">Créer un compte</button><button type="button" class="gel pale" id="cl-lost">Oublié ?</button></div>' : mode === 'neuf' ? '' : '<div class="foot"><button type="button" class="gel pale" id="cl-in">J\'ai déjà un compte</button></div>'}`);
};
async function cloudDo(b) {
  if (/^cl-(inv|join|mk|send|enter|rm-.*|quit|bell|mute|th-.*)$/.test(b.id)) return teamDo(b);
  const mail = $('#cl-m')?.value.trim() || '', pass = $('#cl-p')?.value || '', say = t => { const e = $('#cl-msg'); if (e) e.textContent = t; };
  if (b.id === 'cl-open' || b.id === 'cl-in') return cloudView('in', mail);
  if (b.id === 'cl-up' || b.id === 'cl-lost') return cloudView(b.id.slice(3), mail);
  if (b.id === 'cl-out') { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } if (Object.keys(pend).length) return toast('Attends la fin de la sauvegarde, puis réessaie'); const r = await EbiCloud.logout(); if (r.bad) return toast(r.bad); return forget(); }
  const m = b.dataset.m; if (m !== 'neuf' && !/^\S+@\S+\.\S+$/.test(mail)) return say('Écris ton adresse e-mail.'); if (m !== 'lost' && pass.length < 8) return say(m === 'in' ? 'Écris ton mot de passe.' : 'Il faut au moins 8 caractères.');
  b.disabled = true; say('Un instant…'); const r = await (m === 'in' ? EbiCloud.login(mail, pass) : m === 'up' ? EbiCloud.signup(mail, pass) : m === 'lost' ? EbiCloud.forgot(mail) : EbiCloud.password(pass)); b.disabled = false;
  if (r.bad) return say(r.bad);
  if (m === 'up' && !r.data?.session) return cloudView('in', mail, 'Ouvre le lien reçu par e-mail, puis reviens te connecter ici.');
  if (m === 'lost') return say('Si cette adresse a un compte, le lien arrive par e-mail.');
  say('Connecté !'); setTimeout(() => location.reload(), 500);
}
addEventListener('ebi:motdepasse', () => cloudView('neuf'));
let touch = false; addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; }, true); addEventListener('keydown', () => { touch = false; }, true);
dlg.tabIndex = -1;
const open = html => { camStop(); form.innerHTML = `<button class="gel pale close" value="x">Fermer</button>${html}`; if (!dlg.open) { dispatchEvent(new Event('ebi:panneau')); dlg.showModal(); if (touch) dlg.focus({preventScroll: true}); SFX.pick(); } dlg.scrollTop = 0; };
const toast = (m, ms = 2600) => {
  const t = $('#toast'); t.textContent = m; if (undo && Date.now() - undo.at < 400) { const id = undo.id, b = document.createElement('button'); b.type = 'button'; b.textContent = 'Annuler'; b.onclick = () => { if (log.some(x => x.id === id)) drop(id); SFX.pick(); toast('Annulé, rien n\'est noté'); }; t.append(b); ms = 8000; } undo = null;
  t.classList.add('on'); clearTimeout(toast.k); toast.k = setTimeout(() => t.classList.remove('on'), ms); };
const when = id => `<label class="f" for="${id}"><span>Autre jour ?</span><input type="date" id="${id}" max="${iso(Date.now())}" min="${cfg.start}"></label>`;
const stamp = id => { const v = $('#' + id)?.value; return v && v !== iso(Date.now()) ? local(v) : Date.now(); };
const DO = {
  test() {
    draft = {}; open(`<h2>Noter un test</h2><p class="muted">Touche ce que tu lis sur ton test. Laisse vide ce que tu n'as pas mesuré.</p><button type="button" class="gel" data-do="guide1" style="margin-top:12px">Guide-moi pas à pas</button>
    ${Object.entries(P).map(([k, p]) => `<div class="p"><div class="t"><b>${p.n}${p.s !== p.n && !p.n.includes(p.s) && k !== 'temp' ? ' ' + p.s : ''}${p.u ? ` <span class="muted">${p.u}</span>` : ''}</b><span id="vd-${k}" class="muted"></span></div><div class="pick" data-k="${k}">${p.pick.map(v => `<button type="button" class="px" data-v="${v}" aria-pressed="false">${fr(v)}</button>`).join('')}<input id="in-${k}" inputmode="decimal" placeholder="Autre" aria-label="${p.n}, autre valeur" autocomplete="off"></div>${COLORK.includes(k) ? `<button type="button" class="x" data-colork="${k}" data-from="test">Lire la couleur en photo</button>` : ''}</div>`).join('')}
    ${when('d-test')}<div class="foot"><button type="button" class="gel green" id="ok-test" disabled>Enregistrer</button></div>`);
  },
  eau() {
    open(`<h2>Changer l'eau</h2><p class="muted">Pour tes ${fr(cfg.liters)} L d'eau réelle.</p><label for="r-eau">Quantité à changer</label><input type="range" id="r-eau" min="1" max="5" step=".5" value="2">
    <div class="big"><div class="px"><b class="n" id="o-l"></b><span id="o-p"></span></div><div class="px"><b class="n" id="o-ml"></b>d'AquaSafe</div></div><p id="o-w" style="margin-bottom:12px" aria-live="polite"></p>
    <ol style="padding-left:20px;margin:0"><li>Débranche la pompe et le chauffage : hors de l'eau, il peut casser.</li><li>Siphonne doucement, sans remuer le sol.</li><li>Prépare l'eau neuve à ${fr(cfg.heat)} °C avec l'AquaSafe.</li><li>Verse lentement, puis rebranche tout.</li></ol>
    ${when('d-eau')}<div class="foot"><button type="button" class="gel green" id="ok-eau">C'est fait</button></div>`); eauUp();
  },
  photo() { picFor = null; if (!assets) { if (dlg.open) dlg.close(); return toast('Photos indisponibles pour le moment'); } if (busy) return; if (window.EBI_WEB && navigator.mediaDevices?.getUserMedia) return camView(); if (dlg.open) dlg.close(); $('#f-photo').click(); },
  quetes() { if (dlg.open) dlg.close(); go('carnet', () => $('#q')?.scrollIntoView()); },
  repas() {
    if (!cfg.shrimps) return open('<h2>Repas</h2><p>Pas encore de crevettes à nourrir. Pendant le cyclage, une toute petite pincée de nourriture tous les 2 ou 3 jours suffit aux bactéries.</p>');
    const m = mealState(), no = poison();
    if (!m.much && !no) return quick('repas', 'Bon appétit !');
    open(`<h2>Attends un peu</h2><p class="warn">${no ? "NH₄ ou NO₂ n'est pas à zéro. Nourrir aggraverait la pollution : change plutôt de l'eau." : m.d < 1 ? "Tu les as déjà nourries aujourd'hui." : `Déjà ${m.w} repas en 7 jours. Elles broutent aussi le biofilm du bois et du sol.`}</p><div class="foot"><button type="button" class="gel pale" id="ok-repas">Noter quand même</button></div>`);
  },
  fiche(id) {
    const e = team().find(x => x.id === id), pool = ['Mochi', 'Yuzu', 'Nori', 'Tofu', 'Sora', 'Miso', 'Ume', 'Kiko', 'Hana', 'Panko', 'Soba', 'Wasabi'].filter(n => !team().some(x => x.name === n));
    draft = {id: e?.id, color: e?.color || 'rouge'};
    open(`<h2>${e ? esc(e.name) : 'Nouvelle crevette'}</h2><div style="width:120px;margin:4px auto" id="pv">${bug(tint(draft.color))}</div><label class="f one" for="c-name"><span>Son nom</span><input id="c-name" maxlength="18" autocomplete="off" value="${esc(e ? e.name : pool[Math.random() * pool.length | 0] || '')}"></label>
    <p style="margin-top:12px">Sa couleur</p><div class="swatch">${Object.entries(COLORS).map(([k, c]) => `<button type="button" data-color="${k}" style="background:${c}" aria-label="${k}" aria-pressed="${k === draft.color}"></button>`).join('')}</div>
    <div class="foot"><button type="button" class="gel green" id="ok-fiche">Enregistrer</button></div>${e ? `<div class="foot"><button type="button" class="gel" id="mue-fiche">Elle a mué</button><button type="button" class="gel pale" id="rm-fiche">Effacer la fiche</button></div>` : ''}`);
  },
  mue() { const t = team(); if (!t.length) return quick('mue', 'Mue notée. Laisse-la dans la cuve !'); open(`<h2>Qui a mué ?</h2><p class="muted">Laisse la carapace dans la cuve : elles la mangent pour son calcium.</p><label class="f" for="m-who"><span>Crevette</span><select id="m-who"><option value="">Je ne sais pas</option>${t.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('')}</select></label><div class="foot"><button type="button" class="gel green" id="ok-mue">Noter la mue</button></div>`); },
  naissance() { open(`<h2>Des bébés !</h2><p>Ils sont minuscules, déjà formés comme les adultes. Ne siphonne pas près d'eux et garde bien la mousse bleue devant la grille.</p><label class="f" for="n-bb"><span>Combien, environ ?</span><input type="number" inputmode="numeric" id="n-bb" min="1" max="60" value="15"></label><div class="foot"><button type="button" class="gel green" id="ok-bb">Noter la naissance</button></div>`); },
  perte() { open(`<h2>Une crevette en moins</h2><p>Ça arrive, même aux habitués. Retire-la vite, puis teste NH₄ et NO₂. Si plusieurs meurent en peu de temps, change 2 L d'eau.</p>${team().length ? `<label class="f" for="p-who"><span>Laquelle ?</span><select id="p-who"><option value="">Une sans nom</option>${team().map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('')}</select></label>` : ''}<div class="foot"><button type="button" class="gel" id="ok-perte">Noter</button><button type="button" class="gel green" data-do="test">Tester l'eau</button></div>`); },
  cloche() {
    const l = todos();
    open(`<h2>À faire</h2>${l.length ? `<ul class="cond px" style="margin-top:12px">${l.map(x => `<li><span><b${x.bad ? ' class="v-bad"' : ''}>${x.n}</b><small class="muted">${x.p}</small></span><button type="button" class="gel ${x.bad ? 'red' : ''}" data-do="${x.k}">${{test: 'Tester', eau: 'Changer', niveau: 'Complété', filtre: 'Rincée', repas: 'Nourrir', photo: 'Photo', vacances: 'Voir', reserves: 'Voir'}[x.k]}</button></li>`).join('')}</ul>` : "<p>Rien en attente. Ebi t'appellera ici quand il y aura quelque chose à faire.</p>"}`);
  },
  ask() { chatView(); },
  niveau() { quick('niveau', 'Niveau complété'); },
  filtre() { quick('filtre', 'Rinçage noté'); },
  note() { open(`<h2>Ajouter une note</h2><p class="muted">Une nouvelle feuille, une mue trouvée, une naissance…</p><label class="f" style="grid-template-columns:1fr" for="t-note"><span>Ta note</span><input id="t-note" maxlength="240" autocomplete="off"></label>${when('d-note')}<div class="foot"><button type="button" class="gel green" id="ok-note">Enregistrer</button></div>`); },
  crevettes() {
    const ok = conds().every(x => x.ok);
    open(`<h2>Accueillir les crevettes</h2>${ok ? '' : `<p class="warn"><b>La cuve n'est pas prête.</b> Regarde les conditions dans Suivi avant d'en acheter.</p>`}
    <ol style="padding-left:20px;margin:8px 0"><li>Éteins la lampe.</li><li>Pose le sachet fermé 15 minutes dans la cuve.</li><li>Verse crevettes et eau dans un petit récipient.</li><li>Ajoute l'eau de ta cuve au goutte-à-goutte, pendant 1 à 2 heures.</li><li>Transfère-les à l'épuisette, sans l'eau du magasin.</li><li>Ne nourris pas le premier jour.</li></ol>
    <label class="f" for="n-crev"><span>Combien ?</span><input id="n-crev" type="number" inputmode="numeric" min="0" max="60" value="${cfg.shrimps || 8}"></label><div class="foot"><button type="button" class="gel pale" id="ok-crev">Déjà dedans</button><button type="button" class="gel green" data-do="jour">Pas à pas</button></div><div class="foot" style="margin-top:9px"><button type="button" class="gel pale" data-do="prep">Ma liste d'avant</button></div>`);
  },
  set() {
    const mate = !!window.EbiCloud?.mate; if (mate) setTimeout(() => form.querySelectorAll('.place,[for=s-start],[for=s-on],[for=s-hours],[for=s-heat],[for=s-l],[for=s-plant],[for=s-esc],[for=s-c0],[for=s-c1],[for=s-c2]').forEach(x => { x.style.display = 'none'; }), 0);
    const hours = Array.from({length: 24}, (_, i) => `<option value="${i}" ${i === cfg.on ? 'selected' : ''}>${i} h</option>`).join('');
    open(`<h2>Réglages</h2>${mate ? '' : '<p style="margin-top:8px">Décor</p>'}<div class="place">${[['salon', 'Mon salon'], ['ilot', "L'îlot"]].map(([k, n]) => `<button type="button" class="gel ${cfg.place === k ? '' : 'pale'}" data-place="${k}" aria-pressed="${cfg.place === k}">${n}</button>`).join('')}</div><label class="f" for="s-start"><span>Mise en eau</span><input type="date" id="s-start" value="${esc(cfg.start)}" max="${iso(Date.now())}"></label>
    <label class="f" for="s-on"><span>La lampe s'allume à</span><select id="s-on">${hours}</select></label>
    <label class="f" for="s-hours"><span>Durée d'éclairage (h)</span><input type="number" id="s-hours" min="1" max="12" value="${+cfg.hours}"></label>
    <label class="f" for="s-heat"><span>Chauffage réglé sur (°C)</span><input type="number" id="s-heat" min="18" max="28" step=".5" value="${+cfg.heat}"></label>
    <label class="f" for="s-l"><span>Eau réelle (L)</span><input type="number" id="s-l" min="3" max="12" step=".5" value="${+cfg.liters}"></label>
    <label class="f" for="s-plant"><span>Plante de fond</span><select id="s-plant">${[['inconnue', 'Je ne sais pas'], ['anubias', 'Anubias'], ['echinodorus', 'Echinodorus']].map(([v, n]) => `<option value="${v}" ${v === cfg.plant ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="f" for="s-crev"><span>Crevettes dans la cuve</span><input type="number" id="s-crev" min="0" max="60" value="${+cfg.shrimps}"></label>
    <label class="f" for="s-esc"><span>Escargot<small class="muted" style="display:block">Vide s'il n'y en a pas</small></span><input id="s-esc" maxlength="16" autocomplete="off" value="${esc(cfg.snail || '')}"></label>
    ${cfg.names.map(n => OLD[n] || n).map((n, i) => `<label class="f" for="s-c${i}"><span>${['Chat blanc et noir', 'Chat tigré', 'Chat roux'][i]}</span><input id="s-c${i}" maxlength="16" autocomplete="off" value="${esc(n)}"></label>`).join('')}
    ${[['s-cats', 'Chats dans le décor', cfg.cats, [['1', 'Oui'], ['', 'Non']]], ['s-sound', 'Sons', cfg.sound, [['1', 'Activés'], ['', 'Coupés']]], ['s-sky', 'Ciel', cfg.sky, [['heure', "À l'heure réelle"], ['jour', 'Toujours le jour']]], ['s-look', 'Image', cfg.look, LOOKS]].map(([id, n, v, o]) => `<label class="f" for="${id}"><span>${n}</span><select id="${id}">${o.map(([k, t]) => `<option value="${k}" ${k === (v === true ? '1' : v || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}
    <div class="foot"><button type="button" class="gel green" id="ok-set">Enregistrer</button></div><div id="cl-zone">${window.EbiCloud ? cloudZone() : ''}</div>`); if (window.EbiCloud?.on) pushZone();
  },
  async copy() {
    const txt = `Ebi, jour ${day()}\n` + diary().map(e => `${iso(e.t)} : ${label(e)}`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('Mesures copiées'); } catch { toast('Copie refusée par le navigateur'); }
  }
};
async function copyTxt(t) { try { await navigator.clipboard.writeText(t); toast('Fiche copiée, colle-la dans un message', 3200); } catch { $('#sit')?.select(); toast('Sélectionne le texte et copie-le'); } }
function quick(kind, m) { if (dlg.open) dlg.close(); save({id: uid(), kind, t: Date.now()}); toast(m); SFX.save(); try { Scene3D.cheer(); } catch {} }
function eauUp() { const l = +$('#r-eau').value; $('#o-l').textContent = fr(l) + ' L'; $('#o-p').textContent = `soit ${Math.round(l / cfg.liters * 100)} % de l'eau`; $('#o-ml').textContent = fr(l / 2) + ' ml';
  const w = $('#o-w'), much = l > 3; w.className = much ? 'warn' : 'muted';
  w.textContent = much ? "C'est beaucoup d'un coup : température, pH et dureté risquent de varier brutalement. Reste plutôt à 2 ou 3 L." : cfg.shrimps ? "Jamais toute l'eau : 1 à 2 L par semaine suffisent, 2 à 3 L si NH₄ ou NO₂ remonte." : "Jamais toute l'eau : 2 L par semaine suffisent pendant le cyclage."; }
function mark(k, v) {
  if (v == null) delete draft[k]; else draft[k] = v;
  form.querySelectorAll(`[data-k=${k}] button`).forEach(b => b.setAttribute('aria-pressed', v != null && +b.dataset.v === v));
  const o = $('#vd-' + k); o.textContent = v == null ? '' : verdict(k, v); o.className = v == null ? '' : 'v-' + tone(k, v); $('#ok-test').disabled = !Object.keys(draft).length;
}
form.addEventListener('submit', e => { if (e.submitter?.value !== 'x') e.preventDefault(); });
form.addEventListener('input', e => {
  const i = e.target.id; if (i === 'r-eau') eauUp(); if (i === 'fr') return filmView.set?.(+e.target.value); if (i === 'cr') { $('#cg').style.opacity = e.target.value / 100; return; }
  if (i === 'rv') { const s = e.target.value.trim().replace(',', '.'), v = Number(s), p = P[stepsOf(RUN)[RUN.i].k]; return runVal(s && v >= (p.min ?? 0) && v <= p.max ? v : null); }
  if (i.startsWith('in-')) { const k = i.slice(3), s = e.target.value.trim().replace(',', '.'), v = Number(s), bad = s && !(v >= (P[k].min ?? 0) && v <= P[k].max); mark(k, s && !bad ? v : null); if (bad) { $('#vd-' + k).textContent = 'Valeur à vérifier'; $('#vd-' + k).className = 'v-bad'; } }
});
const num = (id, a, b, d) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
form.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.v) { const k = b.parentElement.dataset.k, v = +b.dataset.v; $('#in-' + k).value = ''; mark(k, draft[k] === v ? null : v); return; }
  if (b.dataset.do) return DO[b.dataset.do]();
  if (plusTap(b)) return;
  if (b.dataset.run) return runDo(b.dataset.run, b);
  if (b.dataset.rv) { const v = +b.dataset.rv; $('#rv').value = ''; return runVal(RUN.v[stepsOf(RUN)[RUN.i].k] === v ? null : v); }
  if (b.dataset.rq) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); SFX.blip(); $('#ok-guide').disabled = !form.querySelector('[data-rq][aria-pressed=true]'); return; }
  if (b.id.startsWith('cl-')) return cloudDo(b);
  if (b.id === 'ok-guide') { RUN = {m: 'test', q: [...form.querySelectorAll('[data-rq][aria-pressed=true]')].map(x => x.dataset.rq), i: 0, end: null, n: 0, v: {}}; keepRun(); return runView(); }
  if (b.dataset.pb) return pbDo(b.dataset.pb);
  if (b.dataset.film) return b.dataset.film === 'save' ? filmView.save?.() : filmView.toggle?.();
  if (b.dataset.cam) return camDo(b.dataset.cam);
  if (b.dataset.cl) return colorDo(b.dataset.cl, b.dataset.clk);
  if (b.dataset.clv) return colorVal(+b.dataset.clv);
  if (b.dataset.colork) return colorView(b.dataset.colork, b.dataset.from);
  if (b.dataset.trip === 'edit') { DO.vacances.edit = 1; return DO.vacances(); }
  if (b.dataset.trip === 'off') { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } setCfg({trip: null}); dlg.close(); return toast('Vacances annulées'); }
  if (b.dataset.trip === 'share') { const text = $('#sit').value; if (navigator.share) return void navigator.share({text}).catch(e => { if (e?.name !== 'AbortError') copyTxt(text); }); return void copyTxt(text); }
  if (b.id === 'ok-trip') { const x = $('#v-a').value, y = $('#v-b').value; if (!x || !y || y <= x) return toast('Le retour doit être après le départ'); setCfg({trip: {a: x, b: y, cats: $('#v-c').value.trim()}}); return DO.vacances(); }
  if (b.dataset.before) { before = b.dataset.before; dlg.close(); return panel(); }
  if (b.dataset.rmphoto) { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } dlg.close(); drop(b.dataset.rmphoto); return toast('Photo supprimée'); }
  if (b.dataset.color) { draft.color = b.dataset.color; form.querySelectorAll('[data-color]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#pv').innerHTML = bug(tint(draft.color)); return SFX.blip(); }
  if (b.dataset.place) { const pl = b.dataset.place; dlg.close(); if (pl !== cfg.place) K.wipe(() => { setCfg({place: pl}); go('cuve'); }); return; }
  if (b.dataset.ask) return ask(b.dataset.ask);
  if (b.id === 'ok-ask') return ask($('#q-ask').value);
  if (b.id === 'ok-claude') return askClaude($('#q-ask').value || [...chat].reverse().find(m => m.role === 'user')?.content);
  if (b.id === 'rm-fiche' && b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; }
  const done = m => { dlg.close(); toast(m); SFX.save(); try { Scene3D.cheer(); } catch {} };
  if (b.id === 'ok-test') { const v = {...draft}; if (v.no2 != null) param = 'no2'; else param = Object.keys(v)[0]; save({id: uid(), kind: 'test', t: stamp('d-test'), v}); done('Test enregistré'); }
  if (b.id === 'ok-eau') { const l = +$('#r-eau').value; save({id: uid(), kind: 'eau', t: stamp('d-eau'), l, ml: l / 2}); done("Changement d'eau noté"); }
  if (b.id === 'ok-note') { const x = $('#t-note').value.trim(); if (!x) return $('#t-note').focus(); save({id: uid(), kind: 'note', t: stamp('d-note'), text: x}); done('Note ajoutée'); }
  if (b.id === 'ok-crev') { const n = Math.round(num('#n-crev', 0, 60, 8)); setCfg({shrimps: n}); if (n) save({id: uid(), kind: 'note', t: Date.now(), text: `${n} crevettes dans la cuve`}); done('Bienvenue aux crevettes'); go('cuve'); }
  if (b.id === 'ok-repas') quick('repas', 'Repas noté');
  if (b.id === 'ok-mue') { save({id: uid(), kind: 'mue', t: Date.now(), who: $('#m-who').value}); done('Mue notée'); }
  if (b.id === 'mue-fiche') { save({id: uid(), kind: 'mue', t: Date.now(), who: draft.id}); done('Mue notée'); }
  if (b.id === 'ok-bb') { save({id: uid(), kind: 'naissance', t: Date.now(), n: Math.round(num('#n-bb', 1, 60, 15))}); done('Bienvenue aux bébés !'); }
  if (b.id === 'ok-perte') { const id = $('#p-who')?.value, c = team().find(x => x.id === id); save({id: uid(), kind: 'perte', t: Date.now(), nom: c?.name || ''}); if (c) drop(c.id); setCfg({shrimps: Math.max(0, cfg.shrimps - 1)}); dlg.close(); toast("C'est noté. Pense à tester l'eau."); }
  if (b.id === 'ok-fiche') { const n = $('#c-name').value.trim(); if (!n) return $('#c-name').focus(); const old = team().find(x => x.id === draft.id); save({...old, id: old?.id || uid(), kind: 'crev', t: old?.t || Date.now(), name: n, color: draft.color}); if (team().length > cfg.shrimps) setCfg({shrimps: team().length}); done(`${n} est dans le carnet`); }
  if (b.id === 'rm-fiche') { drop(draft.id); dlg.close(); toast('Fiche effacée'); }
  if (b.id === 'ok-set') { setCfg({start: $('#s-start').value || cfg.start, on: +$('#s-on').value, hours: num('#s-hours', 1, 12, 6), heat: num('#s-heat', 18, 28, 24), cats: !!$('#s-cats').value, names: cfg.names.map((n, i) => $('#s-c' + i).value.trim() || n), sound: !!$('#s-sound').value, look: $('#s-look').value, sky: $('#s-sky').value, liters: num('#s-l', 3, 12, 8.5), plant: $('#s-plant').value, snail: $('#s-esc').value.trim(), shrimps: Math.round(num('#s-crev', 0, 60, cfg.shrimps))}); done('Réglages enregistrés'); }
});
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

/* ---------- modes pas à pas : tests guidés, jour des crevettes ---------- l'étape et le minuteur survivent à la fermeture */
const FIOLES = {h: 'Prépare les deux fioles', p: "Rince-les plusieurs fois avec l'eau de la cuve. Mets ensuite 5 ml d'eau de la cuve dans chacune, avec la seringue. Une seule recevra les gouttes, l'autre sert de témoin."};
const LIRE = {h: 'Compare les couleurs', p: "Dans le bloc gris, mets la fiole avec les gouttes du côté lisse, et la fiole témoin du côté de l'encoche. Glisse le bloc sur la carte jusqu'à ce que les deux couleurs se ressemblent, et lis le chiffre dans l'encoche."};
const JBL = {
  nh4: [FIOLES, {h: '4 gouttes du flacon 1', p: "Dans une seule fiole. Tiens le flacon bien vertical, sans bulle, et fais tourner doucement pour mélanger."}, {h: '4 gouttes du flacon 2', p: 'Dans la même fiole, puis mélange.'}, {h: '5 gouttes du flacon 3', p: "Toujours la même fiole. Mélange, puis lance l'attente."}, {h: 'La couleur se forme', p: 'Pose la fiole et laisse-la tranquille.', t: 15}, {...LIRE, r: 1}],
  no2: [FIOLES, {h: '5 gouttes du flacon 1', p: 'Dans une seule fiole, flacon bien vertical, puis mélange doucement.'}, {h: '5 gouttes du flacon 2', p: "Dans la même fiole. Mélange, puis lance l'attente."}, {h: 'La couleur se forme', p: 'Pose la fiole et laisse-la tranquille.', t: 5}, {...LIRE, r: 1}],
  no3: [{h: 'Prépare les deux fioles', p: "Attention, ici c'est 10 ml d'eau de la cuve dans chacune, pas 5. Rince-les d'abord plusieurs fois avec cette eau."}, {h: 'Une grande cuillère rase du réactif 1', p: 'Prends le côté large de la cuillère double, et mets la poudre dans une seule fiole.'}, {h: '6 gouttes du flacon 2', p: "Dans la même fiole. Ferme-la et secoue fort, jusqu'à ce qu'il ne reste qu'un peu de poudre grise au fond."}, {h: 'La couleur se forme', p: 'Pose la fiole et laisse-la tranquille.', t: 10}, {...LIRE, r: 1}],
  ph: [{h: 'Remplis le petit récipient', p: "Rince-le plusieurs fois avec l'eau de la cuve, puis mets-y 5 ml avec la seringue."}, {h: '5 gouttes de réactif pH', p: 'Flacon bien vertical. Mélange doucement.'}, {h: 'La couleur se forme', p: 'Pose le récipient sur une feuille blanche.', t: 5}, {h: 'Compare les couleurs', p: 'Regarde sur fond blanc et choisis la couleur la plus proche sur la carte.', r: 1}],
  kh: [{h: 'Remplis le petit récipient', p: "Rince-le plusieurs fois avec l'eau de la cuve, puis mets-y 5 ml avec la seringue."}, {h: 'Compte les gouttes', p: "Mets une goutte, mélange, et recommence jusqu'à ce que l'eau passe du bleu au jaune orangé. Touche le bouton à chaque goutte : une goutte vaut un degré.", c: 1}],
  gh: [{h: 'Remplis le petit récipient', p: "Rince-le plusieurs fois avec l'eau de la cuve, puis mets-y 5 ml avec la seringue."}, {h: 'Compte les gouttes', p: "Mets une goutte, mélange, et recommence jusqu'à ce que l'eau passe du rouge au vert. Touche le bouton à chaque goutte : une goutte vaut un degré.", c: 1}]
};
const JOUR = [
  {h: 'Prépare le terrain', p: "Éteins la lampe de la cuve. Sors un récipient propre d'un à deux litres, jamais lavé au savon, un tuyau fin et une épuisette. Et ferme la porte : les chats vont trouver ça passionnant."},
  {h: 'Pose le sachet fermé dans la cuve', p: "L'eau du sachet prend doucement la température de la tienne.", t: 15},
  {h: 'Verse-les dans le récipient', p: "Crevettes et eau du sachet, tout ensemble. Pose le récipient plus bas que la cuve, sans jamais verser cette eau dans ta cuve."},
  {h: 'Installe le goutte-à-goutte', p: "Amorce le tuyau depuis la cuve et fais un nœud peu serré, pour obtenir 1 à 2 gouttes par seconde. Couvre le récipient : elles peuvent sauter."},
  {h: 'Goutte après goutte', p: "Elles s'habituent à ton eau. C'est l'étape la plus importante. Arrête quand le volume a triplé. Si le récipient se refroidit, rapproche-le de la cuve.", t: 90},
  {h: "Transfère-les à l'épuisette", p: "Une par une, doucement, sans leur eau. Jette ensuite l'eau du récipient."},
  {h: 'Laisse-les tranquilles', p: "Complète le niveau avec de l'eau à la bonne température. Lampe éteinte jusqu'à demain, et aucun repas pendant 24 heures. Elles vont se cacher, c'est normal. Une carapace vide les premiers jours aussi."},
  {h: 'Combien sont arrivées ?', p: 'Je les ajoute à ta cuve.', n: 1}
];
let RUN = LS.get('run', null);
const keepRun = () => LS.set('run', RUN), stepsOf = r => r.m === 'jour' ? JOUR.map(s => ({...s})) : r.q.flatMap(k => JBL[k].map(s => ({...s, k})));
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${s / 3600 >= 1 ? (s / 3600 | 0) + ':' : ''}${String((s / 60 | 0) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`; };
function runView() {
  const r = RUN; if (!r) return; const all = stepsOf(r), s = all[r.i]; if (!s) return runEnd();
  const title = r.m === 'jour' ? 'Le jour des crevettes' : P[s.k].n, last = r.i === all.length - 1, wait = s.t && !(r.end && Date.now() >= r.end), v = s.k && r.v[s.k];
  open(`<h2>${title}</h2><div class="prog" role="img" aria-label="Étape ${r.i + 1} sur ${all.length}">${all.map((x, i) => `<i class="${i < r.i ? 'ok' : i === r.i ? 'now' : ''}"></i>`).join('')}</div>
  <div class="step px"><b>${s.h}</b><p>${s.p}</p>${s.t ? `<div class="clock" id="rt">${r.end ? clock(r.end - Date.now()) : clock(s.t * 6e4)}</div>${r.end ? '' : `<button type="button" class="gel green" data-run="go">Lancer ${s.t} minutes</button>`}` : ''}
  ${s.c ? `<div class="clock">${r.n || 0}</div><div class="foot" style="margin-top:0"><button type="button" class="gel pale" data-run="less" ${r.n ? '' : 'disabled'} style="flex:0 1 90px">− 1</button><button type="button" class="gel green" data-run="more">+ 1 goutte</button></div>` : ''}
  ${s.r ? `<div class="pick">${P[s.k].pick.map(x => `<button type="button" class="px" data-rv="${x}" aria-pressed="${v === x}">${fr(x)}</button>`).join('')}<input id="rv" inputmode="decimal" placeholder="Autre" autocomplete="off" aria-label="Autre valeur" value="${v != null && !P[s.k].pick.includes(v) ? fr(v) : ''}"></div><p id="rvd" class="${v != null ? 'v-' + tone(s.k, v) : ''}" style="font-weight:600;min-height:1.4em">${v != null ? verdict(s.k, v) : ''}</p><button type="button" class="gel" data-colork="${s.k}" data-from="run" style="margin-top:4px">Lire la couleur en photo</button>` : ''}
  ${s.n ? `<label class="f" for="run-n" style="border:0"><span>Nombre de crevettes</span><input id="run-n" type="number" inputmode="numeric" min="1" max="60" value="${cfg.shrimps || 8}"></label>` : ''}</div>
  <div class="foot">${r.i ? '<button type="button" class="gel pale" data-run="prev">Avant</button>' : ''}<button type="button" class="gel ${wait ? 'pale' : 'green'}" data-run="next">${wait ? "Passer l'attente" : last ? 'Terminer' : 'Suivant'}</button></div>
  <p class="muted" style="margin-top:14px">${r.m === 'jour' ? 'Tu peux fermer et revenir : Ebi garde ta place et le minuteur.' : "D'après la notice JBL ProAquaTest. Si la tienne diffère, suis la tienne."} <button type="button" class="x" data-run="stop">Abandonner</button></p>`);
}
function runEnd() {
  const r = RUN; RUN = null; keepRun(); dlg.close(); SFX.save(); try { Scene3D.cheer(); } catch {}
  if (r.m === 'jour') { toast('Bienvenue aux crevettes !'); return go('cuve'); }
  if (Object.keys(r.v).length) { param = r.v.no2 != null ? 'no2' : Object.keys(r.v)[0]; save({id: uid(), kind: 'test', t: Date.now(), v: r.v}); toast('Tests enregistrés'); } else toast('Aucune valeur notée');
}
function runDo(a, b) {
  const r = RUN; if (!r) return dlg.close(); const all = stepsOf(r), s = all[r.i];
  if (a === 'go') { r.end = Date.now() + s.t * 6e4; r.rung = 0; SFX.pick(); }
  if (a === 'more' || a === 'less') { r.n = Math.max(0, (r.n || 0) + (a === 'more' ? 1 : -1)); SFX.blip(); }
  if (a === 'stop') { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } RUN = null; keepRun(); return dlg.close(); }
  if (a === 'prev') { r.i--; r.end = null; r.n = 0; }
  if (a === 'next') {
    if (s.c && r.n) r.v[s.k] = r.n;
    if (s.n) { const n = Math.round(num('#run-n', 1, 60, 8)); setCfg({shrimps: n}); save({id: uid(), kind: 'note', t: Date.now(), text: `${n} crevettes dans la cuve`}); }
    r.i++; r.end = null; r.n = 0; SFX.pick(); if (r.i >= all.length) return runEnd();
  }
  keepRun(); runView();
}
function runVal(v) { const s = stepsOf(RUN)[RUN.i]; if (v == null) delete RUN.v[s.k]; else RUN.v[s.k] = v; keepRun(); form.querySelectorAll('[data-rv]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.rv === v)); const o = $('#rvd'); o.textContent = v == null ? '' : verdict(s.k, v); o.className = v == null ? '' : 'v-' + tone(s.k, v); }
setInterval(() => {
  const p = $('#runp'), r = RUN; p.hidden = !r || dlg.open || aqua; if (!r) return; const s = stepsOf(r)[r.i], left = r.end ? r.end - Date.now() : null;
  const txt = `${r.m === 'jour' ? 'Jour des crevettes' : s?.k ? P[s.k].n : 'Test'}${left == null ? '' : left > 0 ? ' ' + clock(left) : ' : c\'est prêt'}`; if (p.textContent !== txt) p.textContent = txt;
  if (dlg.open && $('#rt') && left != null) $('#rt').textContent = clock(left);
  if (left != null && left <= 0 && !r.rung) { r.rung = 1; keepRun(); SFX.quest(); toast(`${s.h} : c'est prêt`, 5000); if (dlg.open && $('#rt')) runView(); }
}, 500);

/* ---------- un problème ? ---------- questions courtes, puis quoi faire, dans l'ordre */
const chg = () => `Change 2 à 3 L d'eau, à ${fr(cfg.heat)} °C, avec 0,5 ml d'AquaSafe par litre.`;
const PB = {
  a: {q: "Qu'est-ce qui se passe ?", o: [['Une crevette semble morte', 'mort'], ['Elles montent toutes en surface', 'surf'], ["L'eau est trouble ou colorée", 'eau'], ["La pompe s'arrête ou coule peu", 'pompe'], ["L'eau est trop chaude ou trop froide", 'temp'], ["L'eau baisse très vite", 'fuite'], ['Des algues', 'algue'], ['Des petites bêtes dans la cuve', 'bete'], ['Ma plante fond', 'plante']]},
  mort: {q: 'À quoi ressemble-t-elle ?', o: [['Vide et transparente', 'mue'], ['Rose, blanche ou opaque', 'mort2']]},
  mue: {h: "C'est une mue, tout va bien", s: ["Laisse la carapace dans la cuve : elles la mangent pour son calcium.", "Celle qui a mué se cache un ou deux jours, le temps de durcir."], b: 'mue'},
  mort2: {q: 'Combien en deux jours ?', o: [['Une seule', 'mort1'], ['Plusieurs', 'morts']]},
  mort1: {h: 'Retire-la, puis teste', s: ["Retire-la avec l'épuisette.", "Teste l'ammonium et les nitrites maintenant.", () => `S'ils ne sont pas à zéro : ${chg().toLowerCase()}`, "Regarde les autres : si elles broutent, c'est bon signe. Une perte isolée arrive, surtout les jours qui suivent l'arrivée."], b: 'test'},
  morts: {u: 1, h: "Change de l'eau maintenant", s: [chg, 'Retire les mortes et ne nourris plus.', "Teste l'ammonium, les nitrites et la température.", "Cherche un poison : insecticide, parfum, bougie ou ménage près de la cuve, produit au cuivre. L'antiparasitaire des chats aussi : ne mets jamais les mains dans l'eau après l'avoir appliqué.", 'Si ça continue demain, refais un changement de 2 L et appelle un magasin spécialisé avec tes mesures.'], b: 'eau'},
  surf: {q: "La pompe tourne et l'eau bouge ?", o: [['Oui', 'surf1'], ['Non', 'surf2']]},
  surf1: {u: 1, h: "Elles manquent d'air, ou l'eau est toxique", s: ['Oriente la sortie de la pompe vers la surface, pour la faire bouger.', chg, "Teste l'ammonium, les nitrites et la température.", 'Ne nourris plus tant que tout ne va pas mieux.'], b: 'eau'},
  surf2: {u: 1, h: 'Relance la pompe', s: ["Vérifie la prise, puis que l'eau est au-dessus de la grille.", 'Débranche, rince la mousse bleue dans un peu d\'eau de la cuve, rebranche.', "Si elle ne repart pas, brasse l'eau à la main avec un verre propre toutes les 10 minutes, le temps de trouver une pompe à air ou une autre pompe.", chg], b: 'eau'},
  eau: {q: 'De quelle couleur ?', o: [['Blanche, laiteuse', 'blanc'], ['Verte', 'verte'], ['Jaune ou brune', 'brune'], ['Poussières après avoir touché le sol', 'poussiere']]},
  blanc: {h: "Des bactéries s'installent", s: ['Laisse la pompe tourner et ne vide surtout pas la cuve.', "Teste l'ammonium et les nitrites.", () => cfg.shrimps ? `S'ils ne sont pas à zéro : ${chg().toLowerCase()}` : 'Pas de crevettes dedans, donc aucun danger : attends.', "Ça s'éclaircit en général en quelques jours."], b: 'test'},
  verte: {h: "Trop de lumière", s: [() => `Passe ta lampe de ${cfg.hours} h à ${Math.max(4, cfg.hours - 1)} h par jour.`, 'Éloigne la cuve du soleil direct.', "Change 2 L d'eau par semaine.", 'Nourris moins. L\'eau verte est moche, mais pas dangereuse pour les crevettes.'], b: 'eau'},
  brune: {h: 'Ce sont tes bois', s: ["Ils relâchent des tanins, comme du thé. C'est sans danger, et les crevettes aiment bien.", "Ça s'efface au fil des changements d'eau."], b: 'eau'},
  poussiere: {h: 'Laisse retomber', s: ["Ne touche plus au sol, la mousse du filtre va tout attraper en quelques heures.", "Demain, rince la mousse bleue dans l'eau de la cuve.", "Teste l'ammonium : remuer ce sol peut en libérer."], b: 'test'},
  pompe: {q: "L'eau est-elle au-dessus de la grille ?", o: [["Non, elle a baissé", 'pompe1'], ['Oui', 'pompe2']]},
  pompe1: {u: 1, h: 'Complète le niveau', s: ['Débranche la pompe et le chauffage : à sec, ils peuvent casser.', "Complète doucement, de préférence avec de l'eau osmosée à température.", 'Rebranche et vérifie que ça coule.'], b: 'niveau'},
  pompe2: {h: 'Nettoie, dans cet ordre', s: ['Débranche tout avant de mettre les mains.', "Presse la mousse bleue dans un peu d'eau de la cuve, jamais sous le robinet.", "Si ça ne suffit pas, ouvre la pompe et nettoie l'hélice à l'eau.", "Si la pompe est restée arrêtée plusieurs heures, garde les billes mouillées et teste l'eau demain : les bactéries ont besoin d'eau qui circule."], b: 'filtre'},
  temp: {q: 'Combien ?', o: [['Plus de 26 °C', 'chaud'], ['Moins de 20 °C', 'froid']]},
  chaud: {h: 'Fais-la descendre doucement', s: ['Débranche le chauffage : il est peut-être bloqué.', 'Éteins la lampe et oriente la pompe vers la surface.', "Souffle sur l'eau avec un petit ventilateur. Couvercle entrouvert seulement si les chats ne peuvent pas y aller.", "Jamais de glaçons : c'est le changement brutal qui tue."], b: 'test'},
  froid: {h: 'Vérifie le chauffage', s: [() => `Est-il branché, sous l'eau, et réglé sur ${fr(cfg.heat)} °C ?`, 'Laisse remonter tout seul, sur plusieurs heures.', "Ne verse jamais d'eau chaude. Les Neocaridina supportent bien le frais, mais pas les sauts."], b: 'test'},
  fuite: {u: 1, h: "Pense d'abord à l'électricité", s: ["S'il y a de l'eau autour des prises, coupe le courant au disjoncteur avant de toucher quoi que ce soit.", 'Débranche la pompe et le chauffage.', "Essuie, pose une feuille de papier sous la cuve et attends 10 minutes : si elle se mouille, ça fuit.", "En cas de fuite, mets un peu d'eau de la cuve, les plantes, les mousses et les billes dans un seau propre, puis vide la cuve.", "Si le papier reste sec, c'est l'évaporation : complète."], b: 'niveau'},
  algue: {h: 'Moins de lumière, plus de patience', s: [() => `Une heure de lampe en moins : ${Math.max(4, cfg.hours - 1)} h par jour pendant deux semaines.`, 'Retire à la main ce qui est long, avec une brosse à dents neuve.', "Change 2 L d'eau par semaine et nourris moins.", "N'utilise pas d'anti-algues : beaucoup contiennent du cuivre, mortel pour les crevettes."], b: 'eau'},
  bete: {q: 'Ça ressemble à quoi ?', o: [['Des points blancs qui sautillent', 'copepode'], ['De fins vers blancs qui ondulent', 'vers'], ['Un ver plat à tête en flèche', 'planaire'], ['Un petit tube avec des tentacules', 'hydre'], ['Un escargot', 'escargot']]},
  copepode: {h: "De la bonne compagnie", s: ['Ce sont des copépodes ou des ostracodes. Ils sont sans danger, et montrent même que ta cuve vit.']},
  vers: {h: 'Sans danger, mais bavards', s: ['Des vers de détritus. Ils mangent les restes.', "S'il y en a beaucoup, tu nourris trop : espace les repas et siphonne un peu la surface du sol."]},
  planaire: {h: 'À retirer', s: ["Les planaires peuvent s'attaquer aux bébés et aux crevettes qui muent.", "Pose un piège à planaires pour la nuit, avec un peu de nourriture dedans.", "Nourris moins. Avant tout produit, demande à un magasin spécialisé s'il est sûr pour tes crevettes."]},
  hydre: {h: 'Surtout gênante pour les bébés', s: ["Une hydre pique les très petites proies.", 'Retire la feuille ou la décoration où elle est accrochée, et nourris moins.', "Avant tout produit, demande à un magasin spécialisé s'il est sûr pour tes crevettes."]},
  escargot: {h: 'Un passager clandestin', s: ["Il est arrivé avec tes plantes. Il mange les restes et les algues, sans embêter les crevettes.", "S'ils se multiplient, retire-les à la main et nourris moins."]},
  plante: {h: "Elle s'adapte", s: ["Des feuilles qui fondent les premières semaines, c'est courant.", 'Coupe les feuilles molles ou transparentes à la base.', 'Regarde les jeunes feuilles : si elles sont belles, tout va bien.', () => plantTxt()], b: 'photo'}
};
let pbPath = ['a'];
function pbView() {
  const n = PB[pbPath[pbPath.length - 1]], f = x => typeof x === 'function' ? x() : x;
  open(n.q ? `<h2>${n.q}</h2><div class="opts">${n.o.map(([l, k]) => `<button type="button" class="px" data-pb="${k}">${l}</button>`).join('')}</div><div class="foot">${pbPath.length > 1 ? '<button type="button" class="gel pale" data-pb="<">Retour</button>' : `<button type="button" class="gel pale" data-do="ask">Autre chose : demander à Ebi</button>`}</div>`
    : `<h2${n.u ? ' class="v-bad"' : ''}>${n.h}</h2>${n.u ? '<p class="muted">À faire tout de suite, dans cet ordre.</p>' : ''}<ol class="todo">${n.s.map(x => `<li>${f(x)}</li>`).join('')}</ol>${cfg.shrimps && poison() && pbPath[1] !== 'mort' ? `<p class="warn">${toxicNow()}</p>` : ''}
    <div class="foot"><button type="button" class="gel pale" data-pb="<">Retour</button>${n.b ? `<button type="button" class="gel green" data-do="${n.b}">${{test: 'Tester', eau: "Changer l'eau", niveau: 'Niveau complété', filtre: 'Mousse rincée', mue: 'Noter la mue', photo: 'Prendre une photo'}[n.b]}</button>` : ''}</div><button type="button" class="x" data-pb="note">Noter ce problème dans le journal</button>`);
}
function pbDo(k) { if (k === '<') pbPath.pop(); else if (k === 'note') { save({id: uid(), kind: 'note', t: Date.now(), text: `Problème : ${PB[pbPath[pbPath.length - 1]].h.toLowerCase()}`}); return toast('Noté dans le journal'); } else pbPath.push(k); if (!pbPath.length) pbPath = ['a']; SFX.blip(); pbView(); }

/* ---------- vacances ---------- */
const trip = () => { const t = cfg.trip; if (!t?.a || !t?.b) return null; const n = midnight(Date.now()), a = midnight(local(t.a)), b = midnight(local(t.b)); return n > b ? null : {...t, n: Math.round((b - a) / DAY), on: n >= a && n < b, back: n === b, left: Math.round((a - n) / DAY)}; };
const day2 = s => new Date(local(s)).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'});
const visits = t => { const o = []; for (let i = 3; i < t.n; i += 3) o.push(iso(local(t.a) + i * DAY + 6 * 36e5)); return o; };
function sitter(t) {
  const N = [0, 1, 2].map(i => OLD[cfg.names[i]] || cfg.names[i]), v = visits(t);
  return `Merci de passer à la maison !\nDu ${day2(t.a)} au ${day2(t.b)}.\n\nL'AQUARIUM\n${v.length ? `Passages : ${v.map(day2).join(', ')}.\n` : ''}1. Regarde si l'eau couvre bien la grille en haut à l'arrière. Sinon, complète doucement avec la bouteille préparée à côté.\n2. Vérifie que l'eau coule et que le thermomètre indique environ ${fr(cfg.heat)} °C.\n3. ${cfg.shrimps ? 'Ne nourris pas les crevettes : elles ont tout ce qu\'il faut.' : 'Il n\'y a rien à nourrir dedans.'}\nLa lampe s'allume et s'éteint toute seule.\nSi la pompe est silencieuse : complète le niveau, débranche, rebranche.\nNe verse aucun produit, et pas de mains crémées ou parfumées dans l'eau.\n\nLES CHATS\n${N[0]} est blanche et noire, ${N[1]} est tigrée, ${N[2]} est roux.\nEau fraîche, gamelles, litière et quelques caresses.${t.cats ? `\n${t.cats}` : ''}\n\nUn doute ? Envoie-moi une photo.`;
}
Object.assign(DO, {
  guide1() { if (RUN) return runView(); const def = cfg.shrimps ? ['nh4', 'no2', 'no3'] : ['nh4', 'no2']; open(`<h2>Tests pas à pas</h2><p>Choisis ce que tu veux mesurer. Je te dis combien de gouttes mettre, et je chronomètre.</p><div class="opts two">${Object.keys(JBL).map(k => `<button type="button" class="px" data-rq="${k}" aria-pressed="${def.includes(k)}">${P[k].n}<small>${{nh4: '20 min', no2: '8 min', no3: '14 min', ph: '7 min', kh: '3 min', gh: '3 min'}[k]}</small></button>`).join('')}</div><div class="foot"><button type="button" class="gel green" id="ok-guide">Commencer</button></div><p class="muted" style="margin-top:12px">Prévu pour les tests en gouttes JBL ProAquaTest.</p>`); },
  jour() { if (RUN) return runView(); RUN = {m: 'jour', i: 0, end: null, v: {}}; keepRun(); runView(); },
  souci() { pbPath = ['a']; pbView(); },
  vacances() {
    const t = trip(), d = cfg.trip || {}; if (t && !DO.vacances.edit) {
      const v = visits(t), last = iso(local(t.a) - 18 * 36e5);
      return open(`<h2>${t.on ? 'Bonnes vacances !' : 'Ton départ'}</h2><p>Du ${day2(t.a)} au ${day2(t.b)}, ${t.n} jour${t.n > 1 ? 's' : ''}.</p><h3 style="font-size:19px;margin:18px 0 4px">Avant de partir</h3><ol class="todo"><li>Deux ou trois jours avant : change 2 L d'eau et teste. Pas la veille, pour voir venir un souci.</li><li>Le ${day2(last)} : remplis au maximum et vérifie que l'eau coule.</li><li>Mets la lampe sur une prise programmable, ${cfg.hours} h par jour.</li><li>Ferme bien le couvercle, et passe les câbles hors de portée des chats.</li><li>${cfg.shrimps ? "Pas de gros repas d'avance : les restes pollueraient l'eau. Des crevettes adultes tiennent une à deux semaines en broutant." : 'Rien à nourrir. Les bactéries continuent leur travail sans toi.'}</li></ol>
      <p class="warn">${v.length ? `Ton point faible, c'est l'évaporation : si l'eau passe sous la grille, la pompe tourne à sec. Il faut quelqu'un pour compléter environ tous les 3 jours, soit ${v.length} passage${v.length > 1 ? 's' : ''}. Prépare-lui une bouteille d'eau osmosée avec un repère sur la vitre.` : "Pour trois jours ou moins, personne n'a besoin de passer pour la cuve."}</p>
      <h3 style="font-size:19px;margin:18px 0 4px">La fiche à donner</h3><textarea id="sit" rows="11" aria-label="Fiche pour la personne qui passe">${esc(sitter(t))}</textarea><div class="foot"><button type="button" class="gel green" data-trip="share">Envoyer</button><button type="button" class="gel pale" data-trip="edit">Modifier</button></div><button type="button" class="x" data-trip="off">Annuler ces vacances</button>`);
    }
    DO.vacances.edit = 0; open(`<h2>Vacances</h2><p>Donne-moi tes dates. Je prépare la liste avant départ et une fiche pour la personne qui passe.</p><label class="f" for="v-a"><span>Départ</span><input type="date" id="v-a" min="${iso(Date.now())}" value="${t ? esc(d.a) : ''}"></label><label class="f" for="v-b"><span>Retour</span><input type="date" id="v-b" min="${iso(Date.now())}" value="${t ? esc(d.b) : ''}"></label><label class="f one" for="v-c" style="border:0"><span>Pour les chats : portions, habitudes, vétérinaire</span><textarea id="v-c" rows="3" maxlength="500">${esc(d.cats || '')}</textarea></label><div class="foot"><button type="button" class="gel green" id="ok-trip">Préparer</button></div>`);
  },
  film() { const s = [...shots()].reverse(); if (s.length < 2) return toast('Il faut au moins deux photos pour faire un film', 3200); filmView(s); }
});
/* ---------- appareil photo ---------- toujours calé sur la même photo de référence : image en transparence, niveau, retardateur */
let cam = null, camT = 0, tilt = null, aim = null; const camStop = () => { clearInterval(camT); camT = 0; removeEventListener('deviceorientation', tiltOn); cam?.getTracks().forEach(t => t.stop()); cam = null; };
const refPic = () => { const s = shots(); return s.find(e => e.id === cfg.ref) || s[s.length - 1]; };
function tiltOn(e) { // direction du haut, vue par le téléphone : stable même tenu bien droit
  if (e.beta == null) return; const k = Math.PI / 180, b = e.beta * k, g = e.gamma * k, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g);
  let r = Math.atan2(-x, y) / k; r -= Math.round(r / 90) * 90; const n = {r, p: Math.asin(Math.max(-1, Math.min(1, z))) / k}; tilt = tilt && Math.abs(n.r - tilt.r) < 45 ? {r: tilt.r + (n.r - tilt.r) * .3, p: tilt.p + (n.p - tilt.p) * .3} : n;
  const l = $('#lv'); if (!l || !aim) return; const dr = tilt.r - aim.r, dp = tilt.p - aim.p, lim = v => Math.max(-1, Math.min(1, v / 12)) * 30, R = Math.abs(dr), D = Math.abs(dp), ok = R < 1.2 && D < 1.5;
  l.hidden = false; l.classList.toggle('ok', ok); l.firstElementChild.style.transform = `translate(${lim(dr)}px,${lim(dp)}px)`;
  const t = ok ? 'Parfait, ne bouge plus !' : D - 1.5 >= R - 1.2 ? (dp > 0 ? "Relève un peu l'objectif" : "Baisse un peu l'objectif") : dr > 0 ? 'Tourne un peu à gauche' : 'Tourne un peu à droite', o = $('#lt'); if (o.textContent !== t) o.textContent = t;
}
async function sendPhoto(pic, more = {}, ref) {
  if (!assets || busy) return; busy = true; panel();
  try { const a = await assets.upload(pic); const id = uid(); if (ref) setCfg({ref: id}); save({id, kind: 'photo', t: Date.now(), asset: a.id, ...more}); toast(shots().length > 1 ? 'Photo ajoutée au film' : 'Photo ajoutée'); SFX.save(); } catch (err) { toast(err?.message || "La photo n'a pas pu être envoyée"); }
  busy = false; panel();
}
async function camView() {
  const old = refPic(), DO_ = window.DeviceOrientationEvent; tilt = null; aim = old?.tilt || {r: 0, p: 0}; const may = DO_?.requestPermission ? DO_.requestPermission().catch(() => 'denied') : Promise.resolve(DO_ ? 'granted' : 'denied');
  open(`<h2>Photo de la semaine</h2><p class="muted">${old ? `Aligne les bords de la cuve sur ta photo de référence (${nice(old.t)}).` : "Place-toi bien en face, à hauteur de la cuve. Les prochaines photos se caleront sur celle-ci."}</p>
  <div class="cam" id="cam"><video id="cv" playsinline muted autoplay></video>${old ? `<img id="cg" src="${blob(old)}" alt="">` : ''}<i></i><div id="lv" class="nivo" hidden><b></b><span id="lt"></span></div><div id="cd" class="cptr" aria-live="assertive"></div></div>
  <div class="foot" style="margin-top:0"><button type="button" class="gel green" data-cam="shot" disabled>Photo dans 3 s</button><button type="button" class="gel pale" data-cam="file">Choisir</button></div><p id="cm" role="status" class="muted">J'ouvre l'appareil photo…</p>
  ${old ? '<label for="cr" class="muted">Transparence de la référence</label><input type="range" id="cr" min="0" max="90" value="45">' : ''}`);
  const say = t => { const e = $('#cm'); if (e) e.textContent = t; };
  try { const s = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1440}}}), v = $('#cv'); if (!v || !dlg.open) return s.getTracks().forEach(t => t.stop()); cam = s; v.srcObject = s; await v.play().catch(() => {}); if (await may === 'granted' && cam === s) addEventListener('deviceorientation', tiltOn); say('Lampe allumée, sans flash, toujours vers la même heure.'); if (!$('[data-cam=shot]') || cam !== s) return; form.querySelector('[data-cam=shot]').disabled = false; }
  catch (e) { say(e?.name === 'NotAllowedError' ? "L'appareil photo est bloqué. Touche « Choisir » pour prendre ou choisir une photo." : "Je n'arrive pas à ouvrir l'appareil photo. Touche « Choisir »."); }
}
let taken = null;
function camDo(a) {
  if (a === 'file') { camStop(); dlg.close(); return $('#f-photo').click(); }
  if (a === 'again') return camView();
  if (a === 'keep') { const p = taken, ref = !!$('#c-ref')?.checked; taken = null; dlg.close(); return sendPhoto(p, p.tilt ? {tilt: p.tilt} : {}, ref); }
  const btn = form.querySelector('[data-cam=shot]'), cd = $('#cd');
  if (a === 'shot') { if (camT) { clearInterval(camT); camT = 0; cd.textContent = ''; btn.textContent = 'Photo dans 3 s'; return; } let n = 3; cd.textContent = n; btn.textContent = 'Annuler'; SFX.blip(); camT = setInterval(() => { if (!cam || !dlg.open) return camStop(); if (--n) { cd.textContent = n; SFX.blip(); } else { clearInterval(camT); camT = 0; cd.textContent = ''; camDo('now'); } }, 1000); return; }
  const v = $('#cv'); if (!v?.videoWidth) return; const at = tilt && {r: Math.round(tilt.r * 10) / 10, p: Math.round(tilt.p * 10) / 10}, first = !shots().length, mate = !!window.EbiCloud?.mate; const w = v.videoWidth, h = v.videoHeight, W = Math.min(w, h * .75), H = W / .75, c = document.createElement('canvas'), k = Math.min(1, 1050 / W);
  c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(v, (w - W) / 2, (h - H) / 2, W, H, 0, 0, c.width, c.height); SFX.pick();
  c.toBlob(b => { if (!b) return; camStop(); taken = b; b.tilt = at; open(`<h2>Elle te plaît ?</h2><div class="cam"><img id="ck" src="${URL.createObjectURL(b)}" alt="La photo que tu viens de prendre"></div>${mate ? '' : `<label class="f" for="c-ref"><span>Photo de référence<small class="muted" style="display:block">Les prochaines se caleront dessus</small></span><input type="checkbox" id="c-ref" ${first ? 'checked' : ''}></label>`}<div class="foot"><button type="button" class="gel green" data-cam="keep">Garder</button><button type="button" class="gel pale" data-cam="again">Refaire</button></div>`); }, 'image/jpeg', .86);
}
/* ---------- lire un test en photo ---------- la fiole et la carte sont sur la même image : même lumière, donc comparables. Rien n'est envoyé. */
const COLORK = ['nh4', 'no2', 'no3', 'ph']; let CL = null;
const toLab = ([r, g, b]) => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, [R, G, B] = [f(r), f(g), f(b)], h = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = h((.4124 * R + .3576 * G + .1805 * B) / .95047), y = h(.2126 * R + .7152 * G + .0722 * B), z = h((.0193 * R + .1192 * G + .9505 * B) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const gapOf = (a, b) => { const [p, q] = [toLab(a), toLab(b)]; return Math.hypot((p[0] - q[0]) * .45, p[1] - q[1], p[2] - q[2]); }; // la clarté compte moins : un liquide est plus transparent que de l'encre
function colorRead(tube, cases, k) {
  if (!tube || cases.length < 2) return null; const s = cases.map(c => ({...c, d: gapOf(tube, c.c)})).sort((a, b) => a.d - b.d), [a, b] = s;
  if (a.d > 32) return {far: 1, best: a};
  const mid = b.v !== a.v && b.d - a.d < .2 * gapOf(a.c, b.c) && b.d < 40, v = mid ? (k === 'ph' ? a.v : Math.max(a.v, b.v)) : a.v;
  return {v, best: mid ? [a, b].find(x => x.v === v) : a, mid: mid ? [a.v, b.v].sort((x, y) => x - y) : null, sure: a.d < 12};
}
function colorView(k, from) {
  CL = {k, from, pts: [], tube: null, img: null, now: null}; const d = $('#d-test')?.value;
  CL.keep = from === 'test' ? {v: {...draft}, d} : null;
  open(`<h2>${P[k].n} en photo</h2><p>Je compare ta fiole aux cases de la carte.</p><ol class="todo"><li>Attends la fin du minuteur.</li><li>Pose la fiole <b>à côté de la carte</b>, sur une feuille blanche.</li><li>Place-toi près d'une fenêtre, sans flash et sans reflet.</li><li>Prends la fiole et les cases sur la même photo.</li></ol><div class="foot"><button type="button" class="gel green" data-cl="pic">Prendre la photo</button><button type="button" class="gel pale" data-cl="back">Retour</button></div><p class="muted">La photo reste sur ton téléphone.</p>`);
}
async function colorLoad(file) {
  const url = URL.createObjectURL(file), im = new Image();
  try { await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; }); } catch { URL.revokeObjectURL(url); return toast("Cette image ne s'ouvre pas, essaie une autre photo"); }
  if (!CL) return; const q = Math.min(1, 1300 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * q); c.height = Math.round(im.naturalHeight * q); c.getContext('2d', {willReadFrequently: true}).drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  CL = {...CL, img: c, tube: null, pts: [], now: null};
  open(`<h2>${P[CL.k].n} en photo</h2><p id="cl-say" style="font-weight:600;min-height:3em" role="status"></p><div class="cpic"><canvas id="cc" width="${c.width}" height="${c.height}" role="img" aria-label="Ta photo : touche la fiole, puis les cases"></canvas><canvas id="cz" width="132" height="132" hidden></canvas></div><div id="cl-ui"></div>`); colorDraw(); colorUi();
}
const pickAt = (x, y) => {
  const c = CL.img, r = Math.max(5, Math.round(Math.min(c.width, c.height) * .014)), X = Math.max(0, Math.min(c.width - 2 * r, Math.round(x - r))), Y = Math.max(0, Math.min(c.height - 2 * r, Math.round(y - r))), d = c.getContext('2d').getImageData(X, Y, 2 * r, 2 * r).data, ch = [[], [], []];
  for (let j = 0; j < 2 * r; j++) for (let i = 0; i < 2 * r; i++) if ((i - r) ** 2 + (j - r) ** 2 <= r * r) for (let n = 0; n < 3; n++) ch[n].push(d[(j * 2 * r + i) * 4 + n]);
  return ch.map(a => a.sort((p, q) => p - q)[a.length >> 1]); // valeur du milieu : un reflet ne fausse pas la couleur
};
function colorDraw() {
  const c = $('#cc'); if (!c || !CL?.img) return; const x = c.getContext('2d'), R = Math.max(c.width, c.height) * .02; x.drawImage(CL.img, 0, 0);
  const dot = (p, t, col, side) => { x.lineWidth = R * .42; x.strokeStyle = '#14285a'; x.beginPath(); x.arc(p.x, p.y, R, 0, 7); x.stroke(); x.lineWidth = R * .2; x.strokeStyle = col; x.stroke(); if (!t) return; x.font = `${R * 2.1}px "Jersey 15"`; x.textBaseline = 'middle'; x.textAlign = 'center'; const w = x.measureText(t).width + R, y = side ? p.y : p.y - R * 2.5 < R * 1.5 ? p.y + R * 2.5 : p.y - R * 2.5, far = p.x + R * 1.6 + w > c.width, cx = side ? p.x + (far ? -1 : 1) * (R * 1.6 + w / 2) : Math.max(w / 2 + 2, Math.min(c.width - w / 2 - 2, p.x)); x.fillStyle = '#14285a'; x.fillRect(cx - w / 2, y - R * 1.15, w, R * 2.3); x.fillStyle = '#fff'; x.fillText(t, cx, y); };
  if (CL.tube) dot(CL.tube, 'fiole', '#f2674a'); CL.pts.forEach(p => dot(p, fr(p.v), '#fff', 1)); if (CL.now) dot(CL.now, '', CL.tube ? '#8fc3e6' : '#f2674a');
}
function colorUi() {
  const s = $('#cl-say'), u = $('#cl-ui'); if (!s) return; const {tube, now, pts, k} = CL, css = c => `rgb(${c.join()})`, B = (a, t, c = '') => `<button type="button" class="gel ${c}" data-cl="${a}">${t}</button>`;
  if (!tube) { const bright = now && Math.min(...now.c) > 244, dark = now && Math.max(...now.c) < 38; s.textContent = bright ? "C'est un reflet ou un blanc. Touche le liquide, un peu plus bas." : dark ? 'C\'est très sombre ici. Touche le liquide, ou refais la photo avec plus de lumière.' : now ? 'Le rond est bien dans le liquide ?' : '1. Touche le liquide dans la fiole. Glisse ton doigt pour viser.'; u.innerHTML = `<div class="foot">${now && !bright && !dark ? B('tube', "Oui, c'est la fiole", 'green') : ''}${B('pic', 'Autre photo', 'pale')}</div>`; return; }
  if (now) { s.textContent = 'Quel chiffre est écrit sur cette case ?'; u.innerHTML = `<div class="pick">${P[k].pick.map(v => `<button type="button" class="px" data-clv="${v}">${fr(v)}</button>`).join('')}<input id="clv" inputmode="decimal" placeholder="Autre" aria-label="Autre valeur" autocomplete="off"></div><div class="foot">${B('val', 'Valider', 'green')}${B('undo', 'Pas cette case', 'pale')}</div>`; return; }
  const r = colorRead(tube.c, pts, k); if (!r) { s.textContent = pts.length ? '3. Touche maintenant une autre case proche.' : '2. Touche la case de la carte qui ressemble le plus à ta fiole.'; u.innerHTML = `<div class="foot">${B('redo', 'Changer la fiole', 'pale')}${B('pic', 'Autre photo', 'pale')}</div>`; return; }
  const sw = (c, t) => `<div><i style="background:${css(c)}"></i><span>${t}</span></div>`, two = r.mid ? r.mid.map(v => pts.find(p => p.v === v)) : [null, r.best], look = `<div class="duo px" role="img" aria-label="Ta fiole à côté des cases les plus proches">${two[0] ? sw(two[0].c, 'case ' + fr(two[0].v)) : ''}${sw(tube.c, 'ta fiole')}${sw(two[1].c, 'case ' + fr(two[1].v))}</div>`;
  s.textContent = r.far ? 'Aucune de ces cases ne ressemble vraiment. Touche une autre case, ou refais la photo.' : r.mid ? `Entre ${fr(r.mid[0])} et ${fr(r.mid[1])}. ${k === 'ph' ? `Plutôt ${fr(r.v)}.` : `Regarde les deux. Si tu hésites, garde ${fr(r.v)}, par prudence.`}` : `${r.sure ? 'Ça ressemble bien à' : 'Le plus proche est'} ${fr(r.v)}${P[k].u ? ' ' + P[k].u : ''}.`;
  u.innerHTML = look + `<p class="muted">Compare aussi avec tes yeux. Touche d'autres cases pour affiner.</p><div class="foot">${r.far ? '' : r.mid ? r.mid.map(v => B('ok', `Garder ${fr(v)}`, v === r.v ? 'green' : '').replace('>', ` data-clk="${v}">`)).join('') : B('ok', `Garder ${fr(r.v)}`, 'green')}${r.mid ? '</div><div class="foot">' : ''}${B('redo', 'Recommencer', 'pale')}</div>`; CL.r = r;
}
const clPoint = e => { const c = $('#cc'), b = c.getBoundingClientRect(); return {x: Math.max(0, Math.min(c.width - 1, (e.clientX - b.left) / b.width * c.width)), y: Math.max(0, Math.min(c.height - 1, (e.clientY - b.top) / b.height * c.height))}; };
let clDown = false; const clMove = e => {
  const p = clPoint(e); CL.now = {...p, c: pickAt(p.x, p.y)}; colorDraw(); const z = $('#cz'), g = z.getContext('2d'), c = $('#cc'), s = Math.max(c.width, c.height) * .07; z.hidden = false; z.className = e.clientX - c.getBoundingClientRect().left < 150 && e.clientY - c.getBoundingClientRect().top < 160 ? 'r' : ''; g.imageSmoothingEnabled = false; g.fillStyle = '#14285a'; g.fillRect(0, 0, 132, 132); g.drawImage(CL.img, p.x - s / 2, p.y - s / 2, s, s, 0, 0, 132, 132); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(66, 66, 22, 0, 7); g.stroke(); };
form.addEventListener('pointerdown', e => { if (e.target.id !== 'cc' || !CL) return; e.preventDefault(); clDown = true; try { e.target.setPointerCapture(e.pointerId); } catch {} clMove(e); });
form.addEventListener('pointermove', e => { if (clDown && CL && e.target.id === 'cc') clMove(e); });
for (const t of ['pointerup', 'pointercancel']) form.addEventListener(t, () => { if (!clDown) return; clDown = false; if ($('#cz')) $('#cz').hidden = true; if (CL) { SFX.blip(); colorUi(); } });
function colorDo(a, pick) {
  if (!CL) return; const k = CL.k;
  if (a === 'pic') return $('#f-color').click();
  if (a === 'tube') { CL.tube = CL.now; CL.now = null; SFX.pick(); }
  if (a === 'undo') CL.now = null;
  if (a === 'redo') { CL.tube = CL.now = null; CL.pts = []; }
  if (a === 'val') { const s = $('#clv').value.trim().replace(',', '.'), v = Number(s); if (!s || !(v >= (P[k].min ?? 0) && v <= P[k].max)) return toast('Touche ou écris le chiffre de la case'); return colorVal(v); }
  if (a === 'ok' || a === 'back') { const v = a === 'ok' ? +(pick ?? CL.r.v) : null, {from, keep} = CL; CL = null; if (from === 'run') { if (v != null && RUN) { const s = stepsOf(RUN)[RUN.i]; if (s?.k === k) { RUN.v[k] = v; keepRun(); } } return runView(); } DO.test(); for (const [q, x] of Object.entries({...keep.v, ...(v != null ? {[k]: v} : {})})) { if (x == null) continue; mark(q, x); if (!P[q].pick.includes(x)) $('#in-' + q).value = fr(x); } if (keep.d) $('#d-test').value = keep.d; $('#vd-' + k).scrollIntoView({block: 'center'}); return; }
  colorDraw(); colorUi();
}
function colorVal(v) { CL.pts = CL.pts.filter(p => p.v !== v); CL.pts.push({...CL.now, v}); CL.now = null; SFX.blip(); colorDraw(); colorUi(); }
$('#f-color').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) colorLoad(f); });
/* ---------- film de la cuve ---------- photos recalées et lumière égalisée, bulles entre deux, à garder en vidéo */
const FW = 600, FH = 800;
const feel = (c) => { const w = 45, h = 60, t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d', {willReadFrequently: true}); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h), E = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; E[i] = Math.hypot(L[i + 1] - L[i - 1], L[i + w] - L[i - w]); } return E; };
function settle(A, B) { // décalage et taille qui superposent le mieux B sur A
  const w = 45, h = 60, score = (dx, dy, s) => { let ab = 0, aa = 0, bb = 0, ma = 0, mb = 0, n = 0; const u = []; for (let y = 8; y < h - 8; y += 1) for (let x = 8; x < w - 8; x += 1) { const X = Math.round((x - dx - w / 2) / s + w / 2), Y = Math.round((y - dy - h / 2) / s + h / 2); if (X < 1 || Y < 1 || X > w - 2 || Y > h - 2) continue; const a = A[y * w + x], b = B[Y * w + X]; n++; ma += a; mb += b; aa += a * a; bb += b * b; ab += a * b; } return n < 500 ? -1 : (ab - ma * mb / n) / Math.sqrt(Math.max(1e-6, (aa - ma * ma / n) * (bb - mb * mb / n))); };
  const base = score(0, 0, 1); let best = {dx: 0, dy: 0, s: 1, q: base}; for (const s of [.94, .97, 1, 1.03, 1.06]) for (let dy = -6; dy <= 6; dy++) for (let dx = -5; dx <= 5; dx++) { const q = score(dx, dy, s); if (q > best.q) best = {dx, dy, s, q}; } return best.q > .35 && best.q - base > .03 ? best : {dx: 0, dy: 0, s: 1, q: base};
}
async function filmFrames(list, step) {
  const raw = []; for (let i = 0; i < list.length; i++) { const im = new Image(); im.crossOrigin = 'anonymous'; { const u = blob(list[i]); im.src = /^https/.test(u) ? u + '&film=1' : u; } try { await im.decode(); raw.push({e: list[i], im}); } catch {} step((i + 1) / list.length * .5); if (!$('#fc')) return null; }
  const put = (im, m, Z) => { const c = document.createElement('canvas'); c.width = FW; c.height = FH; const k = Math.max(FW / im.naturalWidth, FH / im.naturalHeight) * m.s * Z, w = im.naturalWidth * k, h = im.naturalHeight * k; c.getContext('2d', {willReadFrequently: true}).drawImage(im, (FW - w) / 2 + m.dx * FW / 45 * Z, (FH - h) / 2 + m.dy * FH / 60 * Z, w, h); return c; };
  let prev = null; for (const r of raw) { const c = put(r.im, {dx: 0, dy: 0, s: 1}, 1), E = feel(c); r.m = prev ? settle(prev, E) : {dx: 0, dy: 0, s: 1}; prev = r.m.dx || r.m.dy || r.m.s !== 1 ? feel(put(r.im, r.m, 1)) : E; await new Promise(z => setTimeout(z)); if (!$('#fc')) return null; }
  const Z = Math.min(1.22, Math.max(1, ...raw.map(r => (1 + 2 * Math.max(Math.abs(r.m.dx) / 45, Math.abs(r.m.dy) / 60)) / r.m.s))); const out = [];
  for (const r of raw) { const c = put(r.im, r.m, Z), g = c.getContext('2d'), d = g.getImageData(0, 0, FW, FH), m = [0, 0, 0]; for (let i = 0; i < d.data.length; i += 64) for (let n = 0; n < 3; n++) m[n] += d.data[i + n]; out.push({e: r.e, c, d, m: m.map(x => x / (d.data.length / 64))}); }
  const goal = [0, 1, 2].map(n => out.reduce((a, o) => a + o.m[n], 0) / out.length);
  for (const o of out) { const q = goal.map((x, n) => Math.min(1.25, Math.max(.8, x / Math.max(1, o.m[n])))); if (q.some(x => Math.abs(x - 1) > .02)) { const D = o.d.data; for (let i = 0; i < D.length; i += 4) { D[i] *= q[0]; D[i + 1] *= q[1]; D[i + 2] *= q[2]; } o.c.getContext('2d').putImageData(o.d, 0, 0); } o.d = null; step(.5 + .5 * (out.indexOf(o) + 1) / out.length); await new Promise(z => setTimeout(z)); }
  return out;
}
const dayOf = t => Math.max(1, Math.round((midnight(t) - midnight(local(cfg.start))) / DAY) + 1);
function between(a, b) { // ce qui s'est passé entre deux photos
  const l = log.filter(e => e.t > a && e.t <= b), n = k => l.filter(e => e.kind === k).length, s = l.find(e => e.kind === 'note' && /crevettes dans la cuve/.test(e.text || '')); const first = [...tests()].pop();
  return s ? 'Les crevettes arrivent !' : n('naissance') ? 'Des bébés !' : n('mue') ? 'Une mue trouvée' : first && l.includes(first) ? 'Premier test' : n('eau') ? (n('eau') > 1 ? `Eau changée ${n('eau')} fois` : 'Eau changée') : n('test') ? 'Eau testée' : '';
}
async function filmView(all) {
  const step = Math.max(1, all.length / 40), list = all.length > 40 ? Array.from({length: 40}, (_, i) => all[Math.round(i * (all.length - 1) / 39)]) : all;
  open(`<h2>Le film de ta cuve</h2><div class="film"><canvas id="fc" width="${FW}" height="${FH}" role="img" aria-label="Les photos de ta cuve qui défilent"></canvas></div><input type="range" id="fr" min="0" max="1" step=".001" value="0" aria-label="Avancer dans le film" disabled><p id="fm" class="muted" role="status">Je monte le film…</p><div class="foot"><button type="button" class="gel green" data-film="play" disabled>Pause</button><button type="button" class="gel pale" data-film="save" disabled>Garder la vidéo</button></div>`);
  const c = $('#fc'), x = c.getContext('2d'), say = t => { const e = $('#fm'); if (e) e.textContent = t; }, back = () => { x.fillStyle = '#1b3a7a'; x.fillRect(0, 0, FW, FH); x.fillStyle = '#2c4f95'; for (let j = 10; j < FH; j += 20) for (let i = 10; i < FW; i += 20) x.fillRect(i, j, 3, 3); };
  const logo = (cx, cy, w) => { const s = w / 600, all = Object.values(K.LETTERS).flat(), put = (dx, dy, g, col) => { x.fillStyle = col; x.beginPath(); for (const [X, Y, r] of all) { const px = cx + (X + dx - 468) * s, py = cy + (Y + dy - 300) * s; x.moveTo(px + (r + g) * s, py); x.arc(px, py, (r + g) * s, 0, 7); } x.fill(); }; for (const n of [3, 2, 1]) { put(n * 7, n * 19, 11, '#122a5c'); put(n * 7, n * 19, 0, '#8fc3e6'); } put(0, 0, 11, '#122a5c'); put(0, 0, 0, '#fbf7ec'); x.fillStyle = '#1b3a7a'; for (const [X, Y, r] of [[551, 336, 24], [318, 258, 18]]) { x.beginPath(); x.arc(cx + (X - 468) * s, cy + (Y - 300) * s, r * s, 0, 7); x.fill(); } };
  const word = (t, y, z, col = '#fbf7ec') => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${z}px "Jersey 15"`; x.fillText(t, FW / 2, y); };
  back(); logo(300, 330, 340); const bar = f => { x.fillStyle = '#122a5c'; x.fillRect(150, 560, 300, 20); x.fillStyle = '#8fc3e6'; x.fillRect(154, 564, 292 * f, 12); }; bar(0);
  const F = await filmFrames(list, bar).catch(() => null); if (!c.isConnected || !dlg.open) return; if (!F || F.length < 2) return say("Je n'arrive pas à charger les photos. Réessaie avec une bonne connexion.");
  const IN = 1.5, HOLD = Math.max(.55, 1.1 - F.length * .012), TR = .7, OUT = 1.9, T = IN + F.length * (HOLD + TR) + OUT, note = F.map((f, i) => i ? between(F[i - 1].e.t, f.e.t) : ''), d1 = dayOf(F[0].e.t), d2 = dayOf(F[F.length - 1].e.t);
  const card = end => { back(); logo(300, 300, 400); if (end) { word(`${d2 - d1 + 1} jours`, 520, 92); word(`${F.length} photos`, 590, 46, '#8fc3e6'); } else { word('Le film de la cuve', 520, 62); word(`Jour ${d1} à jour ${d2}`, 580, 44, '#8fc3e6'); } };
  const shot = i => { if (i < 0) return card(0); if (i >= F.length) return card(1); x.drawImage(F[i].c, 0, 0); const tag = (t, X, Y, z, a, b) => { x.font = `${z}px "Jersey 15"`; x.textAlign = 'left'; x.textBaseline = 'middle'; const w = x.measureText(t).width + 32; x.fillStyle = '#122a5c'; x.fillRect(X - 4, Y - 4, w + 8, z + 22); x.fillStyle = a; x.fillRect(X, Y, w, z + 14); x.fillStyle = b; x.fillText(t, X + 16, Y + z / 2 + 8); }; if (note[i]) tag(note[i], 24, FH - 142, 30, '#f2674a', '#fff'); tag(`Jour ${dayOf(F[i].e.t)}`, 24, FH - 82, 44, '#fbf7ec', '#1b3a7a'); };
  const N = F.length + 1, render = t => { // vue n° -1 : titre, puis les photos, puis la fin ; des bulles grossissent d'une vue à l'autre
    const e = [IN - TR, ...F.map(() => HOLD), 99]; let i = 0, u = t; while (i < N && u >= e[i] + TR) { u -= e[i] + TR; i++; } shot(i - 1); const f = Math.min(1, (u - e[i]) / TR); if (f <= 0 || i >= N) return;
    x.save(); x.beginPath(); const C = 30; for (let y = 0; y <= FH; y += C) for (let X = 0; X <= FW; X += C) { const r = Math.max(0, Math.min(1, f * 1.7 - (1 - y / FH) * .7)) * C * .76; if (r > .5) { const ox = (y / C & 1) * C / 2; x.moveTo(X + ox + r, y); x.arc(X + ox, y, r, 0, 7); } } x.clip(); shot(i); x.restore(); };
  let pos = 0, on = true, last = performance.now(), rec = null, file = null; const bP = form.querySelector('[data-film=play]'), bS = form.querySelector('[data-film=save]'), lab = () => { bP.textContent = on ? 'Pause' : 'Lecture'; }; const r = $('#fr'); r.max = T; r.step = .01; r.disabled = bP.disabled = false; bS.disabled = !(window.MediaRecorder && c.captureStream); say(`${F.length} photos, recalées pour que la cuve ne bouge pas.`);
  filmView.set = v => { if (rec) return; pos = v; on = false; lab(); }; filmView.toggle = () => { if (rec) return; on = !on; if (on && pos >= T - .05) pos = 0; lab(); };
  filmView.save = async () => {
    if (rec) return; if (file) { try { if (navigator.canShare?.({files: [file]})) return await navigator.share({files: [file]}); } catch (e) { if (e?.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); return; }
    const mt = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)); const parts = [];
    try { rec = new MediaRecorder(c.captureStream(30), {...(mt ? {mimeType: mt} : {}), videoBitsPerSecond: 6e6}); } catch { rec = null; return say("Ton téléphone ne sait pas créer la vidéo. Tu peux filmer l'écran."); }
    rec.ondataavailable = e => e.data.size && parts.push(e.data); rec.onstop = () => { const ty = (rec?.mimeType || mt || 'video/mp4').split(';')[0]; rec = null; if (!c.isConnected || !dlg.open || filmView.cut) { filmView.cut = false; return; } file = new File(parts, `film-ebi-jour-${d2}.${/mp4/.test(ty) ? 'mp4' : 'webm'}`, {type: ty}); bS.disabled = bP.disabled = r.disabled = false; bS.textContent = 'Envoyer'; bS.classList.replace('pale', 'green'); bP.classList.replace('green', 'pale'); say('Ta vidéo est prête. Touche « Envoyer », puis « Enregistrer la vidéo ».'); SFX.save(); };
    pos = 0; on = true; lab(); bS.disabled = bP.disabled = r.disabled = true; render(0); rec.start(500); say(`J'enregistre, ${Math.ceil(T)} secondes. Garde cette fenêtre ouverte.`);
  };
  const tick = now => { if (!c.isConnected || !dlg.open) { if (rec) { filmView.cut = true; try { rec.stop(); } catch {} } return; } const dt = Math.min(.1, (now - last) / 1000); last = now; if (on) { pos += dt; if (pos >= T) { pos = T; on = false; lab(); if (rec) setTimeout(() => { try { rec?.stop(); } catch {} }, 200); } r.value = pos; } render(Math.min(pos, T - .01)); requestAnimationFrame(tick); };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { on = false; lab(); } requestAnimationFrame(tick);
}
/* ---------- météo, déposée une fois par jour par la veille du soir ---------- */
let sky = null; const WX = {clear: 'grand ciel bleu', partly: 'quelques nuages', cloudy: 'ciel couvert', fog: 'brouillard', drizzle: 'bruine', rain: 'pluie', sleet: 'neige fondue', snow: 'neige', storm: 'orage'};
const wxNow = () => { const h = new Date().getHours(), d = h < 7 ? sky?.days?.[iso(Date.now() - DAY)] : sky?.days?.[iso(Date.now())]; if (!d) return null; return {c: h >= 19 || h < 7 ? d.n || d.c : d.c, hi: d.hi, lo: d.lo}; };
const toolbox = () => `<h2>Modes</h2><div class="opts" style="margin-bottom:30px">${[['guide1', 'Tests pas à pas', 'Les gouttes et les minuteurs'], ['souci', 'Un problème ?', 'Quoi faire, dans l\'ordre'], [cfg.shrimps ? 'jour' : 'crevettes', 'Le jour des crevettes', 'Les accueillir sans les brusquer'], [...(cfg.shrimps ? [] : [['prep', 'Préparer le jour J', 'Ce qu\'il faut avoir avant d\'acheter']]), 'x'][0], ['vacances', 'Vacances', 'Avant de partir, et la fiche à donner'], ['reserves', 'Mes réserves', 'Réactifs, AquaSafe, filament'], ['atelier', 'Mon atelier', 'Tes fabrications, étape par étape'], ['recap', 'Récap du mois', 'Une carte à partager'], ['cadre', 'Mode cadre', 'Un vieux téléphone à côté de la cuve']].filter(x => x !== 'x').map(([k, a, b]) => `<button class="px" data-do="${k}">${a}<small>${b}</small></button>`).join('')}</div>`;

/* ---------- fiches de la cuve ---------- */
const plantTxt = () => cfg.plant === 'anubias' ? "Son rhizome, la tige épaisse et horizontale, ne doit jamais être enterré : il pourrirait. Coince-le sur un bois ou pose-le sur le sol. Elle pousse lentement." : cfg.plant === 'echinodorus' ? "Ses racines vont dans le sol, le cœur reste à l'air libre. Elle devient vite grande pour 12 L : coupe les feuilles extérieures à la base." : "Regarde sa base. Une tige épaisse et horizontale : c'est un Anubias, ne l'enterre pas. Des feuilles en rosette qui sortent du sol : c'est un Echinodorus, ses racines s'enterrent.";
/* ---------- demander à Ebi ---------- */
let sample = null, chat = [], asking = false;
const SUG = ['Mon eau est trouble', 'Explique mes derniers tests', "Qu'est-ce que je fais cette semaine ?"];
function brief() {
  const last = Object.fromEntries(Object.keys(P).map(k => { const l = lastV(k); return [P[k].n, l ? `${l.v} ${P[k].u} (${ago(l.t)})` : 'jamais mesuré']; }));
  return `Tu es Ebi, une petite crevette, mascotte de l'appli d'aquarium d'un débutant. Tu parles français, tu tutoies, tu es chaleureuse et très concrète.
Règles : 90 mots maximum, phrases courtes, pas de Markdown ni d'émojis. Commence par quoi faire. Appuie-toi sur les données ci-dessous et dis clairement quand une mesure manque. N'invente aucune donnée. Si tu n'es pas sûre, dis-le et conseille un test ou un magasin spécialisé. Jamais de produit au cuivre, jamais plus de 3 L changés d'un coup, jamais de crevettes tant que NH4 et NO2 ne sont pas à zéro. Si la question ne concerne pas l'aquarium, ramène-la gentiment au sujet.
Cuve : 21 x 20 x 29 cm, ${cfg.liters} L réels, mise en eau il y a ${day() - 1} jours. Lampe ${cfg.hours} h par jour. Chauffage réglé sur ${cfg.heat} °C. Sol actif volcanique JBL Mount Aso, qui adoucit et acidifie un peu l'eau. 2 bois, une plante de fond (${cfg.plant}), une plante gazonnante. Décante arrière : à gauche, grille en haut avec mousse bleue, ouate, mousses noires, billes de céramique ; à droite, pompe Fluval et chauffage. Conditionneur Tetra AquaSafe, 0,5 ml par litre neuf.
Crevettes Neocaridina : ${cfg.shrimps} adultes, ${babies()} bébés.
Dernières mesures : ${JSON.stringify(last)}
Journal récent : ${diary().slice(0, 14).map(e => `${iso(e.t)} ${label(e)}`).join(' ; ') || 'vide'}`;
}
/* réponses toutes prêtes, choisies selon les mots de la question et complétées avec les mesures */
const flat = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/₂/g, '2').replace(/₄/g, '4');
const say = k => { const l = lastV(k); return l ? `${P[k].n} : ${fr(l.v)}${P[k].u ? ' ' + P[k].u : ''} (${ago(l.t)}), ${verdict(k, l.v).toLowerCase()}.` : `${P[k].n} : pas encore mesuré.`; };
const toxicNow = () => [say('nh4'), say('no2')].join('\n');
const KNOW = [
  [/(mort|bouge plus|immobile|decede)/, () => `Si elle est vide et transparente, c'est une mue : laisse-la. Si elle est rose et opaque, retire-la vite.\n\nTeste ensuite NH4 et NO2 tout de suite. S'ils ne sont pas à zéro, change 2 à 3 L.\n\n${toxicNow()}`],
  [/(surface|respire|oxygene)/, () => `Signe d'alerte : manque d'oxygène ou eau toxique. Oriente la buse vers la surface, teste NH4, NO2 et la température, puis change 2 à 3 L d'eau à ${fr(cfg.heat)} °C.\n\n${toxicNow()}`],
  [/(trouble|blanche|laiteu)/, () => `Eau blanche dans une cuve de ${day()} jours : le plus souvent des bactéries qui s'installent. Laisse la pompe tourner, ne vide rien, et teste. Ça s'éclaircit en général en quelques jours.\n\n${toxicNow()}`],
  [/(eau verte|algue|vert)/, () => `Trop de lumière, le plus souvent. Ta lampe tourne ${cfg.hours} h par jour : essaie une heure de moins pendant deux semaines, éloigne la cuve du soleil et change 2 L par semaine.`],
  [/(voile|bois|gluant|moisi)/, () => 'Un voile blanc sur le bois est normal au début et sans danger. Les crevettes le mangent. Tu peux le retirer avec une brosse à dents neuve.'],
  [/(quand|puis-je|peux|mettre|acheter|ajouter|pret).*(crevette)|crevette.*(quand|pret)/, () => { const c = conds(), ko = c.filter(x => !x.ok); return ko.length ? `Pas encore. Il manque :\n${ko.map(x => `• ${x.n} (${x.d})`).join('\n')}` : 'Oui, les 4 conditions sont réunies. Acclimate-les au goutte-à-goutte pendant 1 à 2 heures.'; }],
  [/(test|mesure|resultat|valeur|explique)/, () => tests().length ? `Voici où tu en es :\n${Object.keys(P).filter(lastV).map(say).join('\n')}` : "Tu n'as encore noté aucun test. Commence par NH4 et NO2 : je te dirai aussitôt ce qu'ils veulent dire."],
  [/(nourri|manger|repas|nourriture)/, () => cfg.shrimps ? `Une toute petite portion, finie en 2 heures, 2 ou 3 fois par semaine. Tu as noté ${mealState().w} repas en 7 jours.` : "Pas de crevettes, donc pas de repas. Une toute petite pincée tous les 2 ou 3 jours suffit à nourrir les bactéries du cyclage."],
  [/(changer|changement|vider|renouvel|toute l.eau|combien.*eau)/, () => { const r = care('eau'); return `Jamais toute l'eau. 2 L par semaine, avec 1 ml d'AquaSafe, à ${fr(cfg.heat)} °C. ${r.last ? `Dernier changement ${ago(r.last.t)}.` : 'Aucun changement noté pour le moment.'}`; }],
  [/(evapor|niveau|baisse|complete)/, () => "L'eau s'évapore, surtout dans une petite cuve. Complète tous les 2 ou 3 jours, de préférence avec de l'eau osmosée, et garde l'eau au-dessus de la grille : sinon la pompe tourne à sec."],
  [/(cycl|bacterie|nitrite|no2|ammonium|nh4)/, () => `Des bactéries s'installent et transforment l'ammonium en nitrites, puis en nitrates. Compte souvent 3 à 6 semaines. Tu es au jour ${day()}.\n\n${toxicNow()}`],
  [/\b(ph|gh|kh|durete)\b/, () => `${say('ph')}\n${say('gh')}\n${say('kh')}\n\nTon sol rend l'eau plus douce et un peu acide. Si GH ou KH descend trop, un magasin peut te conseiller un sel minéral pour crevettes. Avance lentement.`],
  [/(chaud|froid|temperature|degre)/, () => `${say('temp')} Ton chauffage est réglé sur ${fr(cfg.heat)} °C. Entre 20 et 25 °C, tout va bien. Au-dessus de 26 °C, éteins la lampe et aère.`],
  [/(plante|feuille|fond|jauni|anubias|gazon)/, () => `Des feuilles qui fondent après la plantation, c'est courant. Coupe les mortes et regarde les jeunes : si elles sont belles, tout va bien.\n\n${plantTxt()}`],
  [/(pompe|bruit|debit|filtre|mousse|ouate|bille)/, () => "Vérifie d'abord que l'eau est au-dessus de la grille et que la mousse bleue n'est pas bouchée. Rince les mousses dans l'eau de la cuve, jamais sous le robinet, et ne nettoie pas tout le même jour."],
  [/(mue|carapace)/, () => 'Une mue est une carapace vide et transparente. Laisse-la dans la cuve : les crevettes la mangent pour son calcium. Un GH entre 6 et 10 les aide à bien muer.'],
  [/(chat|minou)/, () => `${[0, 1, 2].map(catN).join(', ')} adorent la cuve, mais pas l'inverse. Garde le couvercle bien posé et fais une boucle vers le bas aux câbles, sous le niveau des prises, pour que l'eau n'y coule pas.`],
  [/(lampe|lumiere|eclairage)/, () => `Ta lampe : ${cfg.hours} h par jour, de ${cfg.on} h à ${(cfg.on + cfg.hours) % 24} h. C'est une bonne durée pour débuter. Baisse d'une heure si des algues arrivent.`],
  [/(semaine|faire|aujourd|prochain|programme)/, () => { const l = todos(); return l.length ? `À faire :\n${l.map(x => `• ${x.n}. ${x.p}`).join('\n')}` : "Rien en retard. Regarde la cuve, vérifie que l'eau coule et profite."; }],
  [/(bonjour|salut|coucou|merci|ca va)/, () => 'Coucou ! Pose-moi une question sur ton eau, tes plantes ou tes futures crevettes.']
];
function chatView() {
  open(`<h2>Demande à Ebi</h2><p class="muted">Ebi répond tout de suite, avec tes mesures, sans rien consommer. Pour une question plus pointue, tu peux demander à Claude.</p>
  <div class="chat" id="chat"></div>${chat.length ? '' : `<div class="sug">${SUG.map(q => `<button type="button" class="px" data-ask="${esc(q)}">${q}</button>`).join('')}</div>`}
  <label class="f one" for="q-ask" style="border:0"><span>Ta question</span><input id="q-ask" maxlength="400" autocomplete="off" enterkeyhint="send"></label><div class="foot" style="margin-top:4px"><button type="button" class="gel green" id="ok-ask" ${asking ? 'disabled' : ''}>Demander</button>${sample && chat.length ? `<button type="button" class="gel pale" id="ok-claude" ${asking ? 'disabled' : ''}>Creuser avec Claude</button>` : ''}</div>`);
  bubbles();
}
function bubbles() { const c = $('#chat'); if (!c) return; c.textContent = ''; for (const m of chat) { const p = document.createElement('p'); p.className = 'px' + (m.role === 'user' ? ' me' : ''); p.textContent = m.content || 'Ebi réfléchit…'; c.append(p); } }
function ask(q) {
  q = (q || '').trim(); if (!q || asking) return; const f = flat(q), hit = KNOW.find(([re]) => re.test(f));
  chat.push({role: 'user', content: q}, {role: 'assistant', content: hit ? hit[1]() : `Celle-là, je ne la connais pas.${sample ? ' Touche « Creuser avec Claude » pour une vraie réponse.' : ' Regarde le Guide, ou demande à un magasin spécialisé.'}`}); chatView(); SFX.pick(); dlg.scrollTop = dlg.scrollHeight;
}
async function askClaude(q) {
  q = (q || '').trim(); if (!q || !sample || asking) return; asking = true; const turns = [...chat.filter(m => !m.err), {role: 'user', content: q}].slice(-7); while (turns[0].role !== 'user') turns.shift();
  chat.push({role: 'user', content: q}); const a = {role: 'assistant', content: ''}; chat.push(a); chatView();
  const input = turns.map((m, i) => ({role: m.role, content: i ? m.content : `${brief()}\n\nQuestion : ${m.content}`}));
  try { const r = await sample(input, {cache: false, onText: ({text}) => { a.content = text; const p = $('#chat')?.lastChild; if (p) p.textContent = text; }}); a.content = r.text || 'Je n\'ai rien trouvé à dire. Reformule ?'; SFX.pick(); }
  catch (e) { a.err = true; chat[chat.length - 2].err = true; a.content = e?.code === 'rate_limited' ? 'Trop de questions à la suite. Réessaie dans un moment.' : e?.code === 'not_granted' ? "Tu n'as pas autorisé Ebi à répondre. Tu peux le faire à la prochaine question." : "Je n'ai pas réussi à répondre. Vérifie ta connexion et réessaie."; }
  asking = false; bubbles(); if ($('#chat')) chatView();
}
const INFO = {
  sol: ['Sol', 'Sol', "JBL Mount Aso, un sol volcanique actif. Il rend l'eau plus douce et un peu acide, donc surveille pH, GH et KH. Ne le remue pas et ne le rince pas : il abrite de bonnes bactéries."],
  bois: ['Bois', 'Bois', "Un voile blanc et gluant les premières semaines est normal et sans danger. Les crevettes adorent le brouter. L'eau peut aussi jaunir un peu."],
  plante: ['Plante de fond', 'Plante', plantTxt],
  tapis: ['Plante gazonnante', 'Gazon', "Certaines feuilles peuvent fondre au début, le temps de s'adapter. Retire ce qui est mort. Sans CO₂ ajouté, le tapis avance doucement."],
  mousse: ['Mousse bleue', 'Mousse', "Devant la grille, en haut à gauche : elle empêche les crevettes de passer dans la décante. Si elle s'encrasse, l'eau passe mal et le niveau baisse côté pompe. Presse-la dans l'eau retirée de la cuve, jamais sous le robinet."],
  ouate: ['Ouate', 'Ouate', "Elle retient les poussières fines. C'est la seule partie qui se remplace : change-la quand elle est brune, sans toucher aux mousses ni aux billes le même jour."],
  filtre: ['Mousses noires', 'Mousses', "Elles retiennent les saletés et logent des bactéries. Une fois par mois, presse-les doucement dans l'eau de la cuve, une à la fois."],
  billes: ['Billes de céramique', 'Billes', "La maison des bactéries qui transforment NH₄ et NO₂. N'y touche pas pendant le cyclage. Ensuite, un léger rinçage dans l'eau de la cuve suffit, une ou deux fois par an."],
  pompe: ['Pompe Fluval', 'Pompe', "Compartiment de droite. À mi-puissance ou au minimum, la buse vers la surface pour l'oxygène. Elle tourne jour et nuit. Si l'eau descend sous la grille, son compartiment se vide : complète avant."],
  chauffage: ['Chauffage', 'Chauffage', () => `Compartiment de droite, réglé sur ${fr(cfg.heat)} °C. Il doit rester sous l'eau. Débranche-le avant chaque changement d'eau et attends 15 minutes avant de le sortir : à l'air, il peut casser.`],
  thermo: ['Thermomètre', 'Thermo', "Un coup d'œil par jour suffit. Au-dessus de 26 °C, éteins la lampe et ouvre la cuve pour rafraîchir doucement."],
  lampe: ['Lampe', 'Lampe', () => `${cfg.hours} h par jour, de ${cfg.on} h à ${(cfg.on + cfg.hours) % 24} h. Si des algues apparaissent, baisse d'une heure. La cuve 3D suit cet horaire, et s'éclaire aussi avec le jour. Règle-le comme ton programmateur.`],
  mascotte: ['Ebi', '', () => cfg.shrimps ? "Ses copines sont installées. Elle reste là pour te donner la consigne du jour." : "Elle attend dans sa bulle que l'eau soit sûre. Quand les 4 conditions du Suivi sont remplies, tu peux accueillir les tiennes."],
  get escargot() { return [esc(cfg.snail || 'Escargot'), 'Escargot', () => `${cfg.snail || 'Cet escargot'} est arrivé en cachette avec les plantes. Il broute les algues et les restes, sans embêter les crevettes. Pas besoin de le nourrir. Évite tout produit au cuivre : il le tuerait, et les crevettes aussi.`]; },
  crevette: ['Neocaridina', '', "Elles grandissent en muant. Une carapace vide et transparente n'est pas une crevette morte : laisse-la, elles la mangent pour récupérer le calcium. Attention au cuivre, présent dans certains traitements et engrais : il les tue."]
};
const petAt = {}, taps = {};
const rapid = (k, ms) => { const t = Date.now(); taps[k] = [...(taps[k] || []).filter(x => t - x < ms), t]; return taps[k].length; };
function found(k) { if (!cfg.eggs?.[k]) setCfg({eggs: {...cfg.eggs, [k]: Date.now()}}); }
const EGG = {
  telephone: () => { SFX.dring(); toast('Dring dring… « Allô ? Ici la mer. »', 3200); }, tele: () => { SFX.pick(); toast('Canal Ebi, 100 % crevettes', 2600); }, tableau: () => { SFX.bubble(); toast("Tiens, quelqu'un nage dans la peinture", 2800); },
  enceinte: () => { SFX.jazz(); toast('Côté B : « Blues de la crevette »', 3000); }, appareil: () => { SFX.clic(); const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); setTimeout(() => f.remove(), 700); }
};
function info(k) {
  if (EGG[k]) { try { Scene3D.egg(k); } catch {} EGG[k](); return found(k); }
  if (k === 'maneki') { SFX.pick(); if (rapid(k, 5000) >= 5) { taps[k] = []; try { Scene3D.egg(k); } catch {} SFX.coin(); toast('Fortune et eau claire !', 2600); found(k); } return; }
  if (k === 'lampadaire' && rapid(k, 5000) >= 6) { taps[k] = []; try { Scene3D.egg('disco'); } catch {} SFX.disco(); toast('Disco !', 2600); return found('disco'); }
  if (k === 'lampadaire') { try { const on = Scene3D.lamp(); SFX.pick(); toast(on ? 'Lampadaire allumé' : 'Lampadaire éteint', 1400); } catch {} return; }
  if (/^chat\d/.test(k)) { const n = +k[4]; try { if (!Scene3D.pet(n)) return; } catch { return; } if (rapid(k, 4000) >= 4) { taps[k] = []; try { Scene3D.zoomies(n); } catch {} SFX.miaou(); toast(`${catN(n)} part en folie !`, 2600); return found('folie'); } SFX.purr(); toast(`${catN(n)} ronronne`, 1600); if (Date.now() - (petAt[n] || 0) > 6000) { petAt[n] = Date.now(); setCfg({pets: (cfg.pets || 0) + 1, petted: {...cfg.petted, [n]: 1}}); } return; }
  if (k !== 'fenetre') try { if (Scene3D.level() > 0 && cfg.place === 'salon' && tab === 'cuve' && k !== 'mascotte' && !(aqua && k === 'escargot')) { Scene3D.view(0); SFX.pick(); $('#b-view').setAttribute('aria-pressed', false); return; } } catch {}
  if (k === 'fenetre') { const w = wxNow(); SFX.pick(); return toast(w ? `Dehors : ${WX[w.c] || w.c}, ${Math.round(w.lo)} à ${Math.round(w.hi)} °C` : window.EBI_WEB ? 'Pas de météo pour le moment' : 'La météo arrive chaque soir', 3000); }
  if (k === 'escargot' && cfg.snail) { SFX.pick(); return DO.jackson(); }
  const i = INFO[k]; if (!i) return; try { Scene3D.face(k); } catch {}
  const act = k === 'thermo' || k === 'sol' ? 'test' : k === 'chauffage' ? 'eau' : k === 'pompe' ? 'niveau' : k === 'mousse' || k === 'filtre' ? 'filtre' : k === 'lampe' || k === 'plante' ? 'set' : null;
  open(`<h2>${i[0]}</h2><p>${esc(typeof i[2] === 'function' ? i[2]() : i[2])}</p>${act ? `<div class="foot"><button type="button" class="gel" data-do="${act}">${act === 'set' ? 'Régler' : ACT[act]}</button></div>` : ''}`);
}
const G = [
  ['Un problème ?', [
    ["Eau blanche et trouble", "<p>Très courant dans une cuve neuve : les bactéries se multiplient.</p><ol><li>Ne change rien, laisse la pompe tourner.</li><li>Teste NH₄ et NO₂.</li><li>Ça s'éclaircit en général en quelques jours.</li></ol>"],
    ["Eau verte", "<p>Des algues microscopiques, souvent trop de lumière.</p><ol><li>Baisse la lampe à 4 ou 5 h par jour.</li><li>Éloigne la cuve du soleil direct.</li><li>Change 2 L d'eau par semaine.</li></ol>"],
    ["Dépôt brun sur les vitres ou les feuilles", "<p>Des diatomées, typiques des premières semaines. Essuie-les. Elles disparaissent souvent seules, et les crevettes les mangent.</p>"],
    ["Voile blanc sur le bois", "<p>Un biofilm normal et sans danger. Laisse-le ou retire-le à la brosse à dents neuve.</p>"],
    ["Une crevette ne bouge plus", "<ol><li>Transparente et vide : c'est une mue, laisse-la.</li><li>Rose, opaque, immobile : elle est sans doute morte. Retire-la vite.</li><li>Teste NH₄ et NO₂ tout de suite. S'ils ne sont pas à zéro, change 2 à 3 L.</li></ol>"],
    ["Elles montent toutes à la surface", "<p>Signe d'alerte : manque d'oxygène ou eau toxique.</p><ol><li>Oriente la buse vers la surface.</li><li>Teste NH₄, NO₂ et la température.</li><li>Change 2 à 3 L d'eau à la même température.</li></ol>"],
    ["Les feuilles fondent", "<p>Fréquent après la plantation. Coupe les feuilles mortes et surveille les jeunes : si elles sont belles, tout va bien.</p>"],
    ["La pompe fait du bruit ou débite peu", "<ol><li>Vérifie que l'eau est bien au-dessus de la grille, et que la mousse bleue n'est pas bouchée.</li><li>Débranche, puis rince la mousse dans l'eau de la cuve.</li><li>Nettoie l'hélice de la pompe.</li></ol>"]]],
  ['Ta routine', [
    ["Chaque jour", "<p>Un regard : température, pompe qui coule, plantes, et plus tard crevettes actives.</p>"],
    ["Chaque semaine", "<ul><li>Change 2 L d'eau, avec 1 ml d'AquaSafe.</li><li>Teste l'eau (tous les 2 ou 3 jours en cyclage).</li><li>Complète l'eau évaporée, de préférence avec de l'eau osmosée : le calcaire, lui, ne s'évapore pas.</li></ul>"],
    ["Faut-il changer toute l'eau ?", "<p><b>Non, jamais.</b> Tout changer ferait varier d'un coup la température, le pH et la dureté, ce que les crevettes supportent mal.</p><ul><li>Pendant le cyclage : 2 L par semaine.</li><li>Avec les crevettes : 1 à 2 L par semaine, versés doucement, à la même température.</li><li>Si NH₄ ou NO₂ remonte avec des crevettes : 2 à 3 L tout de suite, puis un test le lendemain.</li><li>Entre deux : complète seulement l'eau évaporée.</li></ul>"],
    ["Chaque mois", "<ul><li>Presse la mousse dans l'eau retirée de la cuve.</li><li>Taille les plantes.</li><li>Nettoie la buse et l'hélice de la pompe.</li></ul>"],
    ["Nourrir les crevettes", "<p>Très peu : ce qu'elles finissent en 2 heures, 2 ou 3 fois par semaine. Trop nourrir est l'erreur la plus fréquente.</p>"]]],
  ['Comprendre', [
    ["Le cyclage, c'est quoi ?", "<p>Des bactéries s'installent dans le filtre et le sol. Elles transforment l'ammonium (NH₄) en nitrites (NO₂), puis en nitrates (NO₃). Il faut souvent 3 à 6 semaines. Tant que NH₄ et NO₂ ne sont pas à zéro, l'eau tue les crevettes.</p><p style=\"margin-top:8px\">Pour nourrir ces bactéries dans une cuve vide, une petite pincée de nourriture tous les 2 ou 3 jours suffit.</p>"],
    ...Object.values(P).map(p => [p.n, `<p>${p.why}</p><p class="muted">Idéal : ${fr(p.good[0])} à ${fr(p.good[1])} ${p.u}. Acceptable : ${fr(p.ok[0])} à ${fr(p.ok[1])} ${p.u}.</p>`])]]
];
const guide = () => '<h2>Guide</h2><p class="muted">Des repères pour débuter. En cas de doute, montre tes mesures à un magasin spécialisé.</p>' + G.map(([t, l]) => `<h3>${t}</h3>${l.map(([q, a]) => `<details class="px"><summary>${q}</summary><div>${a}</div></details>`).join('')}`).join('');

/* ---------- météo du cyclage ---------- où en sont les bactéries, d'après les vrais tests ; la durée reste une estimation */
const boss = () => !window.EbiCloud?.mate; // seul le propriétaire de la cuve change ces réglages
const SKY = [
  ['brouillard', 'Brouillard', 'Sans test de nitrites, impossible de voir où tu en es.'],
  ['nuage', 'Ciel couvert', "Les premières bactéries s'installent. Les nitrites vont monter, c'est normal."],
  ['orage', 'Orage', "Les nitrites sont là : c'est le passage obligé. Ne fais rien de spécial, attends."],
  ['eclaircie', 'Éclaircies', 'Les nitrites redescendent. Tes bactéries font le travail !'],
  ['eclaircie', 'Bientôt le soleil', 'Nitrites à zéro. Il reste à confirmer, sans se presser.'],
  ['soleil', 'Grand soleil', 'Toutes les conditions sont réunies.']
];
function cycle() {
  const no = series('no2'), l = no[0], peak = Math.max(0, ...no.map(x => x.v)), d = day(), ok = l && level('no2', l.v) === 'ok', n3 = lastV('no3'); let i;
  if (conds().every(c => c.ok)) return {i: 5, lo: 0, hi: 0, l};
  if (!l) i = 0; else if (ok) i = peak > .1 || (d > 14 && n3?.v > 0) ? 4 : 1; else i = l.v < peak * .6 ? 3 : 2;
  const [a, b, mn, mx] = [[22, 42, 7, 14], [22, 42, 10, 21], [22, 42, 7, 21], [22, 36, 3, 14], [22, 30, 2, 7]][i], lo = Math.max(a - d, mn); return {i, lo, hi: Math.max(b - d, mx, lo + 3), l};
}
const span = (a, b) => { if (b <= 14) return `${a} à ${b} jours`; const x = Math.max(1, Math.round(a / 7)), y = Math.max(x + 1, Math.round(b / 7)); return `${x} à ${y} semaines`; };
function cycleSvg() {
  const W = 340, H = 150, d = day(), D = Math.max(42, d + 7), q = k => [...series(k)].reverse().map(e => ({x: dayOf(e.t), v: e.v})), nh = q('nh4'), no = q('no2'), M = Math.max(1, ...nh.map(p => p.v), ...no.map(p => p.v)) * 1.12;
  const X = x => 8 + (x - 1) / (D - 1) * (W - 16), Y = v => H - 24 - v / M * (H - 40), f = n => n.toFixed(1), ghost = (c, w) => 'M' + Array.from({length: 43}, (_, i) => { const x = 1 + i * (D - 1) / 42; return `${f(X(x))} ${f(Y(M * .74 * Math.exp(-(((x - c) / w) ** 2))))}`; }).join('L');
  const line = (p, col) => p.length ? `<path pathLength="1" class="cyl" d="M${p.map(a => `${f(X(a.x))} ${f(Y(a.v))}`).join('L')}" fill="none" stroke="${col}" stroke-width="4"/>` + p.map(a => `<rect x="${f(X(a.x) - 4)}" y="${f(Y(a.v) - 4)}" width="8" height="8" fill="${col}" stroke="#fbf7ec" stroke-width="2"/>`).join('') : '';
  return `<svg class="cyg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ammonium et nitrites mesurés depuis la mise en eau"><path d="${ghost(7, 6)}" fill="none" stroke="#e2402a" stroke-width="2" stroke-dasharray="2 5" opacity=".55"/><path d="${ghost(19, 8)}" fill="none" stroke="#1b3a7a" stroke-width="2" stroke-dasharray="2 5" opacity=".55"/><path d="M8 ${H - 23}H${W - 8}" stroke="#1b3a7a" stroke-width="2"/><path d="M${f(X(d))} 6V${H - 23}" stroke="#8a5200" stroke-width="2" stroke-dasharray="4 4"/>${line(nh, '#e2402a')}${line(no, '#1b3a7a')}<g font-family="Jersey 15,Hind,sans-serif" font-size="15" fill="#4d5f86"><text x="8" y="${H - 6}">Jour 1</text><text x="${W - 8}" y="${H - 6}" text-anchor="end">Jour ${D}</text>${d > 7 && d < D - 7 ? `<text x="${f(X(d))}" y="${H - 6}" text-anchor="middle" fill="#8a5200">Aujourd'hui</text>` : ''}</g></svg>`;
}
function cycleCard() {
  const c = cycle(), s = SKY[c.i], old = c.l ? since(c.l.t) : 0;
  return `<h3>La météo du cyclage</h3><div class="cy px"><div class="cyh"><i>${ico(s[0])}</i><div><b class="n">${s[1]}</b><p>${s[2]}</p></div></div>${c.i < 5 ? `<p class="cye">Encore <b class="n">${span(c.lo, c.hi)}</b>, à peu près</p>` : ''}${cycleSvg()}<p class="cyk"><span style="--c:#e2402a">NH₄</span><span style="--c:#1b3a7a">NO₂</span><span class="dot">allure habituelle</span></p></div>
  <p class="muted" style="margin-top:8px">${c.i === 0 ? 'Fais un test NO₂ pour avoir une vraie estimation.' : old > 4 ? `Ton dernier test NO₂ date de ${old} jours : refais-en un pour l'affiner.` : "C'est une estimation : chaque cuve a son rythme, et seuls tes tests décident."}</p>${c.i === 0 || old > 2 ? '<button class="gel green" data-do="test" style="margin-top:8px">Noter un test</button>' : ''}`;
}

/* ---------- réserves ---------- ce qu'il te reste, calculé depuis tes notes */
const STK = {
  aquasafe: ['AquaSafe', 'ml', s => log.filter(e => e.kind === 'eau' && e.t > s).reduce((a, e) => a + (+e.ml || 0), 0), 4],
  ...Object.fromEntries(['nh4', 'no2', 'no3', 'ph', 'gh', 'kh'].map(k => [k, [`Test ${P[k].s}`, 'tests', s => tests().filter(e => e.t > s && e.v?.[k] != null).length, 5]])),
  repas: ['Nourriture', 'repas', s => log.filter(e => e.kind === 'repas' && e.t > s).length, 5],
  filament: ['Filament', 'g', () => 0, 150]
};
function stockOf(k) { const r = cfg.stock?.[k]; if (!r) return null; const [n, u, use, low] = STK[k], left = Math.max(0, Math.round((r.q - use(r.at)) * 10) / 10), exp = r.exp ? Math.round((midnight(local(r.exp)) - midnight(Date.now())) / DAY) : null; return {k, n, u, left, pct: r.q ? Math.min(100, left / r.q * 100) : 0, low: left <= low, exp, old: exp != null && exp < 0, soon: exp != null && exp >= 0 && exp <= 30}; }
const stockBad = () => Object.keys(STK).map(stockOf).filter(s => s && (s.low || s.old || s.soon));
const stockSay = s => s.old ? 'Périmé : ses résultats ne sont plus fiables' : s.low ? (s.left ? `Plus que ${fr(s.left)} ${s.left <= 1 ? s.u.replace(/s$/, '') : s.u}` : 'Il n\'en reste plus') : s.soon ? `Périme dans ${s.exp} jour${s.exp > 1 ? 's' : ''}` : `${fr(s.left)} ${s.u}`;

/* ---------- le jour J ---------- la liste d'avant ; le pas à pas minuté prend la suite */
const PREP = [["Tests NH₄ et NO₂ à zéro, deux fois", 'À deux jours d\'écart'], ['Un récipient propre de 1 à 2 L', 'Jamais lavé au savon'], ["Un tuyau d'air fin", 'Pour le goutte-à-goutte'], ['Une épuisette fine', 'Les crevettes sont petites'], ['La mousse bleue bien en place', 'Devant la grille, côté gauche'], ['Un peu d\'eau de la cuve au magasin', 'Pour comparer avec la leur'], ['8 à 10 crevettes de la même couleur', 'Les couleurs mélangées donnent des petits bruns'], ['Trois heures devant toi', 'Chats hors de la pièce']];

/* ---------- la vie de Jackson ---------- */
const snail = () => cfg.snail || 'Escargot', snailDays = () => Math.max(0, since(local(cfg.snailT || '2027-01-01'))), portraits = () => log.filter(e => e.kind === 'portrait' && e.asset);
const snailAge = () => { const d = snailDays(); return d < 21 ? 'Tout petit' : d < 60 ? 'Jeune' : d < 120 ? 'Bien grand' : 'Le doyen de la cuve'; };
const SNAIL = (() => { const r = ['....oooo.......', '..oohhoooo..k.k', '.oohddddooo.b.b', '.ohdoooodoo.b.b', 'ooddoddoodoobbb', 'oodododdodobbkb', 'oodooooddoobbbb', '.ooddddoooobbb.', '..oooooooobbbb.', '.bbbbbbbbbbbb..', 'bbbbbbbbbbb....'], c = {o: '#dd9a4c', h: '#f3c585', d: '#a9662c', b: '#e9e0c4', k: '#14203f'}, at = (x, y) => (r[y] || '')[x] || '.'; let s = ''; for (let y = -1; y <= r.length; y++) for (let x = -1; x <= 15; x++) { const p = at(x, y); if (p !== '.') s += `<path d="M${x} ${y}h1v1h-1z" fill="${c[p]}"/>`; else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => at(x + i, y + j) !== '.')) s += `<path d="M${x} ${y}h1v1h-1z" fill="#1b3a7a"/>`; } return `<svg viewBox="-1 -1 17 13" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`; })();
const snailCard = () => !cfg.snail ? '' : `<h3>L'habitant de la vitre</h3><div class="team" style="grid-template-columns:1fr"><button class="px" data-do="jackson">${SNAIL}<span><b>${esc(snail())}</b><small>${snailAge()}, là depuis ${snailDays() < 1 ? "aujourd'hui" : `${snailDays()} jour${snailDays() > 1 ? 's' : ''}`}${cfg.snails ? `<br>${cfg.snails} petit${cfg.snails > 1 ? 's' : ''}` : ''}</small></span></button></div>`;
let picFor = null;
async function portrait(pic) { busy = true; try { const a = await assets.upload(pic); save({id: uid(), kind: 'portrait', t: Date.now(), asset: a.id, text: `Photo de ${snail()}`}); SFX.save(); toast(`Photo de ${snail()} ajoutée`); } catch (e) { toast(e?.message || "La photo n'a pas pu être envoyée"); } busy = false; DO.jackson(); }

/* ---------- atelier ---------- tes fabrications, étape par étape */
const SHOP = [
  {id: 'thermo', n: 'Thermomètre connecté', s: ['Pièces commandées', 'Pièces reçues', 'Câblage fait', 'Programme installé', 'Dans sa boîte'], d: 1, l: [['Le manuel en PDF', 'thermometre/manuel-thermometre-ebi.pdf'], ['Installer le programme', 'thermometre/']]},
  {id: 'cales', n: 'Cales du plexi', s: ['Dessin validé', 'Mesures prises', "Cale d'essai imprimée", 'Les quatre en place'], d: 1, l: []},
  {id: 'support', n: "Support d'iPhone", s: ['Mesures prises', 'Dessin validé', 'Imprimé', 'Photo de référence refaite'], d: 0, l: []}
];
const shop = () => [...SHOP, ...(cfg.shopX || []).map(x => ({id: x.id, n: x.n, s: ['Idée', 'Dessin', 'Imprimé', 'En place'], d: 1, l: [], mine: 1}))].map(p => ({...p, at: Math.max(cfg.shop?.[p.id] ?? p.d, p.id === 'thermo' && sonde?.seen ? 4 : 0)}));

/* ---------- récap du mois ---------- une carte à partager */
let recM = null, recFile = null;
function recData(m) {
  const a = new Date(m.y, m.m, 1).getTime(), b = new Date(m.y, m.m + 1, 1).getTime(), L = log.filter(e => e.t >= a && e.t < b), n = k => L.filter(e => e.kind === k), pics = shots().filter(e => e.t < b).sort((x, y) => x.t - y.t), inM = pics.filter(e => e.t >= a), last = inM[inM.length - 1], first = pics.filter(e => e.t < a).pop() || inM[0];
  const no = n('test').filter(e => e.v?.no2 != null).sort((x, y) => x.t - y.t), stamps = Object.entries(cfg.quests || {}).filter(([, t]) => t >= a && t < b).length + Object.values(cfg.tiers || {}).flat().filter(t => t >= a && t < b).length;
  return {t: new Date(m.y, m.m, 1).toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'}), first: first !== last ? first : null, last, no, stamps, tests: n('test').length, eau: n('eau').reduce((s, e) => s + (+e.l || 0), 0), photos: inM.length, b};
}
async function recDraw(c, m) {
  const x = c.getContext('2d'), W = 1080, H = 1350, d = recData(m), box = (X, Y, w, h, f = '#fbf7ec') => { x.fillStyle = '#122a5c'; x.fillRect(X - 9, Y, w + 18, h); x.fillRect(X, Y - 9, w, h + 18); x.fillStyle = f; x.fillRect(X, Y, w, h); }, txt = (t, X, Y, z, col = '#1b3a7a', al = 'center', fo = '"Jersey 15"') => { x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.font = `${z}px ${fo}`; x.fillText(t, X, Y); };
  try { await document.fonts.load('80px "Jersey 15"'); await document.fonts.load('80px "Dela Gothic One"'); } catch {}
  x.fillStyle = '#8fc3e6'; x.fillRect(0, 0, W, H); x.fillStyle = '#a9d2ec'; for (let j = 0; j < H; j += 36) for (let i = (j / 36 & 1) * 18; i < W; i += 36) { x.beginPath(); x.arc(i, j, 7, 0, 7); x.fill(); }
  { const s = .36, all = Object.values(K.LETTERS).flat(), put = (dx, dy, g, col) => { x.fillStyle = col; x.beginPath(); for (const [X, Y, r] of all) { const px = 170 + (X + dx - 468) * s, py = 100 + (Y + dy - 300) * s; x.moveTo(px + (r + g) * s, py); x.arc(px, py, (r + g) * s, 0, 7); } x.fill(); }; for (const n of [3, 2, 1]) { put(n * 7, n * 19, 11, '#122a5c'); put(n * 7, n * 19, 0, '#5fa4d3'); } put(0, 0, 11, '#122a5c'); put(0, 0, 0, '#fbf7ec'); }
  const T = d.t[0].toUpperCase() + d.t.slice(1); let z = 62; x.font = `${z}px "Dela Gothic One"`; while (x.measureText(T).width > 690 && z > 30) x.font = `${--z}px "Dela Gothic One"`; txt(T, 1020, 84, z, '#122a5c', 'right', '"Dela Gothic One"'); txt(`Jour ${Math.max(1, dayOf(Math.min(Date.now(), d.b - 1)))} de la cuve`, 1020, 148, 44, '#1b3a7a', 'right');
  const pic = async (e, X, Y, w, h, tag) => { box(X, Y, w, h, '#1b3a7a'); if (e) try { const im = new Image(); im.crossOrigin = 'anonymous'; const u = blob(e); im.src = /^https/.test(u) ? u + '&film=1' : u; await im.decode(); const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), a = w / k, b = h / k; x.drawImage(im, (im.naturalWidth - a) / 2, (im.naturalHeight - b) / 2, a, b, X, Y, w, h); } catch { txt('Photo indisponible', X + w / 2, Y + h / 2, 40, '#c9dcf0'); } if (tag) { x.font = '44px "Jersey 15"'; const q = x.measureText(tag).width + 36; box(X + 18, Y + h - 76, q, 54); txt(tag, X + 18 + q / 2, Y + h - 48, 44); } };
  if (d.first && d.last) { await pic(d.first, 60, 220, 462, 616, `Jour ${dayOf(d.first.t)}`); await pic(d.last, 558, 220, 462, 616, `Jour ${dayOf(d.last.t)}`); }
  else if (d.last || d.first) { const e = d.last || d.first; await pic(e, 60, 220, 960, 616, `Jour ${dayOf(e.t)}`); }
  else { box(60, 220, 960, 616, '#1b3a7a'); txt('Pas encore de photo', 540, 490, 76, '#fbf7ec'); txt('La première sera ton point de départ', 540, 570, 44, '#8fc3e6'); }
  [[d.tests, d.tests > 1 ? 'tests' : 'test'], [fr(d.eau) + ' L', "d'eau changée"], [d.photos, d.photos > 1 ? 'photos' : 'photo'], [d.stamps, d.stamps > 1 ? 'tampons' : 'tampon']].forEach(([a, b], i) => { const X = 60 + i * 246; box(X, 890, 222, 190); txt(String(a), X + 111, 962, String(a).length > 4 ? 78 : 100); txt(b, X + 111, 1038, b.length > 9 ? 36 : 42, '#4d5f86'); });
  box(60, 1130, 960, 160, '#1b3a7a'); const no = d.no, l1 = no.length > 1 ? `Nitrites : pic à ${fr(Math.max(...no.map(e => e.v.no2)))}, puis ${fr(no[no.length - 1].v.no2)} mg/L` : no.length ? `Nitrites : ${fr(no[0].v.no2)} mg/L` : cfg.shrimps ? `${cfg.shrimps} crevettes dans la cuve` : 'Cyclage en cours', l2 = [cfg.snail && `${cfg.snail}${cfg.snails ? ` et ${cfg.snails} petit${cfg.snails > 1 ? 's' : ''}` : ''}`, cfg.shrimps && no.length && `${cfg.shrimps} crevettes`].filter(Boolean).join(', ') || 'À suivre le mois prochain !'; txt(l1, 540, 1182, 58, '#fbf7ec'); txt(l2, 540, 1244, 44, '#8fc3e6');
  return new Promise(z => c.toBlob(b => z(b && new File([b], `ebi-${m.y}-${String(m.m + 1).padStart(2, '0')}.png`, {type: 'image/png'})), 'image/png'));
}

/* ---------- mode cadre ---------- l'heure, l'eau et la cuve, plein écran */
let cadre = false, lock = null, cadT = 0;
const cadSay = () => { const o = $('#cadre'); if (!o || !cadre) return; const n = new Date(), h = n.getHours(), v = live(), a = today(); $('#cad-h').textContent = `${h}:${String(n.getMinutes()).padStart(2, '0')}`; $('#cad-d').textContent = n.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'}); $('#cad-t').textContent = [v ? `${deg(v.v)} °C` : sonde?.seen ? 'Thermomètre muet' : '', `Jour ${day()}`].filter(Boolean).join('  ·  '); $('#cad-a').textContent = a.s === 'ok' ? '' : a.h; $('#cad-a').hidden = a.s === 'ok'; const m = n.getMinutes(); o.style.transform = `translate(${[0, 5, 9, 4][m % 4]}px,${[0, 7, 3, 9][(m >> 2) % 4]}px)`; document.body.classList.toggle('nuit', h >= 23 || h < 7); };
const cadLock = async () => { try { lock = cadre && !document.hidden ? await navigator.wakeLock?.request('screen') : null; } catch { lock = null; } };
function cadOn(v) { cadre = v; document.body.classList.toggle('cadre', v); $('#cadre').hidden = !v; $('#cad-x').hidden = true; clearInterval(cadT); if (v) { cadSay(); cadT = setInterval(cadSay, 5000); cadLock(); toast("Touche l'écran pour quitter", 3500); } else { document.body.classList.remove('nuit'); lock?.release?.().catch(() => {}); lock = null; } draw(); }
document.addEventListener('visibilitychange', () => { if (cadre) cadLock(); });
document.addEventListener('pointerup', e => { if (!cadre || e.target.id === 'cad-x') return; $('#cad-x').hidden = false; clearTimeout(cadOn.k); cadOn.k = setTimeout(() => { $('#cad-x').hidden = true; }, 4000); });
$('#cad-x').addEventListener('click', () => { SFX.back(); cadOn(false); });

const TXT = (id, n, v, more = '') => `<label class="f" for="${id}"><span>${n}</span><input id="${id}" value="${esc(v)}" autocomplete="off" ${more}></label>`;
Object.assign(DO, {
  reserves(k) {
    if (STK[k]) { const s = stockOf(k), r = cfg.stock?.[k], [n, u] = STK[k]; draft = {stk: k}; return open(`<h2>${n}</h2><p>${{ml: 'Lis ce qui reste dans la bouteille. Ebi retire la dose à chaque changement d\'eau.', tests: 'Combien de tests restent, à peu près ? La notice ou la boîte te le dit. Ebi en retire un à chaque test noté.', repas: 'À la louche, c\'est suffisant.', g: 'Une bobine neuve fait 1000 g. Après une impression, retire le poids que donne Bambu Studio.'}[u]}</p>${TXT('k-q', `Il me reste (${u})`, s ? fr(s.left) : '', 'inputmode="decimal"')}${u === 'g' ? '' : `<label class="f" for="k-e"><span>Date de péremption<small class="muted" style="display:block">Si elle est indiquée</small></span><input type="date" id="k-e" value="${esc(r?.exp || '')}"></label>`}<div class="foot"><button type="button" class="gel pale" data-do="reserves">Retour</button><button type="button" class="gel green" data-plus="stock">Enregistrer</button></div>${r ? '<p style="margin-top:12px"><button type="button" class="x" data-plus="unstock">Ne plus suivre</button></p>' : ''}`); }
    open(`<h2>Mes réserves</h2><p class="muted">${boss() ? 'Note une fois ce que tu as. Ensuite, Ebi compte tout seul avec tes tests et tes changements d\'eau.' : 'Calculées avec les notes de la cuve.'}</p><ul class="cond px" style="margin-top:12px">${Object.keys(STK).map(k => { const s = stockOf(k); return `<li><span>${STK[k][0]}<small class="${s && (s.low || s.old || s.soon) ? 'v-mid' : 'muted'}">${s ? stockSay(s) : 'Pas suivi'}</small>${s ? `<i class="lv" style="--w:${Math.max(3, s.pct)}%;--c:${s.low || s.old ? '#e2402a' : '#1b3a7a'}"></i>` : ''}</span>${boss() ? `<button type="button" class="gel ${s ? 'pale' : ''}" data-stk="${k}">${s ? 'Modifier' : 'Ajouter'}</button>` : ''}</li>`; }).join('')}</ul>`);
  },
  prep() {
    const t = cfg.prep || {}, n = PREP.filter((_, i) => t[i]).length, ok = conds().every(c => c.ok);
    open(`<h2>Préparer le jour J</h2><p class="muted">${n} sur ${PREP.length}. ${ok ? 'Les conditions du Suivi sont réunies.' : "La cuve n'est pas encore prête : prépare, mais n'achète pas."}</p><div class="opts cases">${PREP.map(([a, b], i) => `<button type="button" class="px" data-prep="${i}" aria-pressed="${!!t[i]}">${a}<small>${b}</small></button>`).join('')}</div><div class="foot"><button type="button" class="gel ${ok && n === PREP.length ? 'green' : 'pale'}" data-do="jour">Lancer le pas à pas</button></div>`);
  },
  jackson() {
    const p = portraits(), n = cfg.snails || 0;
    open(`<h2>${esc(snail())}</h2><div class="sna">${SNAIL}</div><div class="big"><div class="px"><b class="n">${snailDays()}</b>jour${snailDays() > 1 ? 's' : ''} avec toi</div><div class="px"><b class="n">${n}</b>petit${n > 1 ? 's' : ''} vu${n > 1 ? 's' : ''}</div></div><p>${snailAge()}. Il broute les algues et les restes, sans embêter les crevettes. Dans la cuve 3D, il grandit avec le temps.</p>
    ${boss() ? `<div class="foot"><button type="button" class="gel pale" data-plus="less" ${n ? '' : 'disabled'} style="flex:0 1 84px">− 1</button><button type="button" class="gel green" data-plus="more">J'ai vu un petit</button></div>` : ''}${n >= 8 ? '<p class="warn" style="margin-top:10px">Ça commence à faire du monde : nourris moins, et retire-en à la main si besoin.</p>' : ''}
    ${p.length ? `<div class="strip" style="margin-top:14px">${p.map(e => `<button type="button" data-por="${esc(e.id)}" aria-label="${esc(snail())}, ${nice(e.t)}"><img src="${blob(e)}" alt="" loading="lazy"><small>${nice(e.t)}</small></button>`).join('')}</div>` : ''}<div class="foot">${assets ? '<button type="button" class="gel" data-plus="portrait">Ajouter sa photo</button>' : ''}<button type="button" class="gel pale" data-plus="voir">Le voir</button></div>${boss() ? `<p class="muted" style="margin-top:12px">Son nom se change dans les réglages.</p>` : ''}`);
  },
  plantes() {
    setTab('cuve'); const auto = Math.round(Math.min(1, day() / 90) * 100), g = cfg.grow || {p: auto, t: auto};
    open(`<h2>Mes plantes</h2><p>Compare avec ta vraie cuve et règle la taille. Le décor suit ton doigt.</p><label for="g-p" style="display:block;margin-top:12px">Plante de fond</label><input type="range" id="g-p" min="0" max="100" value="${g.p}"><label for="g-t">Gazon</label><input type="range" id="g-t" min="0" max="100" value="${g.t}"><div class="foot"><button type="button" class="gel pale" data-plus="auto">Automatique</button><button type="button" class="gel green" data-plus="grow">Garder</button></div><p class="muted" style="margin-top:10px">En automatique, elles poussent avec l'âge de la cuve.</p>`);
  },
  async recap(m) {
    const n = new Date(), now = {y: n.getFullYear(), m: n.getMonth()}; recM = m?.y ? m : now; const cur = recM.y === now.y && recM.m === now.m, s0 = new Date(local(cfg.start)), first = recM.y * 12 + recM.m <= s0.getFullYear() * 12 + s0.getMonth(); recFile = null;
    open(`<h2>Récap du mois</h2><canvas id="rc" width="1080" height="1350" role="img" aria-label="La carte du mois, avec photos et chiffres"></canvas><div class="foot"><button type="button" class="gel pale" data-plus="before" ${first ? 'disabled' : ''}>Avant</button><button type="button" class="gel pale" data-plus="after" ${cur ? 'disabled' : ''}>Après</button></div><div class="foot" style="margin-top:9px"><button type="button" class="gel green" data-plus="share" disabled>Partager la carte</button></div>`);
    const c = $('#rc'); try { const f = await recDraw(c, recM); if (c.isConnected && f) { recFile = f; form.querySelector('[data-plus=share]').disabled = false; } } catch (e) { console.error(e); toast("La carte n'a pas pu être créée"); }
  },
  atelier() {
    open(`<h2>Mon atelier</h2><p class="muted">${boss() ? 'Touche une étape quand elle est faite.' : 'Les fabrications en cours.'}</p>${shop().map(p => `<div class="shop px"><div class="shh"><b class="n">${esc(p.n)}</b><span>${p.at >= p.s.length ? 'Fini !' : `${p.at} sur ${p.s.length}`}</span></div><div class="opts cases">${p.s.map((s, i) => `<button type="button" data-shop="${esc(p.id)}" data-at="${i + 1}" aria-pressed="${i < p.at}" ${boss() ? '' : 'disabled'}>${s}</button>`).join('')}</div>${window.EBI_WEB ? p.l.map(([a, u]) => `<a class="lnk" href="${u}" target="_blank" rel="noopener">${a}</a>`).join('') : ''}${p.mine && boss() ? `<button type="button" class="x" data-plus="rmshop" data-id="${esc(p.id)}">Retirer</button>` : ''}</div>`).join('')}${boss() ? `${TXT('sh-n', 'Nouvelle idée', '', 'maxlength="32" placeholder="Porte-fioles…"')}<div class="foot"><button type="button" class="gel" data-plus="addshop">Ajouter</button></div>` : ''}`);
  },
  cadre() { if (dlg.open) dlg.close(); setTab('cuve'); if (explore) $('#b-explore').click(); cadOn(true); }
});
function plusDo(a, b) {
  const st = (k, v) => { const s = {...cfg.stock}; if (v) s[k] = v; else delete s[k]; setCfg({stock: s}); DO.reserves(); };
  if (a === 'stock') { const q = parseFloat($('#k-q').value.replace(',', '.')); if (!(q >= 0 && q <= 99999)) { $('#k-q').focus(); return toast('Écris une quantité'); } SFX.save(); return st(draft.stk, {q, at: Date.now(), ...($('#k-e')?.value ? {exp: $('#k-e').value} : {})}); }
  if (a === 'unstock') return st(draft.stk, null);
  if (a === 'more' || a === 'less') { const n = Math.max(0, Math.min(99, (cfg.snails || 0) + (a === 'more' ? 1 : -1))); setCfg({snails: n}); a === 'more' ? SFX.coin() : SFX.blip(); return DO.jackson(); }
  if (a === 'portrait') { picFor = 'snail'; return $('#f-photo').click(); }
  if (a === 'voir') { dlg.close(); setTab('cuve'); return aquaView(true); }
  if (a === 'auto' || a === 'grow') { const g = a === 'grow' ? {p: +$('#g-p').value, t: +$('#g-t').value} : null; setCfg({grow: g}); dlg.close(); SFX.save(); return toast(g ? 'Tes plantes sont à jour' : 'Elles poussent toutes seules'); }
  if (a === 'before' || a === 'after') { const d = new Date(recM.y, recM.m + (a === 'after' ? 1 : -1), 1); return DO.recap({y: d.getFullYear(), m: d.getMonth()}); }
  if (a === 'share') { if (!recFile) return; if (navigator.canShare?.({files: [recFile]})) return void navigator.share({files: [recFile]}).catch(() => {}); const l = document.createElement('a'); l.href = URL.createObjectURL(recFile); l.download = recFile.name; return l.click(); }
  if (a === 'addshop') { const n = $('#sh-n').value.trim(); if (!n) return $('#sh-n').focus(); setCfg({shopX: [...(cfg.shopX || []), {id: 'x' + uid(), n}].slice(-12)}); SFX.save(); return DO.atelier(); }
  if (a === 'rmshop') { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } setCfg({shopX: (cfg.shopX || []).filter(x => x.id !== b.dataset.id)}); return DO.atelier(); }
  if (a === 'rmpor') { if (b.textContent !== 'Confirmer') { b.textContent = 'Confirmer'; return; } drop(b.dataset.id); return DO.jackson(); }
}
function plusTap(b) {
  const y = dlg.scrollTop, back = f => { f(); dlg.scrollTop = y; };
  if (b.dataset.plus) plusDo(b.dataset.plus, b);
  else if (b.dataset.stk) DO.reserves(b.dataset.stk);
  else if (b.dataset.prep) { const i = b.dataset.prep, p = {...cfg.prep}; if (p[i]) delete p[i]; else p[i] = 1; SFX.blip(); setCfg({prep: p}); back(() => DO.prep()); }
  else if (b.dataset.shop) { const p = shop().find(x => x.id === b.dataset.shop), n = +b.dataset.at, v = p.at === n ? n - 1 : n; setCfg({shop: {...cfg.shop, [p.id]: v}}); v === p.s.length ? SFX.quest() : SFX.blip(); back(() => DO.atelier()); }
  else if (b.dataset.por) { const e = portraits().find(x => x.id === b.dataset.por); if (e) open(`<h2>${nice(e.t)}</h2><img src="${blob(e)}" alt="${esc(snail())}" style="display:block;width:100%;max-height:52vh;object-fit:contain;margin-top:12px"><div class="foot"><button type="button" class="gel" data-do="jackson">Retour</button><button type="button" class="gel pale" data-plus="rmpor" data-id="${esc(e.id)}">Supprimer</button></div>`); }
  else return false;
  return true;
}
form.addEventListener('input', e => { if (e.target.id === 'g-p' || e.target.id === 'g-t') try { Scene3D.set({gp: +$('#g-p').value, gt: +$('#g-t').value}); } catch {} });

/* ---------- interactions ---------- */
const TABS = ['cuve', 'suivi', 'carnet', 'guide'];
function setTab(t) { tab = t; $('#app').dataset.tab = t; document.querySelectorAll('nav button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); draw(); }
function go(t, then) { if (t === tab) { then?.(); return; } SFX.pick(); K.wipe(() => { setTab(t); then?.(); }); }
$('#box').addEventListener('click', nextPage);
$('#b-ebi').addEventListener('click', () => { SFX.pick(); ebi(hello(), true); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || form.contains(b)) return;
  if (b.dataset.tab) return go(b.dataset.tab);
  if (b.dataset.do) return DO[b.dataset.do]();
  if (b.dataset.param) { param = b.dataset.param; return panel(); }
  if (b.dataset.del) { if (armed === b.dataset.del) { armed = null; drop(b.dataset.del); toast('Effacé'); } else { armed = b.dataset.del; panel(); } return; }
  if (b.dataset.part) return info(b.dataset.part);
  if (b.dataset.photo) return showPhoto(b.dataset.photo);
  if (b.id === 'b-photo') return DO.photo();
  if (b.dataset.stamp) return showStamp(b.dataset.stamp);
  if (b.dataset.fam) return showFam(b.dataset.fam);
  if (b.dataset.crev) return DO.fiche(b.dataset.crev);
  if (b.id === 'b-bell') return DO.cloche();
  if (b.id === 'b-view' && aqua) return aquaView(false);
  if (b.id === 'runp') return runView();
  if (b.id === 'b-view') { let w = false; try { w = Scene3D.view(); } catch {} SFX.pick(); b.setAttribute('aria-pressed', w); return; }
  if (b.id === 'b-set') DO.set();
  if (b.id === 'b-aqua') return aquaView(true);
  if (b.id === 'aq-x') return aquaView(false);
  if (b.id === 'aq-n' && mood >= 0) { SFX.pick(); mood = (mood + 1) % MOODS.length; return moodShow(); }
  if (b.id === 'b-moods' || b.id === 'b-rub') { setTab('cuve'); aquaView(true); if (b.id === 'b-moods') { mood = 0; moodShow(); } return; }
  if (b.id === 'aq-n') { SFX.pick(); try { if (!cfg.shrimps && !demo) { demo = true; Scene3D.set({shrimps: 8, colors: []}); $('#aq-t').textContent = 'Aperçu avec 8 crevettes'; b.textContent = 'Suivante'; } else Scene3D.next(); } catch {} return; }
  if (b.id === 'b-explore') { explore = !explore; b.setAttribute('aria-pressed', explore); insets(); }
});
$('#pins').innerHTML = Object.entries(INFO).filter(([, v]) => v[1]).map(([k, v]) => `<button data-part="${k}"><span class="px">${v[1]}</span></button>`).join('');
const pins = [...$('#pins').children];
try {
  Scene3D.init($('#c'), {wipe: wiped, pick: info, event: k => { if (tab !== 'cuve') return; SFX.miaou(); toast('Oups… ce n\'est pas moi.', 3000); found(k); }, frame: at => { if (!explore) return; for (const b of pins) { const p = at(b.dataset.part); b.hidden = !p; if (p) b.style.transform = `translate(${p.x}px,${p.y - 22}px)`; } }});
} catch (err) { console.error(err); $('#c').hidden = true; toast("La 3D ne s'affiche pas sur cet appareil, le reste fonctionne."); }
if (window.EbiCloud) addEventListener('load', () => EbiCloud.ready.then(() => { const c = /^#code=([A-Z0-9-]{8,9})$/i.exec(location.hash)?.[1]; if (c && !EbiCloud.on) setTimeout(() => teamView('join', c), 2600); }));
const start = d => { if (TABS.includes(d?.tab)) tab = d.tab; setTab(tab);
  const open = () => { try { Scene3D.intro(); } catch {} K.wipe(() => { $('#splash')?.remove(); setTimeout(draw, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1700); }); };
  setTimeout(open, 650); if (location.hash === '#cadre') setTimeout(() => DO.cadre(), 3600); if (d?.draft) { DO.test(); for (const k in d.draft) mark(k, d.draft[k]); } };
window.claude?.hot?.snapshot?.(() => ({tab, draft: dlg.open && $('#ok-test') ? draft : null}));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
form.addEventListener('keydown', e => { if (e.key === 'Enter' && /^cl-[mp]$/.test(e.target.id)) { e.preventDefault(); $('#cl-go').click(); } if (e.key === 'Enter' && e.target.id === 'q-ask') { e.preventDefault(); ask(e.target.value); } });
dlg.addEventListener('close', () => { camStop(); SFX.back(); draw(); });
addEventListener('resize', () => { panel(); insets(); });
setInterval(() => { if (!document.hidden && !dlg.open) { const y = $('#panel').scrollTop; draw(); $('#panel').scrollTop = y; } }, 60000);
document.fonts?.ready.then(insets);
connect(); connectAssets(); connectSample();
}

/* la case sous le doigt se colore ; dans le menu, on peut glisser d'une case à l'autre et lâcher sur la bonne */
{ let on = null, from = null; const SEL = '#menu button,.pick button,.opts button,#b-aqua,#b-ebi', aim = b => { if (b === on) return; on?.classList.remove('on'); on = b; b?.classList.add('on'); };
  addEventListener('pointerdown', e => { const b = e.target.closest?.(SEL); if (!b || b.disabled) return; aim(b); from = b.closest('#menu') ? b : null; if (from && b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); });
  addEventListener('pointermove', e => { if (from) aim(document.elementFromPoint(e.clientX, e.clientY)?.closest('#menu button') || null); });
  addEventListener('pointerup', () => { const b = on, f = from; from = null; aim(null); if (f && b && b !== f) b.click(); });
  addEventListener('pointercancel', () => { from = null; aim(null); }); }
