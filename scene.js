// La cuve en 3D, façon console 64 bits : peu de polygones, textures 32 px floues, basse résolution, 30 images/s.
// Unités : centimètres. Cuve 21 x 20 x 29, avant = +z, décante arrière derrière z = -10.
window.Scene3D = (() => {
  const T = window.THREE, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let R, scene, cam, canvas, W = 1, H = 1, insT = 0, insB = 0;
  let yaw = -.42, pitch = .2, zoom = 1, vy = 0, yawTo = null, idle = 0;
  let onPick = () => {}, onFrame = () => {};
  const V = () => new T.Vector3(), picks = [], anchors = {}, S = {day: 1, status: 'unknown', light: true, shrimps: 0, plant: 'inconnue', drop: 0, colors: [], babies: 0, decor: [], look: 'peint', sky: 'heure', place: 'salon', cats: true, wx: '', milk: 0, alg: 0, clear: 0, scrub: 0, esc: false, escD: 0, escN: 0, gp: null, gt: null};
  let SAL = null, wide = 0, wideTo = 0; const MID = .09; let cl = 0, clTo = 0, fol = 0;
  const L = {}, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);

  const tex = (n, f, rx = 1, ry = 1) => {
    const c = document.createElement('canvas'); c.width = c.height = n;
    f(c.getContext('2d'), n);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t;
  };
  const speck = (cols, n = 32, px = 2) => (g, s) => {
    for (let y = 0; y < s; y += px) for (let x = 0; x < s; x += px) { g.fillStyle = cols[rnd() * cols.length | 0]; g.fillRect(x, y, px, px); }
  };
  // halos calculés directement en pixels : Safari brouille les canvas (anti-pistage) et y laissait des points turquoise
  const glow = (n, stops) => {
    const S4 = stops.map(([o, c]) => { const q = c[0] === '#' ? new T.Color(c).toArray().map(v => v * 255).concat(1) : c.match(/[\d.]+/g).map(Number); return [o, q]; }), d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot(x + .5 - n / 2, y + .5 - n / 2) / (n / 2)); let i = 1; while (i < S4.length - 1 && S4[i][0] < r) i++;
      const [a, A] = S4[i - 1], [b, B] = S4[i], k = clamp((r - a) / (b - a), 0, 1);
      for (let j = 0; j < 4; j++) d[(y * n + x) * 4 + j] = Math.round((A[j] + (B[j] - A[j]) * k) * (j === 3 ? 255 : 1));
    }
    const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
  };
  const mat = (color, map, o = {}) => new T.MeshLambertMaterial({color, map: map || null, ...o});
  const mesh = (geo, m, x = 0, y = 0, z = 0, part) => {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z);
    if (part) { o.userData.part = part; picks.push(o); } return o;
  };
  const box = (w, h, d, m, x, y, z, part) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, part);
  const soilY = (x, z) => 3.6 + (10 - z) / 20 * 3.7 + Math.sin(x * .55) * .28 + Math.cos(z * .6 + x * .3) * .25;

  function world() {
    const W = L.world = new T.Group(); scene.add(W);
    const sc = document.createElement('canvas'); sc.width = 128; sc.height = 1024; L.skyC = sc.getContext('2d');
    L.skyT = new T.CanvasTexture(sc); L.skyT.wrapS = T.RepeatWrapping; L.skyT.repeat.set(16, 1); L.skyT.generateMipmaps = false; L.skyT.minFilter = T.LinearFilter;
    scene.add(L.skyM = new T.Mesh(new T.SphereGeometry(420, 16, 12), new T.MeshBasicMaterial({map: L.skyT, side: T.BackSide, fog: false})));
    L.sea = tex(32, (g, n) => {
      g.fillStyle = '#12a5e6'; g.fillRect(0, 0, n, n);
      for (let i = 0; i < 26; i++) { g.fillStyle = ['#3cc6f4', '#0b8fd6', '#8be6ff'][i % 3]; g.fillRect(rnd() * n, rnd() * n, 3 + rnd() * 6, 2); }
    }, 26, 26);
    const sea = mesh(new T.PlaneGeometry(800, 800), L.seaM = new T.MeshBasicMaterial({map: L.sea}), 0, -34, 0); sea.rotation.x = -Math.PI / 2; W.add(sea);
    const grass = tex(32, (g, n) => {
      g.fillStyle = '#5fd23a'; g.fillRect(0, 0, n, n); g.fillStyle = '#4cbf2c'; g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16);
      for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#8bea4e' : '#3dae27'; g.fillRect(rnd() * n, rnd() * n, 1, 2); }
    }, 5, 5);
    const far = grass.clone(); far.needsUpdate = true; far.repeat.set(8, 4);
    // îlot sous la cuve
    const top = mesh(new T.CylinderGeometry(33, 31, 4, 18), [mat(0x9be870, grass), mat(0xffffff, grass), mat(0x55aa33)], 0, -2.6, -2); W.add(top);
    const rock = tex(32, speck(['#b98350', '#a8713f', '#c99563', '#966234'], 32, 4), 6, 2);
    W.add(mesh(new T.CylinderGeometry(30.5, 13, 26, 11, 2), mat(0xffffff, rock), 0, -17.4, -2));
    // collines au loin
    [[-120, -36, -170, 70, .55], [30, -40, -230, 100, .5], [150, -36, -150, 62, .6], [-190, -38, 30, 80, .5], [180, -38, 90, 80, .55], [-60, -38, 190, 90, .5], [90, -38, 210, 60, .6]].forEach(([x, y, z, r, k]) => {
      const h = mesh(new T.SphereGeometry(r, 12, 8), mat(0xd6ffd0, far), x, y, z); h.scale.y = k; W.add(h);
    });
    // ombres rondes, arbres-boules, barrière, chemin, panneau, plateformes flottantes
    const blobM = new T.MeshBasicMaterial({map: glow(32, [[0, 'rgba(8,40,20,.6)'], [.7, 'rgba(8,40,20,.42)'], [1, 'rgba(8,40,20,0)']]), transparent: true, depthWrite: false});
    const shade = (x, z, w, d = w, y = -.5) => { const q = mesh(new T.PlaneGeometry(w, d), blobM, x, y, z); q.rotation.x = -Math.PI / 2; W.add(q); return q; }; L.shade = shade;
    shade(0, -2.5, 40, 44); L.masSh = shade(0, 0, 9, 9, -.42);
    const leaf = tex(32, speck(['#2fae2b', '#3fc936', '#27952a', '#62dd45'], 32, 4), 3, 2), wood = tex(16, (g, n) => { for (let y = 0; y < n; y++) { g.fillStyle = ['#c58a4c', '#b57a3e', '#d39a5a', '#a86e35'][(y / 2 | 0) % 4]; g.fillRect(0, y, n, 1); } }, 1, 1);
    [[30, 10, .8], [-29, 12, .9]].forEach(([x, z, k]) => { const t = new T.Group(); t.add(mesh(new T.CylinderGeometry(1, 1.4, 6, 6), mat(0xffffff, wood), 0, 3, 0), mesh(new T.SphereGeometry(4.6, 8, 6), mat(0xffffff, leaf), 0, 9.5, 0)); t.scale.setScalar(k); t.position.set(x, -.6, z); W.add(t); shade(x, z, 11 * k); });
    [[-150, -5, -165], [-110, 0, -150], [40, 12, -205], [75, 6, -190], [150, 0, -120], [130, 2, -160]].forEach(([x, y, z]) => { W.add(mesh(new T.SphereGeometry(8, 7, 5), mat(0xffffff, leaf), x, y + 9, z), mesh(new T.CylinderGeometry(1.8, 2.2, 14, 5), mat(0xffffff, wood), x, y, z)); });
    for (let i = 0; i < 11; i++) { const a = 3.5 + i * .27, x = Math.sin(a) * 30, z = Math.cos(a) * 30 - 2, p = new T.Group(); p.add(box(1.1, 5, 1.1, mat(0xffffff, wood), 0, 2.2, 0), mesh(new T.ConeGeometry(1, 1.1, 4), mat(0xfff1cf), 0, 5.2, 0)); if (i < 10) p.add(box(7.6, .8, .5, mat(0xffffff, wood), 4, 3.3, 0), box(7.6, .8, .5, mat(0xffffff, wood), 4, 1.6, 0)); p.position.set(x, -.6, z); p.rotation.y = a + .135; p.scale.x = 1; W.add(p); }
    const st = tex(16, speck(['#efe3c4', '#dccda8', '#e6d8b5'], 16, 4));
    [[-3, 16.5, 2.6], [3.4, 19, 2.9], [-1.6, 22.6, 2.7], [4.2, 25.6, 2.4]].forEach(([x, z, q]) => W.add(mesh(new T.CylinderGeometry(q, q, .5, 7), mat(0xffffff, st), x, -.45, z)));
    const sign = new T.Group(), sT = tex(128, (g, n) => { g.fillStyle = '#c58a4c'; g.fillRect(0, 0, n, n); g.fillStyle = '#d9a363'; g.fillRect(6, 6, n - 12, n - 12); g.fillStyle = '#6b3f1c'; g.font = '700 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ebi', n / 2, n / 2 + 2); });
    sign.add(box(.9, 5, .9, mat(0xffffff, wood), 0, 2.4, 0), box(7, 4.6, .9, mat(0xffffff, sT), 0, 6, .2)); sign.position.set(-19, -.6, 13); sign.rotation.y = -.3; W.add(sign); L.sign = sign; shade(-19, 13, 8);
    L.plat = [[-54, 6, -66, 9], [52, 16, -84, 11], [-34, 30, -110, 8]].map(([x, y, z, q]) => { const p = new T.Group(); p.add(mesh(new T.CylinderGeometry(q, q * .92, 3, 9), [mat(0x9be870, grass), mat(0xffffff, grass), mat(0x55aa33)], 0, 0, 0), mesh(new T.CylinderGeometry(q * .9, 1, q * 1.1, 8), mat(0xffffff, rock), 0, -q * .55 - 1.4, 0), mesh(new T.SphereGeometry(q * .42, 7, 5), mat(0xffffff, leaf), 0, q * .75, 0), mesh(new T.CylinderGeometry(q * .1, q * .13, q * .5, 5), mat(0xffffff, wood), 0, q * .3, 0)); p.position.set(x, y, z); p.userData.y = y; W.add(p); return p; });
    // fleurs
    const pet = [0xffffff, 0xd6efff, 0x9ad2ff];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * 6.283 + rnd() * .2, r = 24 + rnd() * 6, f = new T.Group();
      f.add(mesh(new T.CylinderGeometry(.12, .12, 1.8, 4), mat(0x2f9e2a), 0, .9, 0));
      f.add(mesh(new T.SphereGeometry(.85, 5, 3), mat(pet[i % 3]), 0, 2, 0)); f.add(mesh(new T.SphereGeometry(.4, 5, 3), mat(0xfff0b8), 0, 2.45, 0));
      f.position.set(Math.cos(a) * r, -.6, Math.sin(a) * r - 2); W.add(f);
    }
    // nuages et soleil
    const cloud = v => { const k = document.createElement('canvas'); k.width = 256; k.height = 140; const g = k.getContext('2d'), top = [[[52, 88, 30], [92, 62, 38], [142, 52, 44], [190, 74, 34], [220, 94, 24]], [[44, 92, 24], [84, 70, 34], [128, 76, 30], [168, 58, 38], [212, 88, 28]], [[60, 84, 32], [110, 58, 42], [160, 70, 36], [206, 92, 24]]][v], put = (dy, col) => { g.fillStyle = col; g.beginPath(); top.forEach(([x, y, r]) => { g.moveTo(x + r, y + dy); g.arc(x, y + dy, r, 0, 7); }); g.fill(); }; put(9, '#cfe6f5'); put(0, '#ffffff'); const t = new T.CanvasTexture(k); t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; };
    L.clouds = []; L.cloudMs = [0, 1, 2].map(v => new T.SpriteMaterial({map: cloud(v), depthWrite: false, fog: false}));
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .3, s = new T.Sprite(L.cloudMs[i % 3]), k = 88 + (i * 37) % 44; s.scale.set(k, k * 140 / 256, 1); s.position.set(Math.cos(a) * 285, 52 + (i % 3) * 38, Math.sin(a) * 285); s.renderOrder = -1; W.add(s); L.clouds.push(s); }
    const sun = new T.Sprite(new T.SpriteMaterial({map: glow(64, [[0, '#fff'], [.16, '#fffbe0'], [.3, 'rgba(255,246,170,.55)'], [1, 'rgba(255,255,255,0)']]), blending: T.AdditiveBlending, depthWrite: false, fog: false}));
    sun.scale.set(170, 170, 1); sun.position.set(120, 150, -280); W.add(sun); L.sun = sun;
    L.moon = new T.Sprite(new T.SpriteMaterial({map: tex(64, (g) => { g.fillStyle = 'rgba(200,215,255,.22)'; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); g.fillStyle = '#fffbe2'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill(); g.fillStyle = '#e6dfc0'; [[26, 26, 4], [38, 34, 5], [28, 40, 3]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); }), depthWrite: false, fog: false}));
    L.moon.scale.set(64, 64, 1); L.moon.position.set(70, 112, -300); W.add(L.moon);
  }

  /* heure du soleil, latitude de Laval (48° N) : 1 = plein jour, 0 = nuit ; warm = aube et crépuscule */
  function sunlight() {
    if (S.sky === 'jour') return [1, 0];
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60, n = Math.round((d - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1;
    const dec = .409 * Math.sin(6.2832 * (284 + n) / 365), half = Math.acos(clamp(-Math.tan(.839) * Math.tan(dec), -1, 1)) * 12 / Math.PI, noon = 12.05 - d.getTimezoneOffset() / 60;
    const e = half - Math.abs(h - noon); return [clamp(e / 1.4 + .5, 0, 1), clamp(1 - Math.abs(e) / 1.1, 0, 1)];
  }
  const DAY = ['#0a6fe0', '#27a5f7', '#9be6ff', '#e9fdff'], DUSK = ['#1a5cc0', '#5aa8ee', '#bfe2fb', '#fff4e6'], NIGHT = ['#071a4a', '#0e3a8c', '#2a6cc8', '#6fb0ee'];
  function paintSky() {
    const [d, w] = sunlight(), key = d.toFixed(2) + w.toFixed(2); if (L.skyK === key) return; L.skyK = key; L.day = d; L.dusk = w;
    const mix = i => new T.Color(NIGHT[i]).lerp(new T.Color(DAY[i]), d).lerp(new T.Color(DUSK[i]), w * .85), c = [0, 1, 2, 3].map(mix), g = L.skyC, n = 1024;
    const r = g.createLinearGradient(0, 0, 0, n); [0, .3, .47, .53].forEach((o, i) => r.addColorStop(o, '#' + c[i].getHexString())); r.addColorStop(1, '#' + c[2].getHexString()); g.fillStyle = r; g.fillRect(0, 0, 128, n);
    g.globalAlpha = (1 - d) * .95; g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const x = (i * 53) % 128, y = 90 + (i * 97) % 360, q = i % 5 ? 2 : 4; g.fillRect(x, y, q, q); } g.globalAlpha = 1; L.skyT.needsUpdate = true;
    scene.fog.color.copy(c[3]); L.seaM.color.set(0x4a86d6).lerp(new T.Color(0xffffff), d).lerp(new T.Color(0xe4f2ff), w * .4); L.cloudMs.forEach(m => m.color.set(0x7fa6de).lerp(new T.Color(0xffffff), d));
    L.hemi.intensity = .56 + d * .22; L.hemi.color.set(0xb4d4ff).lerp(new T.Color(0xffffff), d); L.dir.intensity = .16 + d * .34; L.sun.material.opacity = d; L.sun.visible = d > .05; L.moon.visible = d < .5;
  }

  /* décors gagnés avec les quêtes */
  const DECOR = {
    palmier(g) { g.position.set(-21, -.6, -17); let x = 0; for (let i = 0; i < 6; i++) { const t = mesh(new T.CylinderGeometry(1 - i * .08, 1.2 - i * .08, 3.6, 6), mat(i % 2 ? 0xc98f55 : 0xb67c43), x, 1.7 + i * 3.3, 0); t.rotation.z = -.06 * i; x += .25 * i; g.add(t); } for (let i = 0; i < 7; i++) { const p = new T.Group(), l = mesh(leafGeo(1.9, 11, -.0), mat(0x7fe04a, null, {side: T.DoubleSide, emissive: 0x0d4010}), 0, 0, 0); l.rotation.x = 1.75; p.add(l); p.rotation.y = i * .9; p.position.set(x, 21, 0); g.add(p); } },
    canard(g) { g.position.set(-62, -31, -70); g.scale.setScalar(5); const y = mat(0xffffff); const b = mesh(new T.SphereGeometry(2, 8, 6), y, 0, .7, 0); b.scale.set(1.3, .75, 1); g.add(b, mesh(new T.SphereGeometry(1.1, 8, 6), y, 1.7, 2.7, 0)); const k = mesh(new T.ConeGeometry(.5, 1.2, 5), mat(0xff8a1f), 3, 2.6, 0); k.rotation.z = -1.57; g.add(k); for (const s of [-1, 1]) g.add(mesh(new T.SphereGeometry(.2, 5, 4), mat(0x111122), 2.4, 3, s * .7)); g.userData.f = t => { g.position.y = -31 + Math.sin(t * 1.2) * 1.4; g.rotation.y = Math.sin(t * .2) * .6; }; },
    parasol(g) { g.position.set(20, -.6, 13); g.rotation.z = -.14; g.add(mesh(new T.CylinderGeometry(.28, .28, 13, 5), mat(0xffffff), 0, 6.5, 0)); for (let i = 0; i < 8; i++) g.add(mesh(new T.CylinderGeometry(.1, 7, 3, 2, 1, false, i * .7854, .7854), mat(i % 2 ? 0xffffff : 0x2f8dee, null, {side: T.DoubleSide}), 0, 13, 0)); const t = box(5, .25, 9, mat(0xffffff), 5, .3, 3); t.rotation.y = .3; g.add(t); },
    moulin(g) { g.position.set(23, -.6, -19); g.add(mesh(new T.CylinderGeometry(2.8, 4.2, 15, 8), mat(0xffffff), 0, 7.5, 0), mesh(new T.ConeGeometry(3.6, 4, 8), mat(0x2f8dee), 0, 17, 0), box(2, 3.6, .4, mat(0x2f8dff), 0, 1.8, 3.9)); const w = new T.Group(); w.position.set(0, 14, 3.6); for (let i = 0; i < 4; i++) { const p = new T.Group(); p.add(box(2, 8.5, .25, mat(i % 2 ? 0xcfe9ff : 0xffffff), .7, 5, 0)); p.rotation.z = i * 1.5708; w.add(p); } w.add(mesh(new T.SphereGeometry(.8, 6, 5), mat(0x1464c0), 0, 0, .3)); g.add(w); g.rotation.y = -.35; g.userData.f = t => { w.rotation.z = t * .7; }; },
    lanternes(g) { const gm = new T.SpriteMaterial({map: glow(32, [[0, 'rgba(255,240,205,.75)'], [1, 'rgba(255,235,190,0)']]), blending: T.AdditiveBlending, depthWrite: false}); [[-16, 14], [16, 18], [-24, -4], [27, 3], [0, 25]].forEach(([x, z]) => { g.add(mesh(new T.CylinderGeometry(.25, .3, 6, 5), mat(0x7a4a2a), x, 2.4, z), mesh(new T.SphereGeometry(1.5, 7, 5), mat(0xfff3d6, null, {emissive: 0x8a7a50}), x, 6.4, z)); const s = new T.Sprite(gm); s.position.set(x, 6.4, z); s.scale.setScalar(12); g.add(s); }); g.userData.f = () => { gm.opacity = 1 - (L.day ?? 1) * .85; }; },
    torii(g) { g.position.set(-25, -.6, 1); g.rotation.y = .75; const m = mat(0xf0564a); g.add(mesh(new T.CylinderGeometry(.7, .85, 15, 7), m, -4.5, 7.5, 0), mesh(new T.CylinderGeometry(.7, .85, 15, 7), m, 4.5, 7.5, 0), box(12, 1, 1, m, 0, 11, 0), box(15, 1.3, 1.6, m, 0, 14.6, 0), box(16.4, .7, 2, mat(0x25304a), 0, 15.6, 0), box(1.2, 2.6, .8, mat(0xffd92e), 0, 12.8, .3)); },
    cerisier(g) { g.position.set(26, -.6, -4); g.add(mesh(new T.CylinderGeometry(.8, 1.4, 9, 6), mat(0x8a5229), 0, 4.5, 0)); [[0, 12, 0, 4.6], [-3.4, 10, 1.5, 3.2], [3.4, 10.4, -1, 3.4], [.8, 10, 3.4, 3], [-.6, 14.8, -1.4, 3]].forEach(([x, y, z, q], i) => g.add(mesh(new T.IcosahedronGeometry(q, 1), mat(i % 2 ? 0xffffff : 0xffe2ee, null, {emissive: 0x282028}), x, y, z))); },
    montgolfiere(g) { g.position.set(-62, 74, -170); for (let i = 0; i < 8; i++) g.add(mesh(new T.SphereGeometry(16, 2, 9, i * .7854, .7854), mat(i % 2 ? 0xffffff : 0x2f8dee, null, {emissive: 0x101828}), 0, 0, 0)); g.add(mesh(new T.ConeGeometry(10, 12, 8, 1, true), mat(0xffffff, null, {side: T.DoubleSide}), 0, -14, 0), box(6, 5, 6, mat(0xa8713f), 0, -25, 0)); g.children[8].rotation.x = Math.PI; g.userData.f = t => { g.position.y = 74 + Math.sin(t * .4) * 5; g.rotation.y = t * .12; }; },
    arc(g) { g.position.set(10, -30, -250); [0xffffff, 0xd9f0ff, 0xb0deff, 0x86c8ff, 0x5aaef5, 0x3a90e6].forEach((c, i) => g.add(mesh(new T.TorusGeometry(150 - i * 6, 3.1, 4, 28, Math.PI), new T.MeshBasicMaterial({color: c, transparent: true, opacity: .5, depthWrite: false, fog: false}), 0, 0, 0))); },
    voilier(g) { g.position.set(74, -33, -95); g.scale.setScalar(4); const h = mesh(new T.CylinderGeometry(2.2, 1.2, 1.6, 6), mat(0x1464c0), 0, .6, 0); h.scale.x = 2; g.add(h, mesh(new T.CylinderGeometry(.14, .14, 9, 5), mat(0xffffff), 0, 5.5, 0)); const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute([.3, 2, 0, .3, 9.6, 0, 4.4, 2, 0, -.3, 2, 0, -.3, 8, 0, -3, 2, 0], 3)); q.computeVertexNormals(); g.add(mesh(q, mat(0xffffff, null, {side: T.DoubleSide, emissive: 0x555555}), 0, 0, 0)); g.userData.f = t => { g.rotation.z = Math.sin(t * .9) * .06; g.position.x = 74 + Math.sin(t * .05) * 30; }; }
  };
  function decor() { L.dec = L.dec || {}; if (S.place !== 'ilot') return; for (const k of S.decor) if (DECOR[k] && !L.dec[k]) { const g = L.dec[k] = new T.Group(); DECOR[k](g); L.world.add(g); if (L.paints) { const rot = k === 'moulin' ? g.children.filter(o => o.isGroup) : []; paint(g, rot, .62); rot.forEach(o => paint(o, [], .62)); } } for (const k in L.dec) L.dec[k].visible = S.decor.includes(k); }

  function tank() {
    const g = L.tank = new T.Group(); scene.add(g);
    const ink = mat(0x202226); g.add(box(23.6, 3.1, 1, ink, 0, .6, 10.9), box(23.6, 3.1, 1, ink, 0, .6, -15.9), box(1, 3.1, 27.8, ink, -11.4, .6, -2.5), box(1, 3.1, 27.8, ink, 11.4, .6, -2.5), box(22, .4, 26, ink, 0, -.8, -2.5));
    // sol
    const sg = new T.BoxGeometry(20.6, 1, 19.6, 14, 1, 14), p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? soilY(p.getX(i), p.getZ(i)) : .15);
    sg.computeVertexNormals();
    g.add(mesh(sg, mat(0xffffff, tex(64, (c, n) => { c.fillStyle = '#4a3a2c'; c.fillRect(0, 0, n, n); for (let i = 0; i < 420; i++) { const x = rnd() * n, y = rnd() * n; c.fillStyle = '#33271d'; c.beginPath(); c.arc(x + .5, y + .7, 1.7, 0, 7); c.fill(); c.fillStyle = ['#6d5945', '#7c6751', '#5b4938', '#87725b'][rnd() * 4 | 0]; c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.fill(); } }, 4, 4)), 0, 0, 0, 'sol')); anchors.sol = [6, 4.2, 9.5];
    // bois
    const bark = tex(32, (c, n) => { for (let x = 0; x < n; x += 2) { c.fillStyle = ['#6e4c33', '#53371f', '#80603f', '#3f2818', '#5e3f29'][rnd() * 5 | 0]; c.fillRect(x, 0, 2, n); } }, 3, 1);
    bark.rotation = Math.PI / 2;
    // deux racines : la plate et trouée au fond à gauche, la petite en travers devant à droite
    const root = (pts, rs, flat, seed) => { const c = new T.CatmullRomCurve3(pts.map(a => new T.Vector3(...a))), n = 36, k = 18, t = new T.TubeGeometry(c, n, 1, k), q = t.attributes.position, v = new T.Vector3(); for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), u = i / n * (rs.length - 1), a = u | 0, r = rs[a] + ((rs[a + 1] ?? rs[a]) - rs[a]) * (u - a); for (let j = 0; j <= k; j++) { const m = i * (k + 1) + j, e = j % k / k * 6.283; v.fromBufferAttribute(q, m).sub(o); const w = r * (1 + .16 * Math.sin(e * 3 + seed + i * .12) + .1 * Math.sin(e * 7 + i * .5 + seed) + .07 * Math.sin(i * 1.9 + e)); v.multiplyScalar(w); v.y *= flat; v.add(o); q.setXYZ(m, v.x, v.y, v.z); } } t.computeVertexNormals(); g.add(mesh(t, mat(0xffffff, bark), 0, 0, 0, 'bois')); };
    const hole = (x, y, z, r, ry, rx) => { const h = mesh(new T.SphereGeometry(r, 12, 8), mat(0x1a100a), x, y, z, 'bois'); h.scale.set(1, .8, .35); h.rotation.set(rx, ry, 0); g.add(h); };
    root([[4.4, 8.500, -4.6], [2.4, 7.9, -4], [-.4, 7.4, -3.2], [-3, 6.3, -1.4], [-5.4, 5, 1.6], [-6.4, 4.2, 4.2]], [.35, 1.7, 2.2, 2, 1.5, .5], .72, 1); root([[1.6, 9, -5], [-.6, 9.3, -4.2], [-3, 8.2, -3]], [.3, 1.05, .4], .8, 4); hole(2.3, 7.7, -2.45, .85, .25, -.2);
    root([[-.6, 5, 4.4], [1.6, 5.2, 4.6], [4.4, 5.3, 5], [6.6, 5.8, 5], [8.6, 5.9, 4.6]], [.3, .85, 1.15, 1.7, 1.5], .85, 2.4); hole(6.2, 5.9, 6.6, .55, 0, 0); anchors.bois = [-1, 9.500, -3];
    // plantes
    const leafT = tex(32, (c, n) => { const r = c.createLinearGradient(0, n, 0, 0); r.addColorStop(0, '#6fae2c'); r.addColorStop(1, '#a5d64a'); c.fillStyle = r; c.fillRect(0, 0, n, n); c.fillStyle = '#d3ec86'; c.fillRect(15, 0, 2, n); c.fillStyle = 'rgba(70,125,30,.45)'; for (const x of [5, 10, 21, 26]) c.fillRect(x, 0, 1, n); });
    L.leafM = mat(0xffffff, leafT, {side: T.DoubleSide, emissive: 0x0d3a10});
    L.plant = new T.Group(); g.add(L.plant); anchors.plante = [6.5, 14, -4];
    L.tuft = new T.InstancedMesh(new T.SphereGeometry(.4, 7, 4), mat(0xffffff, null, {emissive: 0x1c3a06}), 640);
    const m4 = new T.Matrix4(), qq = new T.Quaternion(), spots = [], greens = [0xb4e04a, 0x9ccf38, 0xc8ec66, 0x86bb30];
    for (let i = 0; i < 640; i++) { const w = i < 210, e = rnd() * 6.283, q = Math.sqrt(rnd()), x = w ? -4.9 + Math.cos(e) * q * 3.2 : -9.8 + rnd() * 14, z = w ? 6 + Math.sin(e) * q * 2.7 : 9.4 - rnd() * 11; spots.push([x, z, Math.hypot(x + 4.9, (z - 6) * 1.15) + rnd() * .5, w ? (1 - q * .6) * rnd() * 2.3 : rnd() * .6]); }
    spots.sort((a, b) => a[2] - b[2]).forEach(([x, z, , h], i) => { const s = .75 + rnd() * .6; qq.setFromEuler(new T.Euler(rnd() - .5, 0, rnd() - .5)); m4.compose(new T.Vector3(x, soilY(x, z) + .3 + h, z), qq, new T.Vector3(s, s * .42, s)); L.tuft.setMatrixAt(i, m4); L.tuft.setColorAt(i, new T.Color(greens[i % 4])); });
    L.tuft.userData.part = 'tapis'; picks.push(L.tuft); g.add(L.tuft); anchors.tapis = [-7, 4.6, 7];
    // paroi et décante
    const dark = mat(0x2b3036), black = mat(0x1c2126, tex(16, speck(['#fff', '#999', '#ccc'], 16, 2), 3, 3));
    g.add(box(20.8, 28, .4, mat(0x2b3036), 0, 14, -10.1));
    // grille à fentes en haut à gauche, la mousse bleue se devine derrière
    g.add(box(7.2, 3, .16, mat(0x2fa3bd, tex(16, speck(['#fff', '#8fd3e0', '#c9eef4'], 16, 2), 3, 2)), -3, 25.7, -9.86, 'mousse')); for (let i = 0; i < 18; i++) g.add(box(.17, 3.2, .16, mat(0x23282d), -6.6 + i * .424, 25.7, -9.72, 'mousse')); g.add(box(7.4, .22, .18, mat(0x23282d), -3, 25.7, -9.7, 'mousse')); anchors.mousse = [-3, 25.5, -9.4]; g.children.forEach(o => { if (o.userData.part === 'mousse') o.userData.paint = true; });
    g.add(box(.45, 27.6, 4.6, dark, 0, 13.9, -12.6));
    // gauche, de haut en bas : ouate, mousses noires, billes de céramique
    g.add(box(9.4, 4.4, 4, mat(0xffffff, tex(16, speck(['#fff', '#f2f8fb', '#dfeaf0'], 16, 3), 2, 2)), -5.2, 18.6, -12.6, 'ouate')); anchors.ouate = [-5.2, 18.6, -15.2];
    g.add(box(9.4, 4.1, 4, black, -5.2, 14.1, -12.6, 'filtre')); g.add(box(9.4, 4.1, 4, black, -5.2, 9.8, -12.6, 'filtre')); anchors.filtre = [-5.2, 12, -15.2];
    const bead = new T.SphereGeometry(.85, 6, 4), cer = [mat(0xfff3df), mat(0xead9c0)];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) for (let z = 0; z < 3; z++) g.add(mesh(bead, cer[(x + y + z) % 2], -9.1 + x * 1.56 + (y % 2) * .3, 1.4 + y * 1.6, -14 + z * 1.45, 'billes')); anchors.billes = [-5.2, 4, -15.2];
    // droite : pompe au fond, chauffage à côté
    g.add(mesh(new T.CylinderGeometry(.8, .8, 15, 7), mat(0xffd9c2, null, {emissive: 0x5a1a00}), 3, 12, -12.8, 'chauffage')); g.add(mesh(new T.CylinderGeometry(1, 1, 3, 7), mat(0x20262c), 3, 21, -12.8, 'chauffage')); g.add(mesh(new T.SphereGeometry(.4, 5, 4), new T.MeshBasicMaterial({color: 0xff3b2f}), 3, 21, -13.9, 'chauffage')); anchors.chauffage = [3, 18, -15.2];
    g.add(box(4.6, 5, 3.6, mat(0x2a3138), 7.4, 3.4, -12.6, 'pompe')); g.add(mesh(new T.CylinderGeometry(.55, .55, 19, 6), mat(0x39434c), 7.4, 15, -12.6, 'pompe'));
    const noz = mesh(new T.CylinderGeometry(.6, .8, 4.6, 6), mat(0x39434c), 7.4, 25, -9.6, 'pompe'); noz.rotation.x = 1.25; g.add(noz); anchors.pompe = [7.4, 25, -8];
    // rampe LED
    L.ledM = new T.MeshBasicMaterial({color: 0xffffff});
    { const alu = mat(0xe9ecee), blk = mat(0x24272b), sh = new T.Shape(); sh.moveTo(-9.6, 24.5); sh.lineTo(-8.5, 24.5); sh.lineTo(-8.5, 34); sh.quadraticCurveTo(-8.4, 36.2, -6, 36.3); sh.lineTo(-3.6, 36.3); sh.lineTo(-3.6, 37.2); sh.lineTo(-6.4, 37.2); sh.quadraticCurveTo(-9.500, 37, -9.6, 34); const arm = mesh(new T.ExtrudeGeometry(sh, {depth: 3.4, bevelEnabled: false, curveSegments: 10}), alu, 0, 0, -3.7, 'lampe'); g.add(arm, box(.25, 10, 3.5, blk, -9.8, 31, -2, 'lampe'), box(1.8, 3.4, 4.6, mat(0xc9ced2), -11, 27.6, -2, 'lampe'), box(1.4, 1, 1, mat(0xf4f6f7), -7.6, 27.2, -2, 'lampe'));
      g.add(box(10.6, .8, 6.4, blk, 1.2, 37.2, -2, 'lampe'), box(10.6, .5, 6.6, alu, 1.2, 36.6, -2, 'lampe'), box(9.4, .3, 5, L.ledM, 1.2, 36.25, -2, 'lampe')); anchors.lampe = [1.2, 37.6, 0]; }
    // rayons
    const ray = tex(32, (c, n) => { const r = c.createLinearGradient(0, 0, 0, n); r.addColorStop(0, 'rgba(255,255,225,.55)'); r.addColorStop(1, 'rgba(255,255,225,0)'); c.fillStyle = r; c.beginPath(); c.moveTo(11, 0); c.lineTo(21, 0); c.lineTo(31, n); c.lineTo(1, n); c.fill(); });
    L.rays = new T.Group();
    [-4, 1, 6].forEach((x, i) => L.rays.add(mesh(new T.PlaneGeometry(9, 22), new T.MeshBasicMaterial({map: ray, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide}), x, 15, -4 + i * 3))); g.add(L.rays);
    // eau
    L.waterM = new T.MeshBasicMaterial({color: 0x35c8ff, transparent: true, opacity: .2, depthWrite: false});
    const w = mesh(new T.BoxGeometry(20.7, 25.6, 24.8), L.waterM, 0, 13, -2.5); w.renderOrder = 3; g.add(w); L.water = w;
    const st = tex(32, (c, n) => { c.fillStyle = 'rgba(120,225,255,.55)'; c.fillRect(0, 0, n, n); for (let i = 0; i < 18; i++) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(rnd() * n, rnd() * n, 5, 2); } }, 2, 2);
    L.surfT = st; L.surf = mesh(new T.PlaneGeometry(20.7, 24.8, 8, 8), new T.MeshBasicMaterial({map: st, transparent: true, side: T.DoubleSide, depthWrite: false}), 0, 25.9, -2.5); L.surf.rotation.x = -Math.PI / 2; L.surf.renderOrder = 4; g.add(L.surf);
    // verre et arêtes brillantes
    const shine = tex(64, (c, n) => { c.clearRect(0, 0, n, n); c.fillStyle = 'rgba(255,255,255,.34)'; c.beginPath(); c.moveTo(6, 0); c.lineTo(24, 0); c.lineTo(0, 34); c.lineTo(0, 9); c.fill(); c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.moveTo(29, 0); c.lineTo(34, 0); c.lineTo(0, 48); c.lineTo(0, 41); c.fill(); });
    const gm = new T.MeshBasicMaterial({map: shine, transparent: true, depthWrite: false});
    [[0, 0, 10.1, 21], [10.6, Math.PI / 2, -2.5, 25], [-10.6, -Math.PI / 2, -2.5, 25]].forEach(([x, r, z, wd]) => { const q = mesh(new T.PlaneGeometry(wd, 29), gm, x, 14.6, z); q.rotation.y = r; q.renderOrder = 5; g.add(q); });
    const crisp = o => { o.userData.paint = true; return o; }, em = new T.MeshBasicMaterial({color: 0xbfe0e4, transparent: true, opacity: .8}); [-10.6, 10.6].forEach(x => { g.add(box(.3, 27.5, .3, em, x, 15.2, -15.1), box(.22, 27.5, .22, em, x * .985, 15.2, -9.8), crisp(box(.7, 27, .7, mat(0x9a9da2), x * 1.025, 15.4, 10.4)), crisp(box(1.8, 1, 1.6, ink, x * 1.02, 29.2, 10.4))); g.add(box(.2, .2, 25, em, x, 28.8, -2.5)); }); g.add(box(21, .2, .2, em, 0, 28.8, 10.1));
    const lid = new T.MeshBasicMaterial({color: 0xdfe8ff, transparent: true, opacity: .16, depthWrite: false}), le = new T.MeshBasicMaterial({color: 0xa9b6ee, transparent: true, opacity: .72}); { const q = mesh(new T.BoxGeometry(23.4, .6, 20), lid, 0, 30, 1.9); q.renderOrder = 5; g.add(q, box(23.4, .6, .15, le, 0, 30, 11.9), box(.15, .6, 20, le, -11.7, 30, 1.9), box(.15, .6, 20, le, 11.7, 30, 1.9)); }
    { const fog = tex(128, (c, n) => { c.clearRect(0, 0, n, n); for (let i = 0; i < 420; i++) { const r = .6 + rnd() * 1.7; c.fillStyle = `rgba(255,255,255,${.25 + rnd() * .5})`; c.beginPath(); c.arc(rnd() * n, n - rnd() ** .7 * n, r, 0, 7); c.fill(); } }), fm = new T.MeshBasicMaterial({map: fog, transparent: true, depthWrite: false}); fog.repeat.set(1, 1); [[0, 0, 10, 20.8], [10.500, Math.PI / 2, 0, 20], [-10.500, -Math.PI / 2, 0, 20]].forEach(([x, r, z, w]) => { const q = mesh(new T.PlaneGeometry(w, 2.8), fm, x, 27.500, z); q.rotation.y = r; q.renderOrder = 5; g.add(q); }); }
    // les humeurs de l'eau : voile laiteux, algues sur la vitre, éclats d'une eau pure
    { const ht = tex(64, (c, n) => { c.clearRect(0, 0, n, n); for (let i = 0; i < 26; i++) { const x = rnd() * n, y = rnd() * n, r = 8 + rnd() * 13; for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { const g = c.createRadialGradient(x + a, y + b, 0, x + a, y + b, r); g.addColorStop(0, 'rgba(240,238,214,.3)'); g.addColorStop(1, 'rgba(240,238,214,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n); } } });
      L.haze = [-5, 1, 7].map((z, i) => { const t = ht.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1.3 + i * .3, 1.6); const q = mesh(new T.PlaneGeometry(20.6, 25), new T.MeshBasicMaterial({map: t, transparent: true, opacity: 0, depthWrite: false}), 0, 12.9, z); q.renderOrder = 3; q.visible = false; g.add(q); return q; });
      const cvs = document.createElement('canvas'); cvs.width = 206; cvs.height = 256; L.algC = cvs; L.algT = new T.CanvasTexture(cvs); L.algT.minFilter = T.LinearFilter; L.algT.generateMipmaps = false;
      const am = new T.MeshBasicMaterial({map: L.algT, transparent: true, depthWrite: false}), q = mesh(new T.PlaneGeometry(20.6, 25.6), am, 0, 13.1, 10.2); q.renderOrder = 6; L.algG = q; g.add(q);
      for (const k of [-1, 1]) { const o = mesh(new T.PlaneGeometry(20, 25.6), am, k * 10.7, 13.1, 0); o.rotation.y = k * Math.PI / 2; o.renderOrder = 6; g.add(o); (L.algS = L.algS || []).push(o); }
      // chaque tache a son moment d'apparition : le bas et les bords d'abord
      L.spots = Array.from({length: 1500}, () => { const x = rnd(), y = rnd(), e = Math.min(x, 1 - x) * 1.6, t = clamp(y * .52 + Math.min(e, .5) * .55 + rnd() * .42, .02, 1.3); return {x, y: 1 - y, t, r: 1.2 + rnd() * rnd() * 7, c: ['86,122,38', '108,140,48', '70,98,34', '126,134,58', '96,108,40'][rnd() * 5 | 0], a: .3 + rnd() * .4}; });
      const st2 = tex(32, (c, n) => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(225,248,255,.55)'); r.addColorStop(1, 'rgba(200,240,255,0)'); c.fillStyle = r; c.fillRect(0, 0, n, n); c.fillStyle = '#fff'; c.fillRect(15, 3, 2, 26); c.fillRect(3, 15, 26, 2); });
      L.glint = Array.from({length: 14}, () => { const o = new T.Sprite(new T.SpriteMaterial({map: st2, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0})); o.position.set(-8.500 + rnd() * 17, 6 + rnd() * 18, -6 + rnd() * 14); o.userData = {e: rnd() * 9, r: .7 + rnd() * .9}; o.visible = false; g.add(o); return o; }); }
    // bulles
    L.bub = []; const bt = tex(32, (c, n) => { c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2.5; c.beginPath(); c.arc(16, 16, 12, 0, 7); c.fillStyle = 'rgba(190,240,255,.35)'; c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(11, 11, 3.2, 0, 7); c.fill(); });
    L.bubM = new T.SpriteMaterial({map: bt, depthWrite: false});
    for (let i = 0; i < 26; i++) { const s = new T.Sprite(L.bubM); s.userData = {x: i < 16 ? 7 + rnd() * 2.5 - 1.5 : -8 + rnd() * 16, z: i < 16 ? -7 + rnd() * 4 : -6 + rnd() * 13, y: rnd() * 20, v: 3 + rnd() * 4, r: .16 + rnd() * .34}; s.scale.setScalar(s.userData.r * 1.6); s.renderOrder = 4; g.add(s); L.bub.push(s); }
    L.shrimps = new T.Group(); g.add(L.shrimps); L.esc = snail(); g.add(L.esc); L.escB = []; L.escG = g; anchors.escargot = [0, 0, 9.6];
  }

  const leafGeo = (w, h, bend) => {
    const g = new T.PlaneGeometry(1, 1, 2, 5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, x = p.getX(i); p.setXYZ(i, x * 2 * w * Math.sin(Math.PI * clamp(t * .92 + .06, 0, 1)) ** .7, t * h, bend * t * t * h + Math.abs(x) * w * .5); }
    g.computeVertexNormals(); return g;
  };
  function plant() {
    L.plant.clear(); for (let i = picks.length; i--;) if (picks[i].userData.part === 'plante') picks.splice(i, 1);
    // la vraie : longues tiges depuis un même pied, grandes feuilles ovales, une pointe brunie, une vieille tige qui se recroqueville
    const y0 = soilY(6, -5) - .3, stem = mat(0x8fbf45), dry = mat(0xb99a5a), leafA = (w, h, bend) => { const q = new T.PlaneGeometry(1, 1, 6, 12), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, u = p.getX(i) * 2, ww = w * Math.sin(Math.PI * clamp(t * .95 + .025, 0, 1)) ** .62 * (1.06 - t * .16); p.setXYZ(i, u * ww, t * h - bend * bend * t * t * h * .25, -bend * t * t * h * .7 + u * u * w * .32); } q.computeVertexNormals(); return q; };
    const old = L.leafO || (L.leafO = mat(0xffffff, tex(32, (c, n) => { const r = c.createLinearGradient(0, n, 0, 0); r.addColorStop(0, '#9cc84a'); r.addColorStop(.6, '#b9cf5c'); r.addColorStop(.72, '#b98a4a'); r.addColorStop(1, '#a8673a'); c.fillStyle = r; c.fillRect(0, 0, n, n); c.fillStyle = '#d8e08a'; c.fillRect(15, 0, 2, n); }), {side: T.DoubleSide}));
    const one = (tip, dir, w, h, bend, m, thin = 1) => { const pv = new T.Group(), a = new T.Vector3(...tip), c = new T.QuadraticBezierCurve3(new T.Vector3((rnd() - .5) * .8, 0, (rnd() - .5) * .8), new T.Vector3(a.x * .25, a.y * .62, a.z * .25), a); pv.add(mesh(new T.TubeGeometry(c, 10, .16 * thin, 7), m === dry ? dry : stem, 0, 0, 0, 'plante')); if (w) { const l = mesh(leafA(w, h, bend), m, ...tip, 'plante'), y = new T.Vector3(...dir).normalize(), z = new T.Vector3(.12, .25, 1), x = y.clone().cross(z).normalize(); z.copy(x).cross(y); l.setRotationFromMatrix(new T.Matrix4().makeBasis(x, y, z)); pv.add(l); } L.plant.add(pv); };
    one([-.5, 7.4, -.6], [-.25, 1, .1], 1.45, 5.3, .12, L.leafM); one([.4, 6.4, .5], [-1, .12, .35], 1.4, 4.9, .3, L.leafM); one([1.8, 6.2, -.3], [.55, 1, .1], 1.4, 4.2, .5, L.leafM); one([1.4, 6, 2.6], [.75, .55, .7], 1.05, 5.2, .75, old); one([.5, 3.9, 1.8], [.25, .75, .6], .85, 2.9, .4, L.leafM); one([1.6, 4.4, -1.2], [.8, .9, -.2], .7, 3, .2, L.leafM);
    one([-3.4, 4.3, .6], [0, 0, 0], 0, 0, 0, dry, .7); one([-.9, 1.5, .8], [-.5, 1, .3], .32, 1.7, .5, old); one([.8, 1.3, .9], [.7, 1, .3], .34, 1.8, .6, L.leafM); one([-1.8, 1.8, .2], [-.8, 1, 0], .3, 1.2, .4, L.leafM);
    L.plant.position.set(5.6, y0, -5.4);
  }

  const shells = {};
  const INK = () => L.inkM || (L.inkM = new T.MeshBasicMaterial({color: 0x1b3a7a, side: T.BackSide}));
  function shrimp(big, color = '#ee4632') {
    const M = window.Kit.SHRIMP, W = M[0].length, H = M.length, k = new T.Color(color), at = (x, y) => (M[y] || '')[x] || '.', C = {R: k, D: k.clone().multiplyScalar(.7), L: k.clone().lerp(new T.Color(0xffffff), .42), W: k.clone().lerp(new T.Color(0xfff6e6), .8), K: new T.Color(0x14203f), A: k.clone().multiplyScalar(.75)}, ink = new T.Color(0x1b3a7a), list = [];
    for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
      const p = at(x, y), X = x - W / 2, Y = H / 2 - y; if (p !== '.') { const core = 'RLW'.includes(p), n = core ? (at(x, y - 1) === '.' || at(x, y + 1) === '.' ? 3 : 5.4) : p === 'K' ? 6.6 : 1; if (p === 'D' && y > 8) list.push([X, Y, 1.7, 1, C.D], [X, Y, -1.7, 1, C.D]); else list.push([X, Y, 0, n, C[p]]); }
      else if (big && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => 'RLWK'.includes(at(x + i, y + j)))) list.push([X, Y, 0, 2, ink]);
    }
    const g = new T.Group(), o = new T.InstancedMesh(L.cube || (L.cube = new T.BoxGeometry(1, 1, 1)), L.cubeM || (L.cubeM = mat(0xffffff, null, {emissive: 0x2c2c2c})), list.length), m = new T.Matrix4(); list.forEach(([x, y, z, d, q], i) => { m.makeScale(1, 1, d).setPosition(x, y, z); o.setMatrixAt(i, m); o.setColorAt(i, q); });
    o.scale.setScalar(big ? .235 : .17); o.position.y = big ? 1.1 : 1.15; g.add(o); return g;
  }
  /* l'escargot, le pied collé sur la vitre avant : il avance vers +x, la coquille côté eau */
  function snail() {
    const o = new T.Group(), b = new T.Group(), sp = new T.SphereGeometry(1, 16, 12), foot = mat(0xe9e0c4, null, {emissive: 0x2a281e}), sh = mat(0xdd9a4c, null, {emissive: 0x3a2208}), dark = mat(0xa9662c, null, {emissive: 0x241204}), eye = new T.MeshBasicMaterial({color: 0x14203f});
    const E = (m, x, y, z, a, c, d) => { const q = mesh(sp, m, x, y, z); q.scale.set(a, c, d); b.add(q); return q; };
    const pf = E(foot, .1, 0, 0, 1.05, .36, .2); E(foot, .95, 0, -.08, .36, .34, .24);
    const ps = E(sh, -.25, .2, -.75, .95, .74, .7); E(sh, -.98, .5, -.8, .5, .46, .44); E(dark, -1.36, .68, -.82, .25, .23, .23);
    for (const [x, y, r, t] of [[-.72, .4, .56, .05], [-1.14, .58, .36, .045]]) { const q = mesh(new T.TorusGeometry(r, t, 5, 20), dark, x, y, -.78); q.rotation.set(0, Math.PI / 2, 0); q.rotation.order = 'ZYX'; q.rotation.z = -.44; b.add(q); }
    const pt = [-1, 1].map(k => { const q = mesh(new T.CylinderGeometry(.03, .065, .75, 6), foot, 1.45, k * .3, -.1); q.rotation.z = -Math.PI / 2 + k * .42; b.add(q); E(eye, 1.12, k * .17, .13, .07, .07, .06); return q; });
    o.add(b, mesh(new T.SphereGeometry(1.9, 8, 6), new T.MeshBasicMaterial({visible: false}), 0, 0, -.3, 'escargot')); o.scale.setScalar(.85); o.position.set(-5.5, 15, 9.62); o.rotation.z = .6; o.userData = {tx: 4, ty: 19, wait: 2, pf, ps, pt}; return o;
  }
  function brood() { // les petits : même modèle, en plus petit, chacun son coin de vitre
    while (L.escB.length < S.escN) { const o = snail(), r = Math.random; o.position.set(-7 + r() * 14, 8 + r() * 13, 9.66); o.rotation.z = r() * 6; Object.assign(o.userData, {tx: -8 + r() * 16, ty: 8 + r() * 14, wait: r() * 8, k: .24 + r() * .14}); o.scale.setScalar(o.userData.k); L.escG.add(o); L.escB.push(o); }
    L.escB.forEach((o, i) => { o.visible = S.esc && i < S.escN; }); L.esc.scale.setScalar(.72 + .5 * Math.min(1, S.escD / 120));
  }
  function crawl(o, dt) {
    const u = o.userData, p = o.position, top = 23.4 - S.drop; if (p.y > top) p.y = top;
    const dx = u.tx - p.x, dy = Math.min(u.ty, top) - p.y, d = Math.hypot(dx, dy);
    if (!calm) {
      if (u.wait > 0) u.wait -= dt;
      else if (d < .25) { u.wait = 3 + Math.random() * 9; u.tx = -8 + Math.random() * 16; u.ty = 7.5 + Math.random() * 15.5; }
      else { const a = Math.atan2(dy, dx) - o.rotation.z, t = Math.atan2(Math.sin(a), Math.cos(a)), v = .38 * (u.k ? .6 : 1) * (1 + .35 * Math.sin(tm * 2.2)); o.rotation.z += Math.max(-.5, Math.min(.5, t)) * Math.min(1, dt * 1.2); if (Math.abs(t) < 1.2) { p.x = clamp(p.x + Math.cos(o.rotation.z) * v * dt, -8.6, 8.6); p.y = clamp(p.y + Math.sin(o.rotation.z) * v * dt, 7, top); } }
      const go = u.wait > 0 ? .25 : 1; u.pf.scale.x = 1.05 + Math.sin(tm * 2.2) * .07 * go; u.ps.position.x = -.25 + Math.sin(tm * 2.2 + .8) * .05 * go; u.pt.forEach((q, i) => { q.rotation.z = -Math.PI / 2 + (i ? .42 : -.42) + Math.sin(tm * .9 + i * 2) * .16; });
    }
    if (o === L.esc) anchors.escargot[0] = p.x, anchors.escargot[1] = p.y + 1;
  }
  /* logo en volume pour l'ouverture : des tubes ronds, une crevette en guise de e */
  function logo3d() {
    const g = L.logo = new T.Group(), sg = new T.SphereGeometry(1, 12, 9), body = mat(0xfffaf0, null, {emissive: 0x3a3a42}), flat = new T.MeshBasicMaterial({color: 0x1b3a7a}), lt = new T.MeshBasicMaterial({color: 0x8fc3e6});
    const at = (x, y) => [(x - 462) / 34, (300 - y) / 34];
    [['e', -.25], ['b', 0], ['i', .1], ['d', .1]].forEach(([k, z]) => window.Kit.LETTERS[k].forEach(([x, y, r]) => { const [X, Y] = at(x, y), q = r / 34; for (const [m, e] of [[INK(), .26], [body, 0]]) { const o = mesh(sg, m, X, Y, z); o.scale.set(q + e, q + e, (q + e) * .8); g.add(o); } }));
    [[551, 336, 1], [318, 258, .78]].forEach(([x, y, q]) => { const [X, Y] = at(x, y); [[flat, 1, 1.02], [lt, .62, 1.12]].forEach(([m, e, z]) => { const o = mesh(new T.CylinderGeometry(q * e, q * e, .1, 16), m, X, Y, z); o.rotation.x = Math.PI / 2; g.add(o); }); });
    [[[344, 226], [356, 160], [404, 114]], [[372, 248], [398, 204], [444, 180]]].forEach(p => g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(([x, y]) => new T.Vector3(...at(x, y), -.2))), 8, .17, 5), flat, 0, 0, 0)));
    g.traverse(o => { if (o.material) o.material.fog = false; }); g.visible = false; cam.add(g); scene.add(cam);
  }
  function mascot() {
    L.mas = new T.Group(); L.masS = shrimp(true); L.masS.position.set(0, -1.1, 0); L.mas.add(L.masS);
    const bt = tex(34, g => { const c = 16.5; g.clearRect(0, 0, 34, 34); for (let y = 0; y < 34; y++) for (let x = 0; x < 34; x++) { const d = Math.hypot(x - c, y - c); if (d < 16.4) { g.fillStyle = d > 15.3 ? '#fffdf6' : 'rgba(205,232,247,.24)'; g.fillRect(x, y, 1, 1); } } g.fillStyle = '#fffdf6'; [[6, 9], [7, 8], [8, 7], [9, 6], [10, 6], [6, 10], [5, 11], [24, 26], [25, 25]].forEach(([x, y]) => g.fillRect(x, y, 1, 1)); }); bt.magFilter = bt.minFilter = T.NearestFilter; bt.generateMipmaps = false;
    const b = new T.Sprite(new T.SpriteMaterial({map: bt, depthWrite: false, fog: false})); b.scale.setScalar(9); b.renderOrder = 7; L.mas.add(b); L.masB = b;
    const hit = mesh(new T.SphereGeometry(4, 8, 6), new T.MeshBasicMaterial({visible: false}), 0, 0, 0, 'mascotte'); L.mas.add(hit); scene.add(L.mas);
  }
  function population() {
    const want = [...Array(S.shrimps)].map((_, i) => [S.colors[i] || '#ee4632', .5]).concat([...Array(S.babies)].map((_, i) => [S.colors[i % Math.max(1, S.colors.length)] || '#ee4632', .2])), key = JSON.stringify(want);
    if (key === L.popK) return; L.popK = key; L.shrimps.clear();
    for (const [c, k] of want) { const s = shrimp(false, c), x = -8 + rnd() * 16, z = -4 + rnd() * 12; s.scale.setScalar(k); s.position.set(x, soilY(x, z), z); s.rotation.y = rnd() * 6; s.userData = {tx: x, tz: z, wait: rnd() * 3}; L.shrimps.add(s); }
  }
  const LOOK = {ok: [0x35c8ff, .17], unknown: [0x35c8ff, .22], cycle: [0x5fd8d0, .27], late: [0x7fd0a0, .32], bad: [0x9db04a, .5]};
  function setPlace() {
    const sa = S.place === 'salon'; if (sa && !L.salon) SAL.build(); if (!sa && !L.wOk) paintIsland();
    L.world.visible = !sa; if (L.salon) L.salon.visible = sa; if (L.toy) L.toy.visible = true; L.atPlace = S.place; SAL.reset(); zoom = 1; wide = wideTo = sa ? MID : 0; if (sa) yaw = -.24;
  }
  let onWipe = () => {}; const NC = 14, NR = 17; // la vitre, en petites cases pour mesurer ce qui est frotté
  function algae() {
    const c = L.algC.getContext('2d'), w = L.algC.width, h = L.algC.height, key = S.alg.toFixed(2) + '|' + S.scrub; if (L.algK === key) return; L.algK = key;
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); L.wiped = new Set(); if (S.alg <= 0) return;
    const film = c.createLinearGradient(0, h, 0, 0); film.addColorStop(0, `rgba(98,126,44,${S.alg * .5})`); film.addColorStop(1, `rgba(120,140,60,${S.alg * .16})`); c.fillStyle = film; c.fillRect(0, 0, w, h);
    for (const p of L.spots) { const k = clamp((S.alg * 1.25 - p.t) * 4, 0, 1); if (!k) continue; c.fillStyle = `rgba(${p.c},${p.a * k})`; c.beginPath(); c.arc(p.x * w, p.y * h, p.r * (.5 + k * .5), 0, 7); c.fill(); }
    L.algT.needsUpdate = true;
  }
  const ray1 = new T.Raycaster(), v2 = new T.Vector2(); let last2 = null;
  function wipe(e, first) {
    const b = canvas.getBoundingClientRect(); v2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray1.setFromCamera(v2, cam); const t = ray1.intersectObject(L.algG)[0]; if (!t) { last2 = null; return false; }
    const c = L.algC.getContext('2d'), w = L.algC.width, h = L.algC.height, x = t.uv.x * w, y = (1 - t.uv.y) * h, o = first || !last2 ? [x, y] : last2, n = Math.ceil(Math.hypot(x - o[0], y - o[1]) / 6) || 1, R1 = 21;
    c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; c.lineWidth = R1 * 2; c.strokeStyle = 'rgba(0,0,0,.9)'; c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(x + .01, y); c.stroke(); c.globalCompositeOperation = 'source-over'; L.algT.needsUpdate = true;
    for (let i = 0; i <= n; i++) { const a = o[0] + (x - o[0]) * i / n, d = o[1] + (y - o[1]) * i / n; for (let q = 0; q < NC; q++) for (let r = 0; r < NR; r++) if (Math.hypot((q + .5) / NC * w - a, (r + .5) / NR * h - d) < R1) L.wiped.add(q * NR + r); }
    last2 = [x, y]; onWipe(Math.min(1, L.wiped.size / (NC * NR * .7))); return true;
  }
  function apply() {
    if (L.atPlace !== S.place) setPlace(); L.skyK = S.place === L.skyP ? L.skyK : null; L.skyP = S.place;
    paintSky();
    if (S.place === 'salon') { const d = L.day, {on, lv} = SAL.light(d); L.lampOn = on; L.hemi.intensity = (.36 + d * .46) * (1 - d * ({cloudy: .1, fog: .1, drizzle: .13, rain: .17, sleet: .17, storm: .26}[S.wx] || 0)) + .12 * lv; L.hemi.color.set(0x9db4ea).lerp(new T.Color(0xd9c8b4), lv).lerp(new T.Color(0xfff8ec), d).lerp(new T.Color(0xffd0a0), L.dusk * .3); L.hemi.groundColor.set(0xb99a7a); L.dir.intensity = .06 + d * .34; PU.l1.value.set(on ? 0xffd3a0 : 0).multiplyScalar((.7 - d * .5) * lv); PU.l2.value.set(S.light ? 0xcfeaff : 0).multiplyScalar(1.15 - d * .85); PU.l3.value.set(on ? 0xffc53a : 0).multiplyScalar((1.05 - d * .8) * lv); L.lampL.intensity = (1.1 - d * .9) * lv; scene.fog.color.set(0xf0e6d2).lerp(new T.Color(0x23386b), (1 - d) * (1 - lv) + .15 * lv); L.sunIn.distance = 27; scene.background = L.bg || (L.bg = new T.Color()); L.bg.copy(scene.fog.color); L.skyM.visible = false; scene.fog.near = 330; scene.fog.far = 1500; PU.fog.value.set(330, 1170); L.mist.material.uniforms.c.value.copy(scene.fog.color).lerp(new T.Color(0xffffff), d * .45).multiplyScalar(1 - .28 * lv); }
    else { L.hemi.groundColor.set(0x9fe6c0); PU.l1.value.set(0); PU.l2.value.set(0); PU.l3.value.set(0); L.lampL.intensity = 0; L.sunIn.distance = 60; scene.background = null; L.skyM.visible = true; scene.fog.near = 130; scene.fog.far = 520; PU.fog.value.set(130, 390); }
    const g = clamp(S.day / 90, 0, 1), [c, o] = LOOK[S.status] || LOOK.unknown;
    L.wc = new T.Color(c); L.wo = o + (S.light ? 0 : (1 - (L.day ?? 1)) * .12); const dim = S.light ? 0 : 1 - (L.day ?? 1); if (dim) L.wc.lerp(new T.Color(0x0b4fae), dim * .5);
    L.plant.scale.setScalar(S.gp == null ? 1 + g * .3 : .72 + S.gp / 100 * .83); L.tuft.count = S.gt == null ? 200 + g * 440 | 0 : 70 + S.gt / 100 * 570 | 0; brood(); const pe = S.look !== '64'; if (L.post) L.post.uniforms.m.value = Math.max(0, LOOKS.indexOf(S.look)); if (L.paints) { L.tuftP.geometry.setDrawRange(0, L.tuft.count * 9); [...L.paints, ...L.catP].forEach(o => { o.visible = pe; }); L.motes.forEach(o => { o.visible = pe; }); } if (L.lk !== pe) { L.lk = pe; if (L.rt) resize(); } L.rays.visible = S.light || L.day > .5; L.ledM.color.set(S.light ? 0xfffff0 : 0x5b7688);
    L.sunIn.intensity = S.light ? .45 : (L.day ?? 1) * .4; population(); decor(); L.masB.visible = !S.shrimps;
    const mk = S.milk; if (mk) { L.wc.lerp(new T.Color(0xdcd9b4), mk * .8); L.wo += mk * .5; } if (S.clear) L.wo *= 1 - S.clear * .45;
    L.haze.forEach(o => { o.visible = mk > .02; }); L.glint.forEach(o => { o.visible = S.clear > .3 && mk < .05; }); algae(); L.algG.visible = S.alg > 0; L.algS.forEach(o => { o.visible = S.alg > 0; });
    const k = (25.6 - S.drop) / 25.6; L.water.scale.y = k; L.water.position.y = .2 + 12.8 * k; L.surf.position.y = 25.9 - S.drop;
  }

  /* ---------- peinture en pastilles ----------
     Chaque surface est couverte de disques ronds, placés dans l'espace 3D : fins sur la cuve, larges au loin.
     Les volumes restent dessous pour boucher les trous. */
  const PU = {k: {value: 900}, t: {value: 0}, sc: {value: 0}, hs: {value: new T.Color()}, hg: {value: new T.Color()}, dc: {value: new T.Color()}, dd: {value: new T.Vector3(.39, .78, .49)}, fc: {value: new T.Color()}, inn: {value: 0}, l1: {value: new T.Color(0)}, l2: {value: new T.Color(0)}, l3: {value: new T.Color(0)}, fog: {value: new T.Vector2(130, 390)}};
  const FRAG = 'precision highp float;varying vec3 c;void main(){vec2 p=gl_PointCoord-.5;if(dot(p,p)>.25)discard;gl_FragColor=vec4(c,1.);}';
  const paintM = new T.ShaderMaterial({uniforms: PU, fragmentShader: FRAG, vertexShader: `precision highp float;
    attribute vec3 tint;attribute vec2 dot2;uniform float k,t,sc,inn;uniform vec2 fog;uniform vec3 hs,hg,dc,dd,fc,l1,l2,l3;varying vec3 c;
    void main(){float s=dot2.x,e=dot2.y;vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);
    w.xyz+=n*s*(.12+.1*sin(t*1.3+e*40.));w.xyz+=sc*s*16.*vec3(sin(e*911.),.5+sin(e*577.),cos(e*733.));
    float box=step(abs(w.x),10.4)*step(abs(w.z),10.)*step(0.,w.y)*step(w.y,27.);
    c=tint*(mix(hg,hs,.5+.5*n.y)+dc*max(dot(n,dd),0.)+box*inn+l1*(.35+.65*abs(dot(n,normalize(vec3(-92.,46.,6.)-w.xyz))))/(1.+dot(vec3(-92.,46.,6.)-w.xyz,vec3(-92.,46.,6.)-w.xyz)/9000.)+l3*(.35+.65*abs(dot(n,normalize(vec3(130.,34.,250.)-w.xyz))))/(1.+dot(vec3(130.,34.,250.)-w.xyz,vec3(130.,34.,250.)-w.xyz)/12000.)+l2*(1.-box)*(.3+.7*max(0.,dot(n,normalize(vec3(0.,24.,0.)-w.xyz))))/(1.+dot(vec3(0.,24.,0.)-w.xyz,vec3(0.,24.,0.)-w.xyz)/1300.))*(.9+.2*fract(e*17.3));
    vec4 m=viewMatrix*w;c=mix(c,fc,clamp((-m.z-fog.x)/fog.y,0.,1.));gl_Position=projectionMatrix*m;gl_PointSize=max(1.5,s*(.85+.4*fract(e*7.7))*k/-m.z);}`});
  // même éclairage que les pastilles, pour les grandes surfaces lisses dessous
  const lit = (color, map, o = {}) => { const m = new T.ShaderMaterial({uniforms: {...PU, col: {value: new T.Color(color)}, em: {value: new T.Color(o.emissive || 0)}, map: {value: map || null}, hm: {value: map ? 1 : 0}, rep: {value: map ? map.repeat : new T.Vector2(1, 1)}}, side: o.side || T.FrontSide, vertexShader: 'uniform vec2 rep;varying vec2 uu;varying vec4 w;varying vec3 n;void main(){uu=uv*rep;w=modelMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;uniform vec3 hs,hg,dc,dd,l1,l2,l3,col,em,fc;uniform vec2 fog;uniform sampler2D map;uniform float hm;varying vec2 uu;varying vec4 w;varying vec3 n;void main(){float box=0.;vec3 a=col;if(hm>.5)a*=texture2D(map,uu).rgb;gl_FragColor=vec4(em+a*(mix(hg,hs,.5+.5*n.y)+dc*max(dot(n,dd),0.)+l1*(.35+.65*abs(dot(n,normalize(vec3(-92.,46.,6.)-w.xyz))))/(1.+dot(vec3(-92.,46.,6.)-w.xyz,vec3(-92.,46.,6.)-w.xyz)/9000.)+l3*(.35+.65*abs(dot(n,normalize(vec3(130.,34.,250.)-w.xyz))))/(1.+dot(vec3(130.,34.,250.)-w.xyz,vec3(130.,34.,250.)-w.xyz)/12000.)+l2*(1.-box)*(.3+.7*max(0.,dot(n,normalize(vec3(0.,24.,0.)-w.xyz))))/(1.+dot(vec3(0.,24.,0.)-w.xyz,vec3(0.,24.,0.)-w.xyz)/1300.))*.97,1.);gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,clamp((-(viewMatrix*w).z-fog.x)/fog.y,0.,1.));}`}); m.lit = true; m.color = new T.Color(color); m.emissive = new T.Color(o.emissive || 0); m.map = map || null; return m; };
  const pix = new Map();
  const texel = (map, u, v) => {
    if (!pix.has(map.image)) pix.set(map.image, map.image.getContext('2d').getImageData(0, 0, map.image.width, map.image.height).data);
    const n = map.image.width, nh = map.image.height, d = pix.get(map.image), m = map.rotation ? [v, u] : [u, v], x = (((m[0] * map.repeat.x) % 1 + 1) % 1) * n | 0, y = ((1 - ((m[1] * map.repeat.y) % 1 + 1) % 1)) * (nh - 1) | 0, i = (y * n + x) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
  };
  const pts = (P, N, C, D, m) => { const g = new T.BufferGeometry(), a = (k, v, n) => g.setAttribute(k, new T.Float32BufferAttribute(v, n)); a('position', P, 3); a('normal', N, 3); a('tint', C, 3); a('dot2', D, 2); const o = new T.Points(g, m); o.frustumCulled = false; o.userData.paint = true; return o; };
  // couvre toutes les surfaces mates d'un groupe ; skip = sous-groupes traités à part
  function paint(root, skip = [], fine = 1, soft = 0, fixed = 0, cut = null) {
    root.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(root.matrixWorld).invert(), P = [], N = [], C = [], D = [];
    const a = V(), b = V(), c = V(), e1 = V(), e2 = V(), n = V(), q = V(), w = V(), M = new T.Matrix4();
    const walk = o => {
      if (skip.includes(o) || o.userData.paint || o.isInstancedMesh || ['lampe', 'thermo'].includes(o.userData.part) || o === L.sign) return; o.children.forEach(walk); if (!o.isMesh) return;
      const g = o.geometry, mats = [].concat(o.material); if (!mats[0].isMeshLambertMaterial && !mats[0].lit) return;
      g.boundingSphere || g.computeBoundingSphere(); if (g.boundingSphere.radius * o.getWorldScale(q).x < (fixed ? .85 : .95)) return;
      const p = g.attributes.position, uv = g.attributes.uv, ix = g.index, L3 = (ix ? ix.count : p.count) / 3; M.multiplyMatrices(inv, o.matrixWorld);
      const ground = o.matrixWorld;
      for (let f = 0; f < L3; f++) {
        const i = [0, 1, 2].map(k => ix ? ix.getX(f * 3 + k) : f * 3 + k), mt = mats.length > 1 ? mats[(g.groups.find(G => f * 3 >= G.start && f * 3 < G.start + G.count) || {materialIndex: 0}).materialIndex] : mats[0];
        a.fromBufferAttribute(p, i[0]); b.fromBufferAttribute(p, i[1]); c.fromBufferAttribute(p, i[2]);
        w.copy(a).add(b).add(c).divideScalar(3).applyMatrix4(ground); const far = Math.hypot(w.x, w.z, Math.max(0, w.y - 26)), size = fixed || (.36 + Math.max(0, far - 16) * .03) * fine;
        const wa = a.clone().applyMatrix4(ground), area = e1.copy(b).applyMatrix4(ground).sub(wa).cross(e2.copy(c).applyMatrix4(ground).sub(wa)).length() / 2, cnt = area / (size * size * (soft ? .6 : .85)), m = Math.floor(cnt + rnd());
        if (o.userData.slim) { n.copy(b).sub(a).cross(q.copy(c).sub(a)).normalize(); if (n.z < .5 && n.y < .5) continue; }
        a.applyMatrix4(M); b.applyMatrix4(M); c.applyMatrix4(M); n.copy(b).sub(a).cross(q.copy(c).sub(a)).normalize(); if (mt.side === T.DoubleSide && n.x * .3 + n.y * .8 + n.z * .5 < 0) n.negate();
        if (cut) { q.copy(n).transformDirection(root.matrixWorld); if (q.dot(cut) > .5 || q.y < -.9) continue; }
        for (let j = 0; j < Math.min(m, 9000); j++) {
          let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const z = 1 - u - v;
          P.push(a.x * z + b.x * u + c.x * v, a.y * z + b.y * u + c.y * v, a.z * z + b.z * u + c.z * v); N.push(n.x, n.y, n.z); D.push(size, soft ? ((rnd() * 17 | 0) + .4 + rnd() * .2) / 17.3 : rnd());
          const t = mt.map && uv ? texel(mt.map, uv.getX(i[0]) * z + uv.getX(i[1]) * u + uv.getX(i[2]) * v, uv.getY(i[0]) * z + uv.getY(i[1]) * u + uv.getY(i[2]) * v) : [1, 1, 1], k = mt.color, em = mt.emissive; C.push(k.r * t[0] + em.r * .7, k.g * t[1] + em.g * .7, k.b * t[2] + em.b * .7);
        }
      }
    };
    walk(root); if (!P.length) return; const o = pts(P, N, C, D, paintM); root.add(o); L.paints.push(o);
  }
  function paintWorld() {
    L.paints = L.paints || []; let P, N, C, D; paint(L.tank, [L.plant, L.shrimps, L.esc], 1, 0, .46);
    // tapis : quelques pastilles par touffe, dans le même ordre que la pousse
    P = []; N = []; C = []; D = []; const M = new T.Matrix4(), v = V(), col = new T.Color(); for (let i = 0; i < 640; i++) { L.tuft.getMatrixAt(i, M); L.tuft.getColorAt(i, col); for (let j = 0; j < 9; j++) { const a = rnd() * 6.2832, y = rnd(), h = Math.sqrt(1 - y * y); v.set(Math.cos(a) * h, y, Math.sin(a) * h); N.push(v.x, v.y, v.z); v.multiplyScalar(.7).applyMatrix4(M); P.push(v.x, v.y, v.z); C.push(col.r + .05, col.g + .1, col.b); D.push(.36, rnd()); } } L.tuftP = pts(P, N, C, D, paintM); L.tuft.parent.add(L.tuftP); L.paints.push(L.tuftP);
    // poussières de lumière qui flottent autour de la cuve
    L.motes = []; for (let i = 0; i < 46; i++) { const o = new T.Sprite(L.moteM || (L.moteM = new T.SpriteMaterial({map: glow(32, [[0, '#ffffff'], [.35, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]), color: 0xffdca8, transparent: true, opacity: .6, depthWrite: false, blending: T.AdditiveBlending}))); o.userData = {x: rnd() * 70 - 35, y: rnd() * 50, z: rnd() * 60 - 25, v: .8 + rnd() * 1.6, e: rnd() * 9}; o.scale.setScalar(.4 + rnd() * .7); scene.add(o); L.motes.push(o); }
  }
  function paintIsland() {
    const n = L.paints.length; paint(L.world, L.plat); L.plat.forEach(p => paint(p)); let P, N, C, D;
    // mer
    P = []; N = []; C = []; D = []; const sea = [[.03, .5, .86], [.12, .66, .95], [.32, .8, .98], [.75, .93, 1]]; for (let i = 0; i < 9000; i++) { const d = 34 + rnd() ** 1.7 * 330, a = rnd() * 6.2832, k = sea[rnd() < .1 ? 3 : rnd() * 3 | 0]; P.push(Math.cos(a) * d, -33.6, Math.sin(a) * d); N.push(0, 1, 0); C.push(...k); D.push(1.6 + d * .034, rnd()); } const se = pts(P, N, C, D, paintM); L.world.add(se); L.paints.push(se);
    L.wP = L.paints.slice(n); L.wOk = true;
  }
  const paintPlant = () => { L.paints = (L.paints || []).filter(o => !o.userData.leaf); L.plant.children.forEach(ch => { const n = L.paints.length; paint(ch, [], .8, 0, .27); if (L.paints[n]) L.paints[n].userData.leaf = true; }); };

  // modes d'image : la scène peinte est retravaillée au dernier moment. px = un pixel d'écran.
  const LOOKS = ['peint', '64', 'estampe', 'tampon', 'argentique', 'aquarelle', 'pixel', 'camescope'];
  const POST = `precision highp float;uniform sampler2D t;uniform float m,tm;uniform vec2 px;varying vec2 u;
    vec3 T(vec2 p){return texture2D(t,p).rgb;}float Y(vec3 c){return dot(c,vec3(.3,.59,.11));}
    float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31+p.y*3.17);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
    vec3 kuw(vec2 p,float r){vec3 b=vec3(0.);float bv=9.;for(int q=0;q<4;q++){vec2 s=vec2(q==0||q==2?-1.:1.,q<2?-1.:1.);vec3 a=vec3(0.),d=vec3(0.);for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec3 k=T(p+s*vec2(float(i),float(j))*px*r);a+=k;d+=k*k;}a/=9.;d=abs(d/9.-a*a);float v=d.r+d.g+d.b;if(v<bv){bv=v;b=a;}}return b;}
    float edge(vec2 p,float r){vec3 a=T(p+vec2(r,r)*px)-T(p-vec2(r,r)*px),b=T(p+vec2(r,-r)*px)-T(p+vec2(-r,r)*px);return sqrt(dot(a,a)+dot(b,b));}
    float dots(vec2 s,float a,float n){vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*s/n;q=fract(q)-.5;return length(q);}
    void main(){vec2 s=u/px;vec3 c;
    if(m<1.5)c=T(u);
    else if(m<2.5){vec3 k=kuw(u,1.6);float y=Y(k),n=vn(s*vec2(.04,.7))*.03-.015;float yy=clamp(y+n,0.,1.)*6.,q=(floor(yy)+smoothstep(.3,.7,fract(yy)))/6.;k*=q/max(y,.04);k=mix(vec3(Y(k)),k,1.12);k=mix(vec3(.09,.16,.36),vec3(1.,.965,.87),k*1.04);float e=smoothstep(.3,.62,edge(u,1.3));c=mix(k,vec3(.07,.13,.32),e*.85);c*=.965+.05*vn(s*.7);}
    else if(m<3.5){vec3 k=kuw(u,1.4);float y=Y(k),r=clamp((k.r-max(k.g,k.b)*1.12)*2.6,0.,1.);float d=dots(s,.785,3.6),d2=dots(s,.26,3.6);float ink=smoothstep(-.06,.06,(1.-smoothstep(.06,.97,y))*.78-d);float rd=smoothstep(-.06,.06,r*.78-d2);vec3 pa=vec3(.985,.955,.885)*(.97+.04*vn(s*.5));c=mix(pa,pa*vec3(.93,.33,.2),rd);c=mix(c,mix(vec3(.106,.227,.478),vec3(.07,.12,.3),rd),ink);}
    else if(m<4.5){float y=Y(T(u)*vec3(1.1,1.,.75)),g=T(u+px*vec2(5.,0.)).g+T(u-px*vec2(5.,0.)).g+T(u+px*vec2(0.,5.)).g+T(u-px*vec2(0.,5.)).g;y+=max(0.,g*.25-.72)*.3;y=clamp((y-.07)*1.08,0.,1.);y=mix(y,y*y*(3.-2.*y),.75);vec2 o=floor(tm*12.)*vec2(17.3,9.1);float gr=(vn(s*1.05+o)+h(floor(s*1.5)+o)-1.)*.2;y+=gr*(1.-abs(y-.45)*1.1);y*=1.-.42*pow(length((u-.5)*vec2(1.,1.1)),2.2)*1.6;c=mix(vec3(.045,.043,.045),vec3(.965,.95,.92),clamp(y,0.,1.));}
    else if(m<5.5){vec2 w=(vec2(vn(s*.09),vn(s*.09+40.))-.5)*2.6*px;vec3 k=kuw(u+w,1.35);float e=edge(u+w,1.7),p=vn(s*.02)*.6+vn(s*.06)*.4,gr=vn(s*.8)*.5+vn(s*1.7)*.5;k=mix(vec3(Y(k)),k,1.18);k=pow(max(k,0.),vec3(.82));k=mix(k,vec3(1.,.985,.95),.12+.3*smoothstep(.35,.85,p));k*=1.-.26*smoothstep(.12,.5,e);c=k*(.93+.1*gr);}
    else if(m<6.5){float n=3.;vec2 g=floor(s/n),p=(g+.5)*n*px;vec3 k=(T(p)*2.+T(p+px*vec2(1.,0.))+T(p-px*vec2(1.,0.))+T(p+px*vec2(0.,1.))+T(p-px*vec2(0.,1.)))/6.;vec2 b=mod(g,4.);float x=mod(b.x,2.),y=mod(b.y,2.),X=floor(b.x/2.),Z=floor(b.y/2.);float d=(4.*mod(2.*x+3.*y,4.)+mod(2.*X+3.*Z,4.)+.5)/16.-.5;k=mix(vec3(Y(k)),k,1.25);float L=Y(k),q=floor(clamp(L+d*.085,0.,1.)*9.+.5)/9.;c=clamp(floor((k-L)*10.+.5)/10.+q,0.,1.);}
    else{float l=floor(s.y/2.),j=(h(vec2(l,floor(tm*15.)))-.5)*.8+step(.985,h(vec2(floor(s.y/9.),floor(tm*6.))))*5.;vec2 p=u+vec2(j,0.)*px;c=vec3(T(p+px*vec2(2.2,0.)).r,T(p).g,T(p-px*vec2(2.2,0.)).b);vec3 bl=(T(p-px*vec2(4.,0.))+T(p+px*vec2(4.,0.))+T(p-px*vec2(8.,0.)))/3.;c=mix(vec3(Y(c)),bl-Y(bl)+Y(c),.8);c=c*.9+.055;c*=.94+.06*sin(s.y*3.1416);c+=(h(s+tm*60.)-.5)*.07;c*=vec3(1.03,1.,.96)*(1.-.5*pow(length(u-.5),2.4));}
    gl_FragColor=vec4(c,1.);}`;

  let last = 0, spin = 0, tm = 0, burst = 0, intro = -1, slow = 33, fine = 1, late = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 32) return;
    const gap = now - last; // téléphone lent : on baisse la finesse plutôt que la fluidité
    if (gap < 500) { slow = slow * .97 + gap * .03; if (slow > 62 && fine > .55 && ++late > 90) { fine *= .8; late = 0; resize(); } }
    const dt = Math.min(.08, (now - last) / 1000); last = now; if (!calm) tm += dt;
    idle += dt;
    if (yawTo !== null) { let d = yawTo - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 5); if (Math.abs(d) < .01) yawTo = null; }
    else { yaw += vy; vy *= .92; if (idle > 3 && !calm && !L.hold) yaw += Math.sin(tm * .35) * .0016; }
    wide += (wideTo - wide) * Math.min(1, dt * 3.4); const sa = S.place === 'salon', hh = Math.max(120, H - insT - insB);
    const rm = sa ? Math.max(0, Math.min(1, wide) - MID) / (1 - MID) : 0, sd = sa ? clamp(wide - 1, 0, 1) : 0, near = sa ? Math.min(wide, MID) : wide, mx = (a, b) => a + (b - a) * near, F0 = 38, o2 = Math.tan(F0 * Math.PI / 360), hgt = mx(sa ? 52 : 41, sa ? 225 : 100), wid = mx(sa ? 48 : 34, sa ? 236 : 104), dist = Math.max(hgt * H / hh, wid * H / W) / (2 * o2) / zoom + 11, tz = mx(-1, sa ? 20 : -4), ty = mx(16, sa ? 22 : 6), pt = Math.max(sa ? .02 : -.1, pitch * (1 - near * .35)), P = cam.position, G = L.look || (L.look = V());
    P.set(Math.sin(yaw) * Math.cos(pt) * dist, ty + Math.sin(pt) * dist, tz + Math.cos(yaw) * Math.cos(pt) * dist); G.set(0, ty, tz);
    if (rm > 0) { const e = rm * rm * (3 - 2 * rm), a = clamp(yaw + .24, -.4, .75), C = [30, 118], dx = -208 - C[0], dz = 158 - C[1], R0 = [C[0] + (dx * Math.cos(a) + dz * Math.sin(a)) / Math.max(1, zoom), C[1] + (dz * Math.cos(a) - dx * Math.sin(a)) / Math.max(1, zoom)]; P.lerp(V().set(R0[0], 32 + (pitch - .2) * 70, Math.min(272, Math.max(-6, R0[1]))), e); G.lerp(V().set(96, -4, 84), e); }
    if (sd > 0) { const e = sd * sd * (3 - 2 * sd), a = clamp(yaw + .24, -.6, .6) - .31, D = 420 / Math.max(1, zoom); P.lerp(V().set(136 - (zoom - 1) * 70, 40 + (pitch - .2) * 70, 196), e); G.lerp(V().set(136 - Math.cos(a) * D, -44, 196 + Math.sin(a) * D), e); }
    const td = sa ? clamp(wide - 2, 0, 1) : 0; if (td > 0) { const e = td * td * (3 - 2 * td), a = clamp(yaw + .24, -.6, .5) + .37, D = 330 / Math.max(1, zoom); P.lerp(V().set(-168, 44 + (pitch - .2) * 70, 14 + (zoom - 1) * 60), e); G.lerp(V().set(-168 - Math.sin(a) * D, -40, 14 + Math.cos(a) * D), e); }
    cl += (clTo - cl) * Math.min(1, dt * 3); if (clTo < .5 && cl < .002) cl = 0;
    if (cl) { // vue aquarium : on suit une crevette, ou on longe le sol s'il n'y en a pas encore
      const e = cl * cl * (3 - 2 * cl), ch = L.shrimps.children, s = ch[fol % Math.max(1, ch.length)] || (S.esc ? L.esc : null), SC = S.front, w = SC ? 23.5 : (s ? 10 : 17) / zoom, a = SC ? 0 : clamp(yaw, -.75, .75), D = Math.max(w * H / W, SC ? 30 * H / hh : 20 / zoom) / 2 / Math.tan(19 * Math.PI / 180), A = L.aim || (L.aim = V().set(0, 7, 2)), b = SC ? V().set(0, 14, 10) : V().set(s ? clamp(s.position.x, -6.5, 6.5) : Math.sin(tm * .16) * 3.5, s === L.esc ? s.position.y : s ? s.position.y + 2.6 : 8, s ? s.position.z : 2);
      A.lerp(b, Math.min(1, dt * 1.7)); P.lerp(V().set(A.x + Math.sin(a) * D, A.y + (SC ? .04 : Math.max(.03, pitch * .8)) * D, Math.max(A.z + Math.cos(a) * D, 14)), e); G.lerp(A, e);
    }
    const full = 2 * Math.atan(Math.max(Math.tan(.5) * H / hh, Math.tan(.56) * H / W)) * 180 / Math.PI; cam.fov = F0 + (Math.min(104, full) * (1 - sd * .1) - F0) * rm * rm * (3 - 2 * rm); cam.updateProjectionMatrix(); cam.lookAt(G); cam.setViewOffset(W, H, 0, -(insT - insB) / 2, W, H);
    if (sa) { const front = cam.position.z > -20; L.sWall.visible = front; L.sBack.visible = cam.position.z < 284 && (rm > .02 || Math.cos(yaw) < .2); L.sRight.visible = cam.position.x < 156; L.sLeft.visible = cam.position.x > -516; SAL.clear(cam, rm < .02 && cl < .5, G); L.logo.scale.z = 1; L.vines.forEach((v, i) => { v.rotation.z = Math.sin(tm * .7 + i) * .03; }); if (L.lights) L.lights.forEach((o, i) => { o.scale.setScalar(1 + .55 * Math.max(0, Math.sin(tm * 1.8 + i * 1.7))); }); L.maneki.position.y = 11.500 + Math.sin(tm * 2.4) * 1.3; }
    SAL.cats(calm ? 0 : dt, tm, calm); SAL.eggs(dt, tm);
    if (L.disco && sa) { PU.l1.value.setHSL(tm * .9 % 1, .85, .62).multiplyScalar(1.5); L.shadeM.emissive.setHSL(tm * .9 % 1, .8, .5); L.bulb.visible = L.halo.visible = true; L.wasD = 1; } else if (L.wasD) { L.wasD = 0; apply(); }
    L.waterM.color.lerp(L.wc, .06); L.waterM.opacity += (L.wo * (.55 - clTo * .3 * (1 - S.milk)) - L.waterM.opacity) * .06;
    if (S.milk > .02) L.haze.forEach((o, i) => { if (!calm) o.material.map.offset.set(tm * (.008 + i * .004), tm * .005 * (i - 1)); o.material.opacity += (S.milk * .85 - o.material.opacity) * .06; }); else L.haze.forEach(o => { o.material.opacity = 0; });
    L.glint.forEach(o => { const u = o.userData, a = Math.max(0, Math.sin(tm * 1.3 + u.e * 3)) ** 6; o.material.opacity = calm ? .4 : a * S.clear; o.scale.setScalar(u.r * (.6 + a)); });
    if (!calm) {
      L.sea.offset.set(tm * .02, tm * .012); L.surfT.offset.set(tm * .03, Math.sin(tm * .5) * .1);
      const p = L.surf.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * .6 + tm * 2) * .16 + Math.cos(p.getY(i) * .5 + tm * 1.6) * .14); p.needsUpdate = true;
      L.clouds.forEach((c, i) => c.position.y += Math.sin(tm * .3 + i) * .01);
      L.plant.children.forEach((c, i) => c.rotation.z = Math.sin(tm * 1.1 + i) * .05);
      L.rays.children.forEach((r, i) => { r.material.opacity = (.26 + Math.sin(tm * .9 + i * 2) * .1) * (1 - S.milk * .8) * (1 + S.clear * .7); });
    }
    for (const s of L.bub) { const u = s.userData; if (!calm) u.y += u.v * dt; if (u.y > 25.3 - S.drop) u.y = u.x > 5 ? 17 + rnd() * 5 : soilY(u.x, u.z); s.position.set(u.x + Math.sin(tm * 2 + u.r * 9) * .3, u.y, u.z); }
    L.esc.visible = S.esc; if (S.esc) { crawl(L.esc, dt); for (const o of L.escB) if (o.visible) crawl(o, dt); }
    for (const s of L.shrimps.children) {
      const u = s.userData, dx = u.tx - s.position.x, dz = u.tz - s.position.z, d = Math.hypot(dx, dz);
      if (calm) continue;
      if (d > .3) { s.position.x += dx / d * dt * 1.6; s.position.z += dz / d * dt * 1.6; let a = Math.atan2(-dz, dx) - s.rotation.y; s.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * .15; }
      else if ((u.wait -= dt) < 0) { u.wait = 1 + rnd() * 5; u.tx = -9 + rnd() * 18; u.tz = -6 + rnd() * 14.5; }
      s.position.y = soilY(s.position.x, s.position.z) + .1 + Math.abs(Math.sin(tm * 7 + u.tx)) * (d > .3 ? .1 : .02);
    }
    L.plat.forEach((p, i) => { p.position.y = p.userData.y + Math.sin(tm * .8 + i * 2) * 1.8; p.rotation.y = tm * .15 + i; });
    if (intro >= 0) { intro += dt; const k = intro < .5 ? 1 - Math.pow(1 - intro / .5, 3) * Math.cos(intro * 14) : intro > 1.9 ? Math.max(0, 1 - (intro - 1.9) / .3) : 1, fit = Math.min(1, W / H * 1.02); L.logo.visible = true; L.logo.scale.setScalar(Math.max(.001, k * fit)); L.logo.position.set(-.2 * fit, 1.5 + (insB - insT) / H * -4, -42); L.logo.rotation.set(.12, Math.sin(intro * 2.4) * .5, 0); if (intro > 2.2) { intro = -1; L.logo.visible = false; } }
    // la mascotte reste du côté du regard
    const my = yaw + .5; L.mas.position.set(Math.sin(my) * 13.5, 34.2 + Math.sin(tm * 1.3) * .6, Math.cos(my) * 13.5 - 1); spin *= .95; L.masS.position.y = -1.1 + Math.sin(tm * 2.6) * .12;
    L.masSh.position.x = L.mas.position.x; L.masSh.position.z = L.mas.position.z; L.mas.rotation.y = yaw - .35 + Math.sin(tm * .7) * .25; L.masS.rotation.y = spin * 6.283; L.masS.rotation.z = Math.sin(tm * 2) * .07;
    for (const k in L.dec) if (!calm && L.dec[k].visible) L.dec[k].userData.f?.(tm);
    burst = Math.max(0, burst - dt * .75); PU.sc.value = burst * burst; PU.t.value = tm; PU.k.value = L.rt.height / (2 * Math.tan(cam.fov * Math.PI / 360));
    PU.hs.value.copy(L.hemi.color).multiplyScalar(L.hemi.intensity); PU.hg.value.copy(L.hemi.groundColor).multiplyScalar(L.hemi.intensity); PU.dc.value.copy(L.dir.color).multiplyScalar(L.dir.intensity); PU.fc.value.copy(scene.fog.color); PU.inn.value = L.sunIn.intensity * .5;
    if (!calm) for (const o of L.motes) { const u = o.userData; u.y = (u.y + u.v * dt) % 50; o.position.set(u.x + Math.sin(tm * .5 + u.e) * 2, u.y, u.z); }
    L.post.uniforms.tm.value = calm ? 0 : tm; R.setRenderTarget(L.rt); R.render(scene, cam); R.setRenderTarget(null); R.render(L.postS, L.postC);
    onFrame(project);
  }
  function project(part) {
    const a = anchors[part]; if (!a || part === 'escargot' && !S.esc) return null;
    if (!['pompe', 'mousse', 'lampe'].includes(part) && (a[2] < -9.5) !== (Math.cos(yaw) < 0)) return null;
    const v = V().set(...a).project(cam); return {x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H};
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    W = r.width; H = r.height; cam.aspect = W / H; cam.updateProjectionMatrix();
    const k = S.look !== '64' ? clamp(980 / Math.max(W, H * .62), 1, 2.2) * fine : clamp(430 / Math.max(W, H * .62), .55, 1.1); R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false);
    L.rt.setSize(Math.round(W * k), Math.round(H * k)); L.post.uniforms.px.value.set(1 / Math.max(1, W), 1 / Math.max(1, H));
  }
  function controls() {
    const ps = new Map(); let moved = 0, pinch = 0;
    canvas.addEventListener('pointerdown', e => { if (e.isPrimary) ps.clear(); /* un doigt dont le lever s'est perdu ne doit pas compter */ try { canvas.setPointerCapture(e.pointerId); } catch {} ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) moved = 0; L.hold = true; yawTo = null; vy = 0; pinch = 0; if (S.scrub && cl > .5) wipe(e, true); });
    canvas.addEventListener('pointermove', e => {
      const o = ps.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ps.set(e.pointerId, [e.clientX, e.clientY]); idle = 0;
      if (S.scrub && cl > .5) { moved = 99; wipe(e); return; }
      if (ps.size === 1) { moved += Math.abs(dx) + Math.abs(dy); vy = -dx * .006; yaw += vy; pitch = clamp(pitch + dy * .005, .02, 1.05); }
      else { moved = 99; const [a, b] = [...ps.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = clamp(zoom * d / pinch, .45, 2.6); pinch = d; }
    });
    const up = e => { if (!ps.delete(e.pointerId)) return; pinch = 0; L.hold = ps.size > 0; if (e.type === 'pointerup' && moved < 8 && !ps.size) tap(e); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up); const drop = () => { ps.clear(); pinch = 0; L.hold = false; }; addEventListener('blur', drop); document.addEventListener('visibilitychange', drop);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * .001), .45, 2.6); }, {passive: false});
    canvas.addEventListener('keydown', e => { const k = {ArrowLeft: -.2, ArrowRight: .2}[e.key]; if (k) { yaw += k; e.preventDefault(); } });
  }
  function tap(e) {
    const r = canvas.getBoundingClientRect(), rc = new T.Raycaster();
    rc.setFromCamera({x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2}, cam);
    const h = rc.intersectObjects([...picks, ...L.shrimps.children], true).filter(q => { for (let o = q.object; o; o = o.parent) if (!o.visible) return false; return true; })[0]; if (cl > .5) { if (h?.object.userData.part === 'escargot') return onPick('escargot'); const i = h ? L.shrimps.children.findIndex(s => { let q = false; s.traverse(o => { if (o === h.object) q = true; }); return q; }) : -1; if (i >= 0) fol = i; return; } if (h) onPick(h.object.userData.part || 'crevette');
  }
  return {
    parts: anchors,
    stats: () => ({points: L.paints.reduce((a, o) => a + o.geometry.attributes.position.count, 0), calls: L.paints.length, big: L.paints.map(o => o.geometry.attributes.position.count).sort((a, b) => b - a).slice(0, 8)}),
    init(c, o) {
      canvas = c; onPick = o.pick; onFrame = o.frame;
      R = new T.WebGLRenderer({canvas, antialias: false, powerPreference: 'low-power'});
      scene = new T.Scene(); scene.fog = new T.Fog(0xc9f3ff, 130, 520); cam = new T.PerspectiveCamera(38, 1, 8, 1600);
      scene.add(L.hemi = new T.HemisphereLight(0xffffff, 0x9fe6c0, .78)); const d = new T.DirectionalLight(0xfff6dd, .5); d.position.set(40, 80, 50); scene.add(d); L.dir = d;
      L.sunIn = new T.PointLight(0xffffee, .45, 60); L.sunIn.position.set(0, 29, 0); scene.add(L.sunIn); L.lampL = new T.PointLight(0xffd3a0, 0, 330, 1.4); L.lampL.position.set(-92, 46, 6); scene.add(L.lampL);
      SAL = window.Salon({T, L, S, box, mesh, mat, tex, glow, speck, rnd, paint, pts, paintM, lit, picks, scene});
      // le rendu passe par une petite image, agrandie et lissée façon 64 bits
      L.rt = new T.WebGLRenderTarget(4, 4, {minFilter: T.LinearFilter, magFilter: T.LinearFilter, stencilBuffer: true}); L.postS = new T.Scene(); L.postC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      L.post = new T.ShaderMaterial({depthTest: false, uniforms: {t: {value: L.rt.texture}, m: {value: 0}, px: {value: new T.Vector2(1, 1)}, tm: {value: 0}},
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: POST});
      L.postS.add(new T.Mesh(new T.PlaneGeometry(2, 2), L.post));
      world(); tank(); mascot(); logo3d(); plant(); L.paints = []; paintWorld(); paintPlant(); SAL.make(); SAL.listen(o.event || (() => {})); onWipe = o.wipe || onWipe; apply(); apply(); L.waterM.color.copy(L.wc); resize();
      const ro = new ResizeObserver(resize); ro.observe(canvas.parentElement); controls(); requestAnimationFrame(frame);
    },
    set(o) { const pl = o.plant && o.plant !== S.plant; Object.assign(S, o); if (R) { if (pl) { plant(); paintPlant(); } apply(); } },
    insets(t, b, home) { insT = t; insB = b; if (L.mas) L.mas.visible = home; },
    face(part) { const a = anchors[part]; if (a) { yawTo = a[2] < -9.5 ? Math.PI - .3 : clamp(Math.atan2(a[0], 14), -.6, .6); idle = 0; } },
    cheer() { spin = 1; },
    view(w) { const lv = S.place === 'salon' ? [MID, 1, 2, 3, 0] : [0, 1]; wideTo = w === undefined ? lv[(lv.indexOf(wideTo) + 1) % lv.length] : w; zoom = 1; if (wideTo) yawTo = S.place === 'salon' ? -.24 : -.42; return wideTo >= 1; },
    close(v) { clTo = v ? 1 : 0; zoom = 1; if (v) { wideTo = S.place === 'salon' ? MID : 0; yawTo = -.12; } else if (S.place === 'salon') yawTo = -.24; },
    next() { fol = (fol + 1) % Math.max(1, L.shrimps.children.length); yawTo = -.12; zoom = 1; return L.shrimps.children.length; },
    isWide: () => wideTo >= 1,
    level: () => wideTo,
    lamp() { L.lampForce = !L.lampOn; apply(); return L.lampForce; },
    pet: n => SAL.pet(n),
    egg: n => SAL.egged(n),
    catsNow: () => L.cats.filter(c => c.g.visible).map(c => c.kind + ' ' + c.name).join(', '),
    where(part) { const o = picks.find(m => m.userData.part === part); if (!o) return null; const v = o.getWorldPosition(V()).project(cam), r = canvas.getBoundingClientRect(); return {x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height}; },
    zoomies: n => SAL.zoomies(n),
    intro() { if (!calm) { intro = 0; } }
  };
})();
