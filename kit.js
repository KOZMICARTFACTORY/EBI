// Boîte à outils rétro : icônes en pixels, transition en points, sons, texte qui s'écrit.
window.Kit = (() => {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const ICON = {
    cuve: '###########|#.........#|#..##..##.#|###..##..##|#.........#|#....#....#|#.........#|#..#....#.#|#.###..##.#|###########|###########',
    soleil: '.....#.....|.#...#...#.|..#.....#..|....###....|...#####...|##.#####.##|...#####...|....###....|..#.....#..|.#...#...#.|.....#.....',
    goutte: '.....#.....|....###....|....###....|...#####...|..#######..|..##.####..|.##.######.|.##.######.|.#########.|..#######..|....###....',
    crevette: '..#####..##|.#######.#.|###..##.##.|##...#####.|##.........|##.........|###...#.##.|.###.####..|..######.##|....##.....|...........',
    livre: '.####.####.|#....#....#|#.##.#.##.#|#....#....#|#.##.#.##.#|#....#....#|#.##.#.##.#|#....#....#|.####.####.|.....#.....|...........',
    cloche: '.....#.....|...#####...|..#######..|..##.####..|..##.####..|..#######..|.#########.|###########|...........|....###....|.....#.....',
    lampe: '...#####...|..#.....#..|.#..##...#.|.#.#.....#.|.#.......#.|..#.....#..|...#...#...|...#####...|...........|...#####...|....###....',
    reglages: '..##.......|##..#######|##..#######|..##.......|...........|.......##..|#######..##|#######..##|.......##..|...........|...........',
    image: '...........|###########|#.........#|#......##.#|#......##.#|#..#......#|#.###..#..#|#.#######.#|###########|...........|...........',
    large: '####...####|#.........#|#.........#|#...###...#|...#...#...|...#...#...|...#...#...|#...###...#|#.........#|#.........#|####...####',
    fiole: '...#####...|....#.#....|....#.#....|....#.#....|...#...#...|...#...#...|..#.....#..|..#######..|.#########.|.#########.|..#######..',
    seau: '..#######..|.#.......#.|#.........#|###########|#.........#|##.##.##.##|.#########.|.#########.|.#########.|..#######..|..#######..',
    bulle: '.#########.|#.........#|#.........#|#.#..#..#.#|#.........#|#.........#|.#########.|...##......|..##.......|..#........|...........',
    thermo: '....###....|...#...#...|...#...###.|...#.#.#...|...#.#.###.|...#.#.#...|...#.#.###.|..#.###.#..|..#.###.#..|..#.....#..|...#####...',
    alerte: '.....#.....|....###....|....###....|...##.##...|...##.##...|..###.###..|..###.###..|.#########.|.####.####.|###########|...........',
    photo: '...........|...####....|###########|#.........#|#...###..##|#..#...#..#|#..#...#..#|#...###...#|#.........#|###########|...........',
    repas: '...........|..#..#..#..|...........|#....#....#|...........|###########|###########|.#########.|.#########.|..#######..|...........',
    mousse: '...........|.#########.|##.###.####|####.###.##|#.####.####|###.###.###|##.####.###|####.##.###|.#########.|...........|...........',
    brouillard: '...........|...#####...|..#######..|...........|###########|...........|.#########.|...........|###########|...........|..#######..',
    nuage: '...........|...........|....####...|...######..|..########.|.#########.|###########|###########|.#########.|...........|...........',
    orage: '....####...|..#######..|.#########.|###########|.#########.|.....###...|....###....|...#####...|.....##....|....##.....|....#......',
    eclaircie: '...#...#...|.#.........|....###...#|...#####...|..###.####.|..##.######|.#.########|..#########|.##########|..########.|...........',
    loupe: '..####.....|.#....#....|#..#...#...|#.#....#...|#......#...|#......#...|.#....#....|..#####....|......###..|.......###.|........##.'
  };
  const path = k => ICON[k].split('|').map((r, y) => [...r].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('');
  document.querySelectorAll('svg[data-i]').forEach(s => { s.setAttribute('viewBox', '0 0 11 11'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path fill="currentColor" shape-rendering="crispEdges" d="${path(s.dataset.i)}"/>`; });

  /* transition : une colonne d'eau en pixels monte, tramée de points sur ses bords, avec ses bulles */
  const cv = document.getElementById('wipe'), g = cv.getContext('2d'), PX = 6, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; let run = 0;
  const pearl = (cx, cy, r) => { // bulle ronde en gros pixels, cernée d'indigo
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d > r + .4) continue; g.fillStyle = d > r - .7 ? '#1b3a7a' : r > 2 && x + y < -r * .55 && d < r - 1.4 ? '#fffdf6' : r > 2 ? '#d5e8f2' : '#fffdf6'; g.fillRect(Math.round(cx) + x, Math.round(cy) + y, 1, 1); }
  };
  function wipe(mid) {
    const id = ++run; if (calm) { mid(); return; }
    const W = cv.width = Math.ceil(innerWidth / PX), H = cv.height = Math.ceil(innerHeight / PX), band = 20, im = g.createImageData(W, H), px = new Uint32Array(im.data.buffer), water = 0xffe6c38f, deep = 0xffdcb47a;
    const up = [...Array(Math.round(W / 2.4))].map(() => ({x: Math.random() * W, o: Math.random() * 34 - 13, r: 1 + Math.random() ** 1.6 * 6 | 0, w: Math.random() * 6, end: Math.random() < .5}));
    let seen = null, e = 0, done = false; const A = 430, B = 520, end = () => { if (!done) { done = true; mid(); } };
    const step = t => {
      if (id !== run) { end(); return; } e += seen === null ? 0 : Math.min(t - seen, 40); seen = t; /* une image en retard ralentit la vague au lieu de la faire sauter */ const a = Math.min(1, e / A), o = Math.max(0, (e - A) / B); if (e >= A) end();
      if (o >= 1) { g.clearRect(0, 0, W, H); return; }
      const top = H + band - a * (H + band * 2), bot = H + band - o * (H + band * 2);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = Math.sin(x * .16 + t * .006) * 3, th = (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16, k = Math.min((y - top - v) / band + .5, (bot + v - y) / band + .5);
        px[y * W + x] = k > th ? x % 8 < 2 && (y + (x >> 3) % 2 * 4) % 8 < 2 ? deep : water : 0;
      }
      g.putImageData(im, 0, 0);
      for (const u of up) pearl(u.x + Math.sin(t * .008 + u.w) * 2, (u.end ? bot : top) + u.o, u.r);
      requestAnimationFrame(step);
    };
    [0, 90, 190, 420, 520].forEach(d => setTimeout(S.bubble, d)); requestAnimationFrame(step); setTimeout(end, 3000);
  }

  /* sons : petites ondes carrées, fabriquées sur place */
  let ac = null, on = true, amb = 0;
  const wake = () => { if (!on) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} };
  addEventListener('pointerup', wake, true); addEventListener('keydown', wake, true);
  function tone(f, d = .06, type = 'square', v = .025, at = 0, f2 = f) {
    if (!on || !ac || ac.state !== 'running') return; const t = ac.currentTime + at, o = ac.createOscillator(), a = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d);
  }
  const S = {
    blip: () => tone(620 + Math.random() * 90, .035, 'square', .012), pick: () => { tone(880, .05); tone(1320, .07, 'square', .022, .05); }, back: () => tone(520, .08, 'square', .02, 0, 330),
    save: () => [660, 880, 1175].forEach((f, i) => tone(f, .1, 'triangle', .07, i * .07)), quest: () => [523, 659, 784, 698, 880, 1047].forEach((f, i) => tone(f, i === 5 ? .4 : .11, 'square', .026, i * .11)),
    bubble: () => tone(260 + Math.random() * 200, .12, 'sine', .05, 0, 700 + Math.random() * 500)
  };
  setInterval(() => { if (!document.hidden && amb && Math.random() < .3) { S.bubble(); if (Math.random() < .5) setTimeout(S.bubble, 130); } }, 900);

  S.dring = () => { for (let i = 0; i < 14; i++) tone(i % 2 ? 1180 : 1480, .05, 'triangle', .06, i * .055 + (i > 6 ? .5 : 0)); };
  S.miaou = () => { tone(520, .16, 'sawtooth', .04, 0, 860); tone(860, .3, 'sawtooth', .04, .15, 430); };
  S.coin = () => { for (let i = 0; i < 6; i++) { tone(988, .06, 'square', .02, i * .13); tone(1319, .12, 'square', .02, i * .13 + .06); } };
  S.clic = () => { tone(1900, .03, 'square', .04); tone(300, .06, 'square', .05, .05); };
  S.disco = () => [0, .25, .5, .75, 1, 1.25, 1.5, 1.75].forEach((t, i) => { tone(110, .1, 'square', .04, t); tone([330, 392, 440, 392][i % 4], .12, 'square', .03, t + .12); });
  S.jazz = () => [[0, 262], [.22, 330], [.44, 392], [.66, 494], [.88, 440], [1.1, 392], [1.32, 330], [1.54, 392], [1.76, 294], [1.98, 349], [2.2, 440], [2.42, 523], [2.64, 494], [2.86, 392], [3.08, 330], [3.3, 262]].forEach(([t, f], i) => { tone(f, .2, 'triangle', .055, t * 1.6); if (i % 2 === 0) tone(f / 4, .3, 'triangle', .08, t * 1.6); });
  S.purr = () => { for (let i = 0; i < 16; i++) tone(i % 8 < 4 ? 58 : 50, .05, 'sawtooth', .05, i * .07, 44); };
  S.stamp = () => { tone(150, .16, 'triangle', .22, .42, 48); tone(90, .1, 'square', .05, .42, 40); };

  /* texte lettre par lettre ; la fin est déjà en place, invisible, pour que rien ne bouge */
  let tw = null; const plain = s => s.replace(/[₀-₉]/g, c => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c));
  function type(el, head, text) {
    clearInterval(tw?.t); head = plain(head); text = plain(text); const n = head.length + text.length; let i = calm ? n : 0;
    const put = () => { const a = Math.min(i, head.length), b = Math.max(0, i - head.length), B = document.createElement('b'), mk = (s, h) => { const u = document.createElement('u'); u.textContent = s; h.append(u); }; el.textContent = ''; B.append(head.slice(0, a)); mk(head.slice(a), B); el.append(B, document.createElement('br'), text.slice(0, b)); mk(text.slice(b), el); };
    const stop = () => { clearInterval(tw.t); i = n; put(); tw.busy = false; }; tw = {busy: i < n, stop}; put();
    if (i < n) tw.t = setInterval(() => { i += 1; if (i % 3 === 0) S.blip(); if (i >= n) stop(); else put(); }, 24);
  }
  const icon = k => `<svg viewBox="0 0 11 11" aria-hidden="true"><path fill="currentColor" d="${path(k)}"/></svg>`;
  /* lettres du logo : chapelets de bulles [x, y, rayon] */
  const LETTERS = {"e":[[187.5,318,35],[210.2,318,40.5],[233,318,36.7],[255.7,318,36.3],[278.5,318,39.4],[301.2,318,38.2],[324,318,37],[346.7,318,39.5],[369.5,318,39.5],[369.5,317.3,38.3],[368.3,292.1,39.1],[360.4,269.1,38.8],[346.2,250.1,39.9],[326.9,236.4,36.5],[303.8,229.1,37.2],[278.7,228.7,39.2],[253.5,235.3,39.2],[230.1,248.3,35.3],[210.1,266.9,39.1],[195.1,289.5,37.8],[186.2,314.6,40.5],[184.1,340.2,39.8],[188.9,364.5,35.7],[200.3,385.6,38.1],[217.3,401.9,40.5],[238.8,412.3,39.1],[263.2,416,38.9],[288.6,412.7,38.5]],"b":[[500.4,140,43.5],[497,164.1,43.5],[493.7,188.2,40.2],[490.3,212.3,40],[486.9,236.4,43],[483.5,260.5,40],[480.2,284.5,38.9],[476.8,308.6,39.8],[473.4,332.7,40.6],[470,356.8,39.8],[466.7,380.9,43.6],[463.3,405,41.3],[623,336,42.4],[614.3,363.5,43.3],[597,387.2,38.4],[573.5,404,39.6],[547,411.7,41.4],[521,409.1,41.1],[499.1,396.7,40.5],[484.1,376,39.2],[478.2,350,43.5],[482.1,322,38.3],[495.3,296,40.2],[516.1,275.4,40.1],[541.5,262.9,42],[568.2,260.3,43.5],[592.6,268,41.1],[611.3,284.8,39],[621.9,308.5,40.4],[623,336,39.7]],"i":[[731.3,262,40.2],[728.4,282.9,40.5],[725.5,303.7,40],[722.6,324.6,41.2],[719.6,345.4,41.7],[716.7,366.3,39.4],[713.8,387.1,43.4],[710.9,408,40.7]],"d":[[746.2,156,37]]};
  /* Ebi, 26 x 14 pixels, tournée vers la droite */
  const SHRIMP = [
    '......................A...', '....................AA....', '........RRRRR......A...AAA', '......LRRRLRRLR...A..AA...', '....RRLRRRLRRLRRRRAAA.....', '...RRLRRRRLRRLRRRRRR......', '..RRLRRRRRLRRLRRRKRRR.....',
    '..RLRRWWWWLWWLRRRRRRRRD...', '.RRRR.......WWRRRRRRR.....', '.RLR.........DRWWWWD......', 'RRR.........D.D.D.D.......', 'RRL........D..D..D.D......', 'L.RR......................', 'L..L......................'];
  const lit = (h, t) => { const n = parseInt(h.slice(1), 16); return '#' + [16, 8, 0].map(s => { const v = n >> s & 255; return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0'); }).join(''); };
  function sprite(c) {
    const C = {R: c, D: lit(c, -.35), L: lit(c, .42), W: lit(c, .78), K: '#14203f', A: '#1b3a7a'}, at = (x, y) => (SHRIMP[y] || '')[x] || '.', P = {}; for (let y = -1; y <= 14; y++) for (let x = -1; x <= 26; x++) { const p = at(x, y), q = p !== '.' ? C[p] : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => 'RLWK'.includes(at(x + i, y + j))) ? '#1b3a7a' : 0; if (q) P[q] = (P[q] || '') + `M${x} ${y}h1v1h-1z`; }
    return `<svg viewBox="-1 -1 28 17" shape-rendering="crispEdges" aria-hidden="true">${Object.entries(P).map(([f, d]) => `<path fill="${f}" d="${d}"/>`).join('')}</svg>`;
  }
  /* tampons à l'encre : quêtes en indigo, niveaux en bronze, argent et or */
  const INK = 'currentColor', P = 'fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round"', use = (x, y, s, a = '') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M344 226q8-78 60-112M372 248q24-50 72-68" stroke="${INK}" stroke-width="16" fill="none" stroke-linecap="round"/><use href="#l-e" fill="${INK}" ${a}/><circle cx="318" cy="258" r="24" fill="#fbf7ec"/><path d="M262 318H372" stroke="#fbf7ec" stroke-width="13" transform="translate(-20 42)"/></g>`;
  const PIC = {
    goutte: `<path d="M100 44c24 30 34 46 34 64a34 34 0 0 1-68 0c0-18 10-34 34-64z" fill="${INK}"/><path d="M80 108a20 20 0 0 0 15 19" stroke="#fbf7ec" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    vague: `<g ${P} stroke-width="8"><path d="M46 78q13.500-16 27 0t27 0 27 0 27 0M46 99q13.500-16 27 0t27 0 27 0 27 0M46 120q13.500-16 27 0t27 0 27 0 27 0"/></g><circle cx="100" cy="52" r="10" fill="${INK}"/>`,
    photo: `<path d="M54 66h22l8-12h32l8 12h22v62H54z" fill="${INK}"/><circle cx="100" cy="96" r="20" fill="none" stroke="#fbf7ec" stroke-width="6"/><circle cx="100" cy="96" r="8" fill="#fbf7ec"/>`,
    fiole: `<path d="M88 48h24M92 48v30l-26 44q-5 10 6 10h56q11 0 6-10l-26-44V48" ${P} stroke-width="8"/><path d="M80 106h40l9 16q3 6-4 6H75q-7 0-4-6z" fill="${INK}"/><circle cx="128" cy="62" r="6" fill="${INK}"/><circle cx="140" cy="46" r="4" fill="${INK}"/>`,
    voile: `<path d="M96 46v62H58zM106 58v50h34zM52 116h96l-14 18H66z" fill="${INK}"/>`,
    zero: `<path d="M100 46c22 28 32 42 32 60a32 32 0 0 1-64 0c0-18 10-32 32-60z" ${P} stroke-width="8"/><path d="M85 106l11 12 20-25" ${P} stroke-width="8"/>`,
    torii: `<path d="M46 58q54 13 108 0l-4 17q-50 8-100 0zM58 87h84v10H58z" fill="${INK}"/><path d="M70 74v60M130 74v60" stroke="${INK}" stroke-width="12"/>`,
    niveau: `<path d="M56 52h88v78H56z" ${P} stroke-width="8"/><path d="M60 88q10-10 20 0t20 0 20 0 20 0v38H60z" fill="${INK}"/><path d="M100 56v20m-8-8l8 9 8-9" ${P} stroke-width="6"/>`,
    mousse: `<rect x="58" y="50" width="84" height="80" rx="10" fill="${INK}"/><g fill="#fbf7ec"><circle cx="78" cy="70" r="6"/><circle cx="104" cy="64" r="4"/><circle cx="124" cy="78" r="7"/><circle cx="92" cy="92" r="8"/><circle cx="118" cy="108" r="5"/><circle cx="74" cy="114" r="5"/></g>`,
    bol: `<path d="M52 88h96q-4 42-48 42T52 88z" fill="${INK}"/><g fill="${INK}"><circle cx="82" cy="72" r="7"/><circle cx="104" cy="64" r="7"/><circle cx="122" cy="75" r="6"/></g>`,
    pur: `<path d="M100 42l13 27 30 4-22 21 6 30-27-15-27 15 6-30-22-21 30-4z" fill="${INK}"/><path d="M88 90l9 10 17-21" stroke="#fbf7ec" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    jours: `<path d="M56 58h88v72H56z" ${P} stroke-width="8"/><path d="M56 58h88v20H56z" fill="${INK}"/><path d="M76 46v18M124 46v18" ${P} stroke-width="8"/><g fill="${INK}"><circle cx="76" cy="94" r="5"/><circle cx="100" cy="94" r="5"/><circle cx="124" cy="94" r="5"/><circle cx="76" cy="114" r="5"/><circle cx="100" cy="114" r="5"/></g>`,
    plume: `<path d="M136 44q-52 4-68 62l-8 26 24-10q52-18 52-78z" fill="${INK}"/><path d="M118 66L66 126" stroke="#fbf7ec" stroke-width="5"/>`,
    patte: `<g fill="${INK}"><ellipse cx="100" cy="110" rx="27" ry="22"/><ellipse cx="66" cy="84" rx="11" ry="15"/><ellipse cx="88" cy="62" rx="11" ry="16"/><ellipse cx="114" cy="62" rx="11" ry="16"/><ellipse cx="136" cy="84" rx="11" ry="15"/></g>`,
    sapin: `<path d="M100 40l24 32h-12l20 26h-14l20 26H62l20-26H68l20-26H76zM92 124h16v14H92z" fill="${INK}"/>`,
    combine: `<path d="M50 78q50-44 100 0l-8 14-20-8v-10q-22-8-44 0v10l-20 8z" fill="${INK}"/><path d="M70 128q4-32 18-36h24q14 4 18 36z" fill="${INK}"/><circle cx="100" cy="110" r="10" fill="none" stroke="#fbf7ec" stroke-width="6"/>`,
    ecran: `<path d="M50 52h100v66H50z" ${P} stroke-width="9"/><path d="M76 132h48" ${P} stroke-width="9"/>${use(46, 28, .16)}`,
    cadre: `<path d="M58 44h84v92H58z" ${P} stroke-width="9"/><path d="M66 124l22-34 14 18 12-14 20 30z" fill="${INK}"/><circle cx="118" cy="68" r="8" fill="${INK}"/>`,
    note: `<path d="M82 44l56-10v72" ${P} stroke-width="9"/><path d="M82 44v74M82 60l56-10" ${P} stroke-width="9"/><ellipse cx="68" cy="120" rx="17" ry="13" fill="${INK}"/><ellipse cx="124" cy="108" rx="17" ry="13" fill="${INK}"/>`,
    tete: `<path d="M62 48l20 14q18-6 36 0l20-14v44q0 38-38 38T62 92z" fill="${INK}"/><g fill="#fbf7ec"><circle cx="84" cy="88" r="6"/><circle cx="116" cy="88" r="6"/><path d="M94 102h12l-6 8z"/></g>`,
    eclair: `<path d="M112 38L64 98h28l-10 44 54-64h-30z" fill="${INK}"/>`,
    boule: `<circle cx="100" cy="92" r="40" fill="${INK}"/><path d="M100 36v16M62 82h76M62 102h76M88 54q-12 38 0 76M112 54q12 38 0 76" stroke="#fbf7ec" stroke-width="4" fill="none"/><path d="M100 36v16" stroke="${INK}" stroke-width="6"/>`,
    chute: `<path d="M50 62h52v14H50z" fill="${INK}"/><g transform="translate(78 62) rotate(38 40 40) scale(.62)"><path d="M62 48l20 14q18-6 36 0l20-14v44q0 38-38 38T62 92z" fill="${INK}"/></g><path d="M112 46v14M128 42v18" ${P} stroke-width="6"/>`,
    piece: `<circle cx="100" cy="90" r="42" fill="${INK}"/><rect x="88" y="78" width="24" height="24" fill="#fbf7ec"/><circle cx="100" cy="90" r="34" fill="none" stroke="#fbf7ec" stroke-width="4"/>`,
    fete: `<g ${P} stroke-width="7"><path d="M100 88V46M100 88l36-22M100 88l36 22M100 88v42M100 88l-36 22M100 88L64 66"/></g><circle cx="100" cy="88" r="9" fill="${INK}"/>`,
    lune: `<path d="M118 44a46 46 0 1 0 28 66 40 40 0 0 1-28-66z" fill="${INK}"/><circle cx="136" cy="64" r="5" fill="${INK}"/>`,
    ebi: use(24, 10, .262), mue: `<g opacity=".999">${use(2, 26, .2, 'opacity="0"').replace(/<circle.*?\/><path d="M262.*?\/>/, '')}<use href="#l-e" transform="translate(0 26) scale(.2)" fill="none"/><circle cx="58" cy="90" r="25" ${P} stroke-width="5" stroke-dasharray="1 9"/></g>` + use(66, 24, .215),
    bebe: [[38, 34], [88, 28], [62, 62], [22, 74], [104, 70]].map(([x, y]) => use(x, y, .115)).join('')
  };
  PIC.mue = `<circle cx="64" cy="92" r="24" ${P} stroke-width="5" stroke-dasharray="1 9"/>` + use(62, 22, .215);
  const pol = (n, r1, a, r2) => [...Array(n)].map((_, i) => { const t = a + i / n * 6.2832, q = i % 2 ? r2 : r1; return (100 + q * Math.cos(t)).toFixed(1) + ',' + (100 + q * Math.sin(t)).toFixed(1); }).join(' ');
  const EDGE = ['<circle cx="100" cy="100" r="94" stroke-width="6"/>', `<polygon points="${pol(44, 97, 0, 90)}" stroke-width="5"/>`, `<polygon points="${pol(8, 98, .3927, 98)}" stroke-width="6"/>`, `<polygon points="${pol(36, 99, 0, 86)}" fill="${INK}" stroke="none"/><circle cx="100" cy="100" r="82" fill="#fbf7ec" stroke-width="3"/>`];
  function stamp({pic, jp, fr, date, i, ink = '#1b3a7a', edge}) {
    return `<svg viewBox="0 0 200 200" style="color:${ink}" role="img" aria-label="Tampon ${fr}, ${date}"><g filter="url(#ink)" transform="rotate(${[-7, 5, -3, 8, -5, 4][i % 6]} 100 100)"><g fill="none" stroke="${INK}">${EDGE[edge ?? i % 3]}<circle cx="100" cy="100" r="64" stroke-width="3"/></g><g font-family="Dela Gothic One,sans-serif" fill="${INK}" text-anchor="middle" letter-spacing="1"><text font-size="${edge === 3 ? 13 : fr.length > 12 ? 14.5 : 16.5}"><textPath href="#arc-h" startOffset="50%">${fr}</textPath></text><text font-size="${date.length > 14 ? 11 : 13.5}"><textPath href="#arc-b" startOffset="50%">${date}</textPath></text></g><g transform="translate(100 86) scale(.84) translate(-100 -92)">${PIC[pic]}</g><text x="100" y="152" font-family="Hiragino Kaku Gothic ProN,Hiragino Sans,Noto Sans CJK JP,Noto Sans JP,sans-serif" font-weight="800" font-size="${jp.length > 3 ? 16 : 19}" fill="${INK}" text-anchor="middle" letter-spacing="2">${jp}</text></g></svg>`;
  }
  return {LETTERS, SHRIMP, sprite, stamp, icon, wipe, type, sound: S, skip: () => tw?.busy ? (tw.stop(), true) : false, set(o) { on = o.sound; amb = o.ambient; if (!on && ac) ac.suspend(); }};
})();
