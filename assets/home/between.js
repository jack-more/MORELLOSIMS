// "Between you and the book": a small 3D diorama of what the sim does.
// You drop a coin; the sim reads the lineups, sets its own line, compares it
// to the book's and only lets the coin through when the gap is big enough.
// Loaded lazily by index.html; three.js from jsDelivr (pinned).
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";

// Real numbers from Dec 12–13 (settled; the board is public after tip).
const PLAYS = [
  {game: "DEN at UTA", book: "DEN +5.5", sim: "DEN by 4", gap: 9.5, stake: "2u", grade: "C10"},
  {game: "BOS at BKN", book: "BOS −9", sim: "BOS by 9.5", gap: 0.5},
  {game: "ORL at PHI", book: "ORL +3.5", sim: "ORL by 2", gap: 5.5, stake: "1u", grade: "C9"},
  {game: "HOU at CHI", book: "HOU −10.5", sim: "HOU by 11.5", gap: 1.0},
];

const STEPS = ["Reads the lineups", "Rates every five", "Sets its own line", "Checks the gap"];
const T = {travel: 1.5, think: 2.8, out: 1.5, rest: 1.2};
const CYCLE = T.travel + T.think + T.out + T.rest;

export function start(root) {
  const canvas = root.querySelector("canvas");
  const cap = root.querySelector(".bt-cap");
  const steps = [...document.querySelectorAll(".bt-steps li")];
  const tags = {you: root.querySelector('[data-tag="you"]'), sim: root.querySelector('[data-tag="sim"]'),
                book: root.querySelector('[data-tag="book"]'), back: root.querySelector('[data-tag="back"]')};
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: "low-power"});
  } catch (e) {
    root.classList.add("no-gl");
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbfe6ff, 70, 140);
  const cam = new THREE.PerspectiveCamera(32, 2, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6fbf6a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff3d6, 2.1);
  sun.position.set(-6, 12, 8);
  scene.add(sun);

  // ── materials ──────────────────────────────────────────
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: 0.42, metalness: 0, ...o});
  const M = {
    sea: mat(0x1aa6e0, {roughness: 0.15, metalness: 0.1}), seaDeep: mat(0x1d8fc4, {roughness: 0.3}),
    sand: mat(0xf3e2b3, {roughness: 0.9}), grass: mat(0x5ccf55, {roughness: 0.8}), grassDark: mat(0x3fae46, {roughness: 0.8}),
    white: mat(0xf7f7f2, {roughness: 0.3}), cream: mat(0xfff4df), ink: mat(0x1b211e, {roughness: 0.5}),
    green: mat(0x1fa255, {roughness: 0.35}), greenDeep: mat(0x14743c), mint: mat(0x3fcb74),
    red: mat(0xd9443a, {roughness: 0.35}), redDeep: mat(0xa82c25), gold: mat(0xf2c14e, {roughness: 0.25, metalness: 0.35}),
    skin: mat(0xe0a87a), trunk: mat(0xb98a55, {roughness: 0.8}), leaf: mat(0x2f9e44, {roughness: 0.7}),
    glass: new THREE.MeshStandardMaterial({color: 0xd8f6ff, roughness: 0.05, transparent: true, opacity: 0.28}),
    court: mat(0x2b8fd1, {roughness: 0.6}), rail: mat(0xe8ecef, {roughness: 0.3, metalness: 0.2}),
    cloud: new THREE.MeshLambertMaterial({color: 0xffffff, emissive: 0xc9dcf2, emissiveIntensity: 0.35}),
    blob: new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false}),
  };
  const R = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
  const rounded = (w, h, d, r = 0.25) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, {depth: d - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 6});
    g.translate(0, 0, -(d - 0.16) / 2);
    return g;
  };
  const blob = (r, x, z) => { const b = R(new THREE.CircleGeometry(r, 24), M.blob, x, 0.62, z); b.rotation.x = -Math.PI / 2; return b; };
  const label = (w, h, draw) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const api = {c, ctx: c.getContext("2d"), tex, draw: (...a) => { draw(api.ctx, w, h, ...a); tex.needsUpdate = true; }};
    api.draw();
    return api;
  };

  // ── island ─────────────────────────────────────────────
  const sea = R(new THREE.CircleGeometry(80, 48), M.sea, 0, 0, 0); sea.rotation.x = -Math.PI / 2; scene.add(sea);
  const shelf = R(new THREE.CircleGeometry(15, 48), M.seaDeep, 0, 0.01, 0); shelf.rotation.x = -Math.PI / 2; shelf.scale.y = 0.6;
  const shelfLight = R(new THREE.RingGeometry(10.6, 12.2, 48), mat(0x7fe3ee, {roughness: 0.2}), 0, 0.02, 0);
  shelfLight.rotation.x = -Math.PI / 2; shelfLight.scale.y = 0.62; scene.add(shelfLight);
  const foam = R(new THREE.RingGeometry(11.6, 12.4, 64), new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.7}), 0, 0.03, 0);
  foam.rotation.x = -Math.PI / 2; foam.scale.y = 0.6; scene.add(foam);
  const sand = R(new THREE.CylinderGeometry(11.2, 11.8, 0.5, 48), M.sand, 0, 0.2, 0); sand.scale.z = 0.58; scene.add(sand);
  const grass = R(new THREE.CylinderGeometry(9.6, 10, 0.32, 48), M.grass, 0, 0.45, 0); grass.scale.z = 0.5; scene.add(grass);
  // mowing stripes
  for (let i = -4; i <= 4; i++) {
    const s = R(new THREE.PlaneGeometry(1.05, 9), i % 2 ? M.grass : M.grassDark, i * 2.1, 0.615, 0);
    s.rotation.x = -Math.PI / 2; s.material = s.material.clone(); s.material.transparent = true; s.material.opacity = 0.35; scene.add(s);
  }

  const palm = (x, z, h = 3, lean = 0.15) => {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const seg = R(new THREE.CylinderGeometry(0.16 - i * 0.012, 0.19 - i * 0.012, h / 6, 8), M.trunk, Math.sin(i * 0.3) * lean * i, (i + 0.5) * h / 6, 0);
      seg.rotation.z = -lean * 0.6; g.add(seg);
    }
    const top = new THREE.Vector3(Math.sin(1.5) * lean * 5.5, h, 0);
    for (let i = 0; i < 7; i++) {
      const fr = new THREE.Group(); fr.position.copy(top); fr.rotation.y = (i / 7) * Math.PI * 2 + Math.random() * 0.3;
      let tip = fr;
      for (let k = 0; k < 3; k++) {
        const seg = R(new THREE.ConeGeometry(0.62 - k * 0.15, 0.95, 4), k % 2 ? M.leaf : M.grassDark);
        seg.geometry.translate(0, 0.45, 0); seg.scale.z = 0.1;
        const j = new THREE.Group(); j.position.y = k ? 0.85 : 0; j.rotation.z = k ? -0.5 : -0.95; j.add(seg); tip.add(j); tip = j;
      }
      g.add(fr);
    }
    g.add(R(new THREE.SphereGeometry(0.22, 10, 8), M.trunk, top.x, top.y - 0.1, 0));
    g.position.set(x, 0.6, z); scene.add(g); scene.add(blob(1.1, x + 0.4, z + 0.2));
    return g;
  };
  const palms = [palm(-9, -2.2, 3.2, 0.12), palm(8.6, -2.4, 2.8, -0.1), palm(-10.4, 2.0, 2.4, 0.08), palm(10.6, 1.6, 2.5, -0.12)];
  palms.forEach((p, i) => (p.userData.ph = i));

  const umbrella = (x, z, c) => {
    const g = new THREE.Group();
    g.add(R(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), M.white, 0, 0.7, 0));
    for (let i = 0; i < 8; i++) {
      const s = R(new THREE.ConeGeometry(0.9, 0.4, 8, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? M.white : c, 0, 1.45, 0);
      s.material.side = THREE.DoubleSide; g.add(s);
    }
    g.position.set(x, 0.4, z); scene.add(g);
  };
  umbrella(-10.2, 4.4, M.red); umbrella(10.3, 4.8, M.green);

  // rock spire behind the island + a far islet
  const rock = new THREE.Group();
  const rockM = mat(0xa88a6a, {roughness: 0.95, flatShading: true}), mossM = mat(0x5f9e48, {roughness: 0.9, flatShading: true});
  const spire = R(new THREE.ConeGeometry(3.0, 9, 9, 5), rockM, 0, 3.4, 0);
  const pos = spire.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y > -3.7 && y < 3.7) { pos.setX(i, pos.getX(i) * (0.85 + Math.random() * 0.3)); pos.setZ(i, pos.getZ(i) * (0.85 + Math.random() * 0.3)); } }
  spire.geometry.computeVertexNormals(); rock.add(spire);
  rock.add(R(new THREE.ConeGeometry(2.2, 4.4, 6, 2), rockM, 2.6, 1.8, 0.8));
  rock.position.set(-13, -0.3, -16); scene.add(rock);
  const islet = R(new THREE.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3f9e4c, {roughness: 0.9}), 16, -0.2, -30);
  islet.scale.set(1.6, 0.35, 0.7); scene.add(islet);

  // sun + lens flare (sprites, additive)
  const glow = (size, stops) => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => grd.addColorStop(o, col));
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false}));
    sp.scale.setScalar(size); return sp;
  };
  const sunPos = new THREE.Vector3(16, 15, -34);
  const sunSprite = glow(16, [[0, "rgba(255,255,255,1)"], [0.12, "rgba(255,255,240,1)"], [0.3, "rgba(255,240,200,.45)"], [1, "rgba(255,220,160,0)"]]);
  sunSprite.position.copy(sunPos); scene.add(sunSprite);
  const ring = glow(14, [[0, "rgba(0,0,0,0)"], [0.78, "rgba(0,0,0,0)"], [0.86, "rgba(255,120,220,.35)"], [0.93, "rgba(120,200,255,.25)"], [1, "rgba(0,0,0,0)"]]);
  ring.position.copy(sunPos); scene.add(ring);
  const flares = [[0.35, 2.4, "rgba(150,220,255,.35)"], [0.55, 1.2, "rgba(255,200,120,.4)"], [0.8, 3.4, "rgba(170,255,200,.18)"]].map(([k, sz, col]) => {
    const f = glow(sz, [[0, col], [0.6, col], [1, "rgba(0,0,0,0)"]]); f.userData.k = k; scene.add(f); return f;
  });

  const clouds = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 7; k++) g.add(R(new THREE.SphereGeometry(0.8 + Math.random() * 0.9, 14, 12), M.cloud, k * 0.75 - 2.2, Math.sin(k / 6 * Math.PI) * 1.1 + Math.random() * 0.3, Math.random() * 0.8));
    g.scale.setScalar(0.9 + Math.random() * 0.7); g.position.set(-30 + i * 10, 9 + Math.random() * 4, -22 - Math.random() * 8);
    scene.add(g); clouds.push(g);
  }

  // ── you ───────────────────────────────────────────────
  const you = new THREE.Group();
  you.add(R(new THREE.CapsuleGeometry(0.62, 0.9, 6, 14), M.green, 0, 1.55, 0));
  const head = R(new THREE.SphereGeometry(0.58, 24, 18), M.skin, 0, 2.85, 0); you.add(head);
  const hat = R(new THREE.SphereGeometry(0.61, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.greenDeep, 0, 2.92, 0); you.add(hat);
  const brim = R(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20, 1, false, -Math.PI / 2, Math.PI), M.greenDeep, 0, 2.95, 0.38);
  brim.scale.z = 1.4; you.add(brim);
  [-0.2, 0.2].forEach(x => you.add(R(new THREE.SphereGeometry(0.07, 10, 8), M.ink, x, 2.86, 0.53)));
  const smile = R(new THREE.TorusGeometry(0.14, 0.03, 6, 14, Math.PI), M.ink, 0, 2.68, 0.52); smile.rotation.z = Math.PI; you.add(smile);
  [-0.28, 0.28].forEach(x => you.add(R(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8), M.white, x, 0.62, 0)));
  const armL = R(new THREE.CapsuleGeometry(0.15, 0.7, 4, 8), M.green, -0.78, 1.75, 0); armL.rotation.z = 0.35; you.add(armL);
  const armR = new THREE.Group(); armR.position.set(0.7, 2.1, 0);
  const armRm = R(new THREE.CapsuleGeometry(0.15, 0.7, 4, 8), M.green, 0, -0.42, 0); armR.add(armRm);
  armR.add(R(new THREE.SphereGeometry(0.17, 12, 10), M.skin, 0, -0.9, 0));
  armR.rotation.z = 1.9; you.add(armR);
  you.position.set(-6.4, 0.6, 0.6); you.rotation.y = 0.55; scene.add(you); scene.add(blob(1.0, -6.4, 0.7));

  // ── the book ──────────────────────────────────────────
  const book = new THREE.Group();
  book.add(R(rounded(2.6, 3.8, 1.6, 0.35), M.red, 0, 2.5, 0));
  book.add(R(rounded(2.9, 0.5, 1.8, 0.2), M.redDeep, 0, 0.85, 0));
  const marquee = label(512, 160, (g, w, h, on = 0) => {
    g.fillStyle = "#2a0d0b"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = (i + on) % 2 ? "#ffd970" : "#8a5a1d"; g.beginPath(); g.arc(18 + i * 34.5, 14, 7, 0, 7); g.fill(); g.beginPath(); g.arc(18 + i * 34.5, h - 14, 7, 0, 7); g.fill(); }
    g.fillStyle = "#ffe9b0"; g.font = "900 78px Archivo, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("THE BOOK", w / 2, h / 2 + 4);
  });
  const sign = R(new THREE.PlaneGeometry(2.4, 0.75), new THREE.MeshBasicMaterial({map: marquee.tex}), 0, 4.0, 0.83); book.add(sign);
  const odds = label(256, 128, (g, w, h, txt = "−110") => {
    g.fillStyle = "#101512"; g.fillRect(0, 0, w, h); g.fillStyle = "#ff6b4a"; g.font = "700 64px 'IBM Plex Mono', monospace";
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, w / 2, h / 2 + 3);
  });
  book.add(R(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({map: odds.tex}), 0, 2.85, 0.83));
  const slot = R(new THREE.BoxGeometry(0.7, 0.12, 0.1), M.ink, -0.2, 2.05, 0.84); book.add(slot);
  const slotRim = R(new THREE.BoxGeometry(0.95, 0.35, 0.08), M.gold, -0.2, 2.05, 0.8); book.add(slotRim);
  const tray = R(new THREE.BoxGeometry(1.2, 0.3, 0.5), M.redDeep, 0, 1.25, 0.95); book.add(tray);
  const bulbs = [];
  for (let i = 0; i < 6; i++) {
    const b = R(new THREE.SphereGeometry(0.11, 10, 8), mat(0xffd970, {emissive: 0xffb020, emissiveIntensity: 0.2}), -1.28, 1.2 + i * 0.55, 0.62);
    const b2 = b.clone(); b2.material = b.material.clone(); b2.position.x = 1.28; book.add(b, b2); bulbs.push(b, b2);
  }
  book.position.set(6.5, 0.6, -0.2); book.rotation.y = -0.5; scene.add(book); scene.add(blob(1.8, 6.5, 0));

  // ── the sim ───────────────────────────────────────────
  const sim = new THREE.Group();
  sim.add(R(rounded(3.6, 2.3, 2.4, 0.4), M.white, 0, 1.75, 0));
  sim.add(R(rounded(3.9, 0.35, 2.7, 0.15), M.green, 0, 0.78, 0));
  sim.add(R(rounded(3.9, 0.3, 2.7, 0.15), M.green, 0, 2.95, 0));
  // dome with a tiny court inside
  const courtG = new THREE.Group(); courtG.position.set(0, 3.15, 0); sim.add(courtG);
  const court = R(new THREE.CylinderGeometry(1.45, 1.45, 0.08, 40), M.court, 0, 0, 0); courtG.add(court);
  const lineM = new THREE.MeshBasicMaterial({color: 0xffffff});
  const mid = R(new THREE.BoxGeometry(0.03, 0.01, 2.0), lineM, 0, 0.05, 0); courtG.add(mid);
  const circ = R(new THREE.RingGeometry(0.28, 0.31, 28), lineM, 0, 0.05, 0); circ.rotation.x = -Math.PI / 2; courtG.add(circ);
  const pucks = [];
  for (let i = 0; i < 10; i++) {
    const p = R(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 14), i < 5 ? M.green : M.red, 0, 0.12, 0);
    p.userData = {side: i < 5 ? -1 : 1, k: i % 5, ph: Math.random() * 6}; courtG.add(p); pucks.push(p);
  }
  const dome = R(new THREE.SphereGeometry(1.55, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, 0, 0, 0); courtG.add(dome);
  const screen = label(512, 256, (g, w, h, s = {}) => {
    g.fillStyle = "#0b1410"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(63,203,116,.25)"; g.lineWidth = 2; for (let y = 8; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.textAlign = "left"; g.textBaseline = "middle"; g.font = "600 34px 'IBM Plex Mono', monospace";
    const row = (y, k, v, c = "#d8f5e2") => { g.fillStyle = "#6f8f7c"; g.fillText(k, 26, y); g.fillStyle = c; g.textAlign = "right"; g.fillText(v || "", w - 26, y); g.textAlign = "left"; };
    if (!s.game) { g.fillStyle = "#3fcb74"; g.font = "800 46px Archivo, system-ui, sans-serif"; g.fillText("MORELLO SIM", 26, h / 2); return; }
    g.fillStyle = "#ffffff"; g.font = "800 36px Archivo, system-ui, sans-serif"; g.fillText(s.game, 26, 36); g.font = "600 32px 'IBM Plex Mono', monospace";
    row(96, "BOOK", s.n >= 1 ? s.book : "…");
    row(146, "SIM", s.n >= 2 ? s.sim : "…", "#3fcb74");
    row(196, "GAP", s.n >= 3 ? s.gap.toFixed(1) + " pts" : "…", s.n >= 3 ? (s.bet ? "#3fcb74" : "#ff8a7a") : "#d8f5e2");
    if (s.n >= 4) { g.fillStyle = s.bet ? "#1fa255" : "#c4574a"; g.fillRect(0, h - 34, w, 34); g.fillStyle = "#fff"; g.font = "800 26px Archivo, system-ui, sans-serif"; g.textAlign = "center"; g.fillText(s.bet ? `BET · ${s.grade} · ${s.stake}` : "PASS · NO BET", w / 2, h - 16); }
  });
  const scr = R(new THREE.PlaneGeometry(2.3, 1.15), new THREE.MeshBasicMaterial({map: screen.tex}), 0, 1.95, 1.3); sim.add(scr);
  const lamps = STEPS.map((_, i) => {
    const l = R(new THREE.SphereGeometry(0.13, 14, 10), mat(0x2a3a31, {emissive: 0x3fcb74, emissiveIntensity: 0}), -0.75 + i * 0.5, 1.12, 1.27);
    sim.add(l); return l;
  });
  // intake funnel on the left, gate on the right
  const funnel = R(new THREE.CylinderGeometry(0.55, 0.22, 0.6, 20, 1, true), M.gold, -2.05, 2.55, 0); funnel.material.side = THREE.DoubleSide; sim.add(funnel);
  const gate = new THREE.Group(); gate.position.set(1.95, 1.6, 0); sim.add(gate);
  const gateLamp = R(new THREE.SphereGeometry(0.2, 16, 12), mat(0x334, {emissive: 0x1fa255, emissiveIntensity: 0}), 0, 0.75, 0); gate.add(gateLamp);
  const flap = R(new THREE.BoxGeometry(0.12, 0.9, 0.9), M.ink, 0, 0, 0); gate.add(flap);
  sim.position.set(0, 0.6, -0.4); scene.add(sim); scene.add(blob(2.4, 0, -0.2));

  // ── rails ─────────────────────────────────────────────
  const world = (g, v) => g.localToWorld(v.clone());
  sim.updateMatrixWorld(true); book.updateMatrixWorld(true); you.updateMatrixWorld(true);
  const hand = () => world(armR, new THREE.Vector3(0, -0.9, 0.2));
  const pIn = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.6, 2.9, 0.75), new THREE.Vector3(-4.2, 3.6, 0.3), new THREE.Vector3(-3.0, 3.6, -0.3), world(sim, new THREE.Vector3(-2.05, 2.9, 0)), world(sim, new THREE.Vector3(-2.05, 2.25, 0))]);
  const slotW = world(book, new THREE.Vector3(-0.2, 2.05, 1.0));
  const pOut = new THREE.CatmullRomCurve3([world(sim, new THREE.Vector3(2.0, 1.6, 0.2)), world(sim, new THREE.Vector3(2.7, 1.9, 0.4)), new THREE.Vector3(4.1, 2.5, 0.75), slotW]);
  const pBack = new THREE.CatmullRomCurve3([world(sim, new THREE.Vector3(1.2, 0.6, 1.5)), new THREE.Vector3(0.2, 1.05, 2.9), new THREE.Vector3(-3.0, 1.05, 3.0), new THREE.Vector3(-5.0, 1.05, 2.3), new THREE.Vector3(-5.7, 1.3, 1.5)]);
  const tube = (curve, m) => scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.08, 8), m));
  const railY = c => new THREE.CatmullRomCurve3(c.points.map(p => p.clone().add(new THREE.Vector3(0, -0.26, 0))));
  [pIn, pOut].forEach(c => tube(railY(c), M.rail));
  tube(railY(pBack), mat(0xffb7a8, {roughness: 0.4}));

  const coin = R(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 24), M.gold); coin.rotation.x = Math.PI / 2; scene.add(coin);
  coin.add(R(new THREE.TorusGeometry(0.2, 0.025, 6, 20), mat(0xd9a52f, {metalness: 0.4, roughness: 0.3}), 0, 0.04, 0));

  // ── camera fit ────────────────────────────────────────
  const target = new THREE.Vector3(0, 3.2, 0);
  let base = new THREE.Vector3(), aspect = 2;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); aspect = w / h; cam.aspect = aspect;
    // fit ~19 world units of width; closer when wide
    const halfW = aspect < 1 ? 8.4 : 9.4, vfov = THREE.MathUtils.degToRad(cam.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const dist = Math.max(halfW / Math.tan(hfov / 2), 14);
    base.set(0, dist * (aspect < 1 ? 0.3 : 0.2), dist).add(target);
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas); resize();

  let px = 0, py = 0;
  root.addEventListener("pointermove", e => { const r = root.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; });
  root.addEventListener("pointerleave", () => { px = py = 0; });

  // ── tags + caption ────────────────────────────────────
  const v = new THREE.Vector3();
  const pin = (el, obj, off) => {
    if (!el) return; obj.updateMatrixWorld(); v.copy(off); obj.localToWorld(v); v.project(cam);
    el.style.transform = `translate(-50%,-100%) translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight}px)`;
  };
  let lastCap = "", lastStep = -2, lastPlay = -1, lastScreen = "";
  const setCap = t => { if (t !== lastCap) { cap.textContent = t; lastCap = t; } };
  const setStep = i => {
    if (i === lastStep) return; lastStep = i;
    steps.forEach((li, k) => li.classList.toggle("on", k === i));
    lamps.forEach((l, k) => (l.material.emissiveIntensity = k <= i && i >= 0 ? 1.4 : 0));
  };

  // ── loop ──────────────────────────────────────────────
  const clock = new THREE.Clock();
  let t0 = still ? T.travel + T.think + 0.5 : 0, running = false, raf = 0;
  const frame = () => {
    const t = still ? t0 : (t0 += Math.min(clock.getDelta(), 0.05));
    const n = Math.floor(t / CYCLE), play = PLAYS[n % PLAYS.length], bet = !!play.stake, c = t % CYCLE;

    // camera sway
    cam.position.lerp(new THREE.Vector3(base.x + px * 3, base.y - py * 1.5, base.z), still ? 1 : 0.06);
    cam.lookAt(target);

    // ambient motion
    if (!still) {
      palms.forEach(p => (p.rotation.z = Math.sin(t * 0.9 + p.userData.ph) * 0.03));
      clouds.forEach((g, i) => { g.position.x += 0.004 + i * 0.0006; if (g.position.x > 40) g.position.x = -40; });
      you.position.y = 0.6 + Math.abs(Math.sin(t * 2.2)) * 0.04;
      sea.material.color.setHSL(0.55, 0.78, 0.48 + Math.sin(t * 0.7) * 0.015);
    }

    // phase machine
    let s = {game: play.game, book: play.book, sim: play.sim, gap: play.gap, bet, grade: play.grade, stake: play.stake, n: 0};
    const thinking = c >= T.travel && c < T.travel + T.think;
    if (c < T.travel) {
      const k = c / T.travel;
      coin.position.copy(k < 0.2 ? hand() : pIn.getPointAt((k - 0.2) / 0.8)); coin.visible = true;
      armR.rotation.z = 1.9 - Math.sin(Math.min(k / 0.25, 1) * Math.PI) * 0.6;
      setStep(-1); setCap("You put money in.");
      s = {game: "", n: 0};
    } else if (thinking) {
      coin.visible = false;
      const k = (c - T.travel) / T.think, i = Math.min(3, Math.floor(k * 4));
      setStep(i); s.n = i + 1;
      setCap(["The sim reads tonight’s lineups: who’s in, who’s out.", "It rates every five-man unit, their form and how they fit.",
              `It sets its own line: ${play.sim}. The book says ${play.book}.`,
              bet ? `${play.gap} points apart. Big enough: ${play.grade}, ${play.stake}.` : `Only ${play.gap} apart. Not enough. No bet.`][i]);
    } else if (c < T.travel + T.think + T.out) {
      const k = (c - T.travel - T.think) / T.out; s.n = 4; setStep(3);
      coin.visible = true; coin.position.copy((bet ? pOut : pBack).getPointAt(Math.min(k * 1.05, 1)));
      setCap(bet ? `Through to the book: ${play.book}, ${play.stake}.` : "Your money comes back to you.");
    } else {
      s.n = 4; coin.visible = false;
      setCap(bet ? `Through to the book: ${play.book}, ${play.stake}.` : "Your money comes back to you.");
    }
    coin.rotation.y += 0.25;

    // gate + book feedback
    const open = c >= T.travel + T.think - 0.3 && c < T.travel + T.think + T.out;
    flap.rotation.y = THREE.MathUtils.lerp(flap.rotation.y, open && bet ? -1.2 : 0, 0.15);
    gateLamp.material.emissive.setHex(bet ? 0x1fa255 : 0xc4574a);
    gateLamp.material.emissiveIntensity = c >= T.travel + T.think * 0.75 ? 1.6 : 0;
    const flash = bet && c >= T.travel + T.think + T.out * 0.9;
    bulbs.forEach((b, i) => (b.material.emissiveIntensity = flash ? (Math.floor(t * 8 + i) % 2 ? 1.8 : 0.2) : 0.25 + 0.15 * Math.sin(t * 3 + i)));
    if (n !== lastPlay) { lastPlay = n; }
    const key = JSON.stringify(s);
    if (key !== lastScreen) { lastScreen = key; screen.draw(s); }
    if (!still && Math.floor(t * 2) % 2 !== marquee.on) { marquee.on = Math.floor(t * 2) % 2; marquee.draw(marquee.on); }

    // puck scrimmage while thinking
    pucks.forEach(p => {
      const d = p.userData, a = t * (thinking ? 2.4 : 0.6) + d.ph;
      p.position.x = d.side * (0.35 + 0.18 * d.k) + Math.sin(a) * (thinking ? 0.35 : 0.08);
      p.position.z = (d.k - 2) * 0.38 + Math.cos(a * 1.3) * (thinking ? 0.25 : 0.05);
    });

    flares.forEach(f => f.position.lerpVectors(sunPos, cam.position, f.userData.k * 0.9));
    renderer.render(scene, cam);
    pin(tags.you, you, new THREE.Vector3(0, 3.9, 0));
    pin(tags.sim, sim, new THREE.Vector3(0, 5.0, 0));
    pin(tags.book, book, new THREE.Vector3(0, 4.7, 0));
    if (tags.back) { v.copy(pBack.getPointAt(0.45)).add(new THREE.Vector3(0, -0.2, 0)).project(cam);
      tags.back.style.transform = `translate(-50%,-150%) translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight}px)`; }
    if (running && !still) raf = requestAnimationFrame(frame);
  };

  const io = new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (running) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  }, {threshold: 0.05});
  io.observe(root);
  document.fonts && document.fonts.ready.then(() => { marquee.draw(0); lastScreen = ""; if (still) frame(); });
  root.classList.add("ready");
  if (still) frame();
}
