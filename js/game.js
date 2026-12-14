/* Движок «Латай-Беги»: бегун, ямы, фигуры-заплатки, отрисовка на canvas. */
(function () {
  'use strict';
  const C = LB.CONFIG;
  const SH = LB.Shapes;
  const LV = LB.Levels;
  const AU = LB.Audio;
  const TAU = Math.PI * 2;

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  let scale = 2;
  let skyGrad = null;

  /* лоток фигур в небе над бегуном */
  const TRAY = { top: 190, h: 96, slotW: 92, gap: 10, piece: 0.56, grab: 0.74 };

  const DEFAULT_KEYS = { rotate: 'Space', prev: 'ArrowLeft', next: 'ArrowRight', place: 'Enter' };
  let KEYS = Object.assign({}, DEFAULT_KEYS);

  function setKeys(k) {
    KEYS = Object.assign({}, DEFAULT_KEYS);
    if (k) {
      for (const act in DEFAULT_KEYS) {
        if (typeof k[act] === 'string' && k[act]) KEYS[act] = k[act];
      }
    }
    return Object.assign({}, KEYS);
  }

  const HOOKS = {
    onStart: null,
    onMenu: null,
    onHud: null,
    onLevel: null,
    onGameOver: null,
    onFinish: null,
    onPause: null
  };

  const G = {
    phase: 'menu',
    level: 1,
    cfg: null,
    dist: 0,
    totalPx: 0,
    patched: 0,
    pits: [],
    pitTotal: 0,
    tray: [],
    drag: null,
    sel: 0,
    nextId: 1,
    speed: 0,
    bgOff: 0,
    runPhase: 0,
    time: 0,
    shake: 0,
    particles: [],
    ripples: [],
    fall: null,
    finishT: 0,
    finished: false,
    fwNext: 0,
    sandbox: false
  };

  /* ---------- утилиты ---------- */

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function snapshot() {
    return {
      phase: G.phase,
      level: G.level,
      group: G.cfg ? G.cfg.group : 'a',
      name: G.cfg ? G.cfg.name : '',
      meters: Math.round(G.totalPx / C.pxPerMeter),
      patched: G.patched,
      total: G.pitTotal,
      progress: G.pitTotal ? clamp(G.patched / G.pitTotal, 0, 1) : 0,
      speed: G.speed,
      difficulty: G.cfg ? G.cfg.difficulty : LV.active()
    };
  }

  /* ---------- лоток фигур ---------- */

  function trayW() {
    const k = G.tray.length;
    return k * TRAY.slotW + Math.max(0, k - 1) * TRAY.gap;
  }

  function slotCenter(i) {
    const total = trayW();
    return {
      x: (C.W - total) / 2 + i * (TRAY.slotW + TRAY.gap) + TRAY.slotW / 2,
      y: TRAY.top + TRAY.h / 2
    };
  }

  function makePiece(shapeId, slot) {
    const steps = G.cfg.rotated ? Math.floor(Math.random() * 4) : 0;
    const c = slotCenter(slot);
    return {
      shapeId,
      slot,
      steps,
      angle: steps * Math.PI / 2 - 0.5,
      angleTarget: steps * Math.PI / 2,
      state: 'ready',
      x: c.x,
      y: c.y,
      intro: 0.3,
      cool: 0,
      rt: 0,
      fromX: 0,
      fromY: 0
    };
  }

  function buildTray() {
    const shapes = G.cfg.shapes.slice();
    for (let i = shapes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = shapes[i]; shapes[i] = shapes[j]; shapes[j] = t;
    }
    const count = clamp(G.cfg.tray || shapes.length, 1, shapes.length);
    const first = G.pits.length ? G.pits[0].shapeId : null;
    if (first) {
      const fi = shapes.indexOf(first);
      if (fi === -1) shapes[0] = first;
      else if (fi >= count) { shapes[fi] = shapes[0]; shapes[0] = first; }
    }
    G.tray = shapes.slice(0, count).map((id, i) => makePiece(id, i));
    G.sel = 0;
    G.drag = null;
  }

  /* какие формы понадобятся в ближайших ямах */
  function neededShapes() {
    const out = [];
    for (const p of G.pits) {
      if (p.state !== 'open') continue;
      if (p.x + p.w < C.runnerX - 40) continue;
      out.push(p.shapeId);
      if (out.length >= 2) break;
    }
    return out;
  }

  function refillPiece(p, slot) {
    const need = neededShapes();
    const others = G.tray.filter(q => q !== p).map(q => q.shapeId);
    const missing = need.find(id => others.indexOf(id) === -1);
    p.shapeId = missing || pick(G.cfg.shapes);
    p.slot = slot;
    p.steps = G.cfg.rotated ? Math.floor(Math.random() * 4) : 0;
    p.angleTarget = p.steps * Math.PI / 2;
    p.angle = p.angleTarget - 0.55;
    p.state = 'ready';
    p.intro = 0.3;
    const c = slotCenter(slot);
    p.x = c.x;
    p.y = c.y;
  }

  function updateTray(dt) {
    for (let i = 0; i < G.tray.length; i++) {
      const p = G.tray[i];
      const c = slotCenter(i);
      if (p.intro > 0) p.intro = Math.max(0, p.intro - dt);

      if (Math.abs(p.angleTarget - p.angle) > 0.002) {
        p.angle += (p.angleTarget - p.angle) * Math.min(1, dt * 16);
      } else {
        p.angle = p.angleTarget;
      }

      if (p.state === 'reject') {
        p.rt = Math.min(1, p.rt + dt / 0.3);
        const k = 1 - Math.pow(1 - p.rt, 3);
        p.x = lerp(p.fromX, c.x, k);
        p.y = lerp(p.fromY, c.y, k) - Math.sin(k * Math.PI) * 46;
        if (p.rt >= 1) p.state = 'ready';
      } else if (p.state === 'empty') {
        p.cool -= dt;
        if (p.cool <= 0) refillPiece(p, i);
      } else if (p.state === 'ready') {
        p.x = c.x;
        p.y = c.y;
      }
    }
  }

  function rotatePiece(p) {
    if (!p || p.state !== 'ready') return false;
    p.steps = (p.steps + 1) % 4;
    p.angleTarget += Math.PI / 2;
    AU.play('rotate');
    return true;
  }

  /* ---------- запуск и уровни ---------- */

  function buildPits(cfg) {
    const pits = [];
    let prev = null;
    for (let i = 0; i < cfg.pits; i++) {
      let id = pick(cfg.shapes);
      if (cfg.shapes.length > 1 && id === prev) {
        id = cfg.shapes[(cfg.shapes.indexOf(id) + 1) % cfg.shapes.length];
      }
      prev = id;
      const d = SH.get(id);
      pits.push({
        id: G.nextId++,
        shapeId: id,
        w: d.w,
        h: d.h,
        x: C.W + 200 + i * cfg.spacing,
        state: 'open',
        reject: 0,
        pop: 0
      });
    }
    return pits;
  }

  function start(level, difficulty) {
    if (difficulty) LV.setActive(difficulty);
    G.level = clamp(Math.round(level) || 1, 1, 50);
    G.cfg = LV.forLevel(G.level);
    G.dist = 0;
    G.totalPx = 0;
    G.patched = 0;
    G.pits = buildPits(G.cfg);
    G.pitTotal = G.pits.length;
    G.particles.length = 0;
    G.ripples.length = 0;
    G.fall = null;
    G.shake = 0;
    G.speed = G.cfg.speed;
    G.finishT = 0;
    G.finished = false;
    G.sandbox = false;
    G.phase = 'playing';
    buildTray();
    AU.init();
    if (HOOKS.onStart) HOOKS.onStart(snapshot());
    pushHud(true);
  }

  function toMenu() {
    G.phase = 'menu';
    G.pits = [];
    G.tray = [];
    G.drag = null;
    G.particles.length = 0;
    G.ripples.length = 0;
    G.fall = null;
    G.dist = 0;
    G.totalPx = 0;
    G.patched = 0;
    G.pitTotal = 0;
    G.speed = 0;
    if (HOOKS.onMenu) HOOKS.onMenu();
  }

  function levelUp() {
    if (G.level >= 50) { finish(); return; }
    G.level++;
    G.cfg = LV.forLevel(G.level);
    G.dist = 0;
    G.pits = buildPits(G.cfg);
    G.pitTotal = G.pits.length;
    G.patched = 0;
    buildTray();
    G.speed = G.cfg.speed;
    AU.play('level');
    burst(C.runnerX, C.groundY - 30, 18, C.colors.sun, 1.5);
    if (HOOKS.onLevel) HOOKS.onLevel(snapshot());
  }

  function finish() {
    G.phase = 'finish';
    G.finishT = 0;
    G.finished = false;
    G.fwNext = 0.45;
    G.pits = [];
    G.tray = [];
    G.drag = null;
    AU.play('finish');
  }

  /* ---------- механика ---------- */

  function toCanvas(e) {
    const r = stage.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * C.W / r.width,
      y: (e.clientY - r.top) * C.H / r.height
    };
  }

  function trayHit(pt) {
    for (let i = G.tray.length - 1; i >= 0; i--) {
      if (G.tray[i].state !== 'ready') continue;
      const c = slotCenter(i);
      if (Math.abs(pt.x - c.x) <= TRAY.slotW / 2 && Math.abs(pt.y - c.y) <= TRAY.h / 2 + 6) return i;
    }
    return -1;
  }

  /* яма под точкой сброса: ниже лотка и рядом по горизонтали */
  function pitAt(x, y) {
    if (y < C.groundY - 130) return null;
    let best = null;
    let bd = Infinity;
    for (const p of G.pits) {
      if (p.state !== 'open') continue;
      const d = Math.abs(x - (p.x + p.w / 2));
      if (d <= p.w / 2 + 74 && d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function placePiece(p, pit) {
    if (pit.shapeId === p.shapeId && SH.fits(p.steps, p.shapeId)) {
      pit.state = 'filled';
      pit.pop = 0.32;
      G.patched++;
      AU.play('patch');
      burst(pit.x + pit.w / 2, C.groundY + pit.h * 0.34, 14, C.colors.pieceLight, 1.1);
      G.shake = Math.max(G.shake, 0.14);
      p.state = 'empty';
      p.cool = 0.7;
      p.intro = 0;
      return true;
    }
    pit.reject = 0.5;
    AU.play('wrong');
    burst(pit.x + pit.w / 2, C.groundY + pit.h * 0.4, 8, C.colors.pieceDark, 1.2);
    G.shake = Math.max(G.shake, 0.22);
    returnPiece(p);
    return false;
  }

  function returnPiece(p) {
    p.state = 'reject';
    p.rt = 0;
    p.fromX = p.x;
    p.fromY = p.y;
  }

  function quickDrop() {
    const pit = G.pits.find(q => q.state === 'open' && q.x > C.runnerX);
    const p = G.tray[G.sel];
    if (!pit || !p || p.state !== 'ready') return null;
    return placePiece(p, pit);
  }

  function fall(p) {
    G.phase = 'falling';
    G.fall = { t: 0, x: C.runnerX, y: 0, vy: 60, rot: 0, pit: p, done: false };
    G.drag = null;
    stage.classList.remove('dragging');
    for (const q of G.tray) if (q.state === 'drag') q.state = 'ready';
    G.shake = 0.9;
    AU.play('fall');
  }

  function updatePits(dt) {
    for (const p of G.pits) {
      if (p.reject > 0) p.reject = Math.max(0, p.reject - dt);
      if (p.pop > 0) p.pop = Math.max(0, p.pop - dt);
    }
    if (G.phase !== 'playing') return;
    const front = C.runnerX + C.runnerHalf;
    for (const p of G.pits) {
      if (p.state === 'open' && p.x <= front) { fall(p); return; }
    }
  }

  function levelDone() {
    if (G.sandbox || !G.pits.length) return;
    const last = G.pits[G.pits.length - 1];
    if (last.x + last.w > C.runnerX - 40) return;
    if (!G.pits.every(p => p.state === 'filled')) return;
    levelUp();
  }

  /* ---------- частицы ---------- */

  function burst(x, y, n, color, power) {
    for (let i = 0; i < n; i++) {
      if (G.particles.length > 420) break;
      const a = Math.random() * TAU;
      const sp = rnd(50, 200) * (power || 1);
      const life = rnd(0.35, 0.8);
      G.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70,
        g: 620,
        life, max: life,
        color,
        size: rnd(2, 4.6),
        square: Math.random() < 0.35
      });
    }
  }

  function fwBurst(x, y) {
    const palette = ['#F0B429', '#E4572E', '#4FC3A1', '#5B8DEF', '#F58C5F', '#FFF1C9'];
    const color = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < 30; i++) {
      if (G.particles.length > 520) break;
      const a = (i / 30) * TAU + rnd(-0.1, 0.1);
      const sp = rnd(50, 170);
      const life = rnd(0.7, 1.4);
      G.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: 150,
        life, max: life,
        color,
        size: rnd(2, 3.6),
        square: false
      });
    }
  }

  function updateParticles(dt) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const q = G.particles[i];
      q.life -= dt;
      if (q.life <= 0) { G.particles.splice(i, 1); continue; }
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 0.992;
    }
  }

  function addRipple(x, y) {
    G.ripples.push({ x, y, t: 0, life: 0.45 });
    if (G.ripples.length > 12) G.ripples.shift();
  }

  function updateRipples(dt) {
    for (let i = G.ripples.length - 1; i >= 0; i--) {
      G.ripples[i].t += dt;
      if (G.ripples[i].t >= G.ripples[i].life) G.ripples.splice(i, 1);
    }
  }

  /* ---------- обновление ---------- */

  function update(dt) {
    G.time += dt;
    G.shake = Math.max(0, G.shake - dt * 1.9);
    updateParticles(dt);
    updateRipples(dt);

    if (G.phase === 'playing') {
      G.speed = G.cfg.speed;
      const move = G.speed * dt;
      G.dist += move;
      G.totalPx += move;
      G.bgOff += move;
      G.runPhase += dt * (4.4 + G.speed / 62);

      G.dust = (G.dust || 0) - dt;
      if (G.dust <= 0) {
        G.dust = 0.085;
        G.particles.push({
          x: C.runnerX - 6, y: C.groundY - 2,
          vx: rnd(-70, -20), vy: rnd(-34, -8), g: 120,
          life: 0.42, max: 0.42, color: 'rgba(214,190,158,.85)',
          size: rnd(1.4, 2.8), square: false
        });
      }

      for (const p of G.pits) p.x -= move;
      updateTray(dt);
      updatePits(dt);
      if (G.phase === 'playing') levelDone();
    } else if (G.phase === 'finish') {
      G.speed = Math.max(0, G.speed - 300 * dt);
      const move = G.speed * dt;
      G.totalPx += move;
      G.bgOff += move;
      G.runPhase += dt * (4.4 + G.speed / 62);
      G.finishT += dt;

      if (G.finishT > 0.55 && G.finishT < 6.5) {
        G.fwNext -= dt;
        if (G.fwNext <= 0) {
          G.fwNext = rnd(0.28, 0.55);
          fwBurst(rnd(120, C.W - 120), rnd(70, 250));
          if (Math.random() < 0.55) AU.play('boom');
        }
      }
      if (G.finishT > 1.7 && !G.finished) {
        G.finished = true;
        if (HOOKS.onFinish) HOOKS.onFinish(snapshot());
      }
    } else if (G.phase === 'falling') {
      const f = G.fall;
      f.t += dt;
      f.vy += 1500 * dt;
      f.y += f.vy * dt;
      const targetX = f.pit.x + f.pit.w * 0.42;
      f.x += (Math.min(C.runnerX + 46, targetX) - f.x) * Math.min(1, dt * 7);
      f.rot = Math.min(1.15, f.t * 2.4);
      G.shake = Math.max(G.shake, 0.85 - f.t * 0.55);
      if (f.t > 1.05 && !f.done) {
        f.done = true;
        G.phase = 'gameover';
        if (HOOKS.onGameOver) HOOKS.onGameOver(snapshot());
      }
    } else if (G.phase === 'menu') {
      G.bgOff += dt * 24;
      G.runPhase += dt * 2.2;
      G.speed = 0;
    }

    pushHud(false);
  }

  let lastHud = { level: -1, meters: -1, patched: -1, progress: -1 };
  function pushHud(force) {
    if (!HOOKS.onHud) return;
    const s = snapshot();
    if (force ||
      s.level !== lastHud.level ||
      s.meters !== lastHud.meters ||
      s.patched !== lastHud.patched ||
      Math.abs(s.progress - lastHud.progress) > 0.004) {
      lastHud = s;
      HOOKS.onHud(s);
    }
  }

  /* ---------- отрисовка ---------- */

  function resize() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    scale = w / C.W;
    skyGrad = null;
  }

  function drawSky() {
    if (!skyGrad) {
      skyGrad = ctx.createLinearGradient(0, 0, 0, C.groundY + 20);
      skyGrad.addColorStop(0, C.colors.skyTop);
      skyGrad.addColorStop(0.55, C.colors.skyMid);
      skyGrad.addColorStop(1, C.colors.skyBottom);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, C.W, C.H);
  }

  function drawSun() {
    const x = 792, y = 100;
    const g = ctx.createRadialGradient(x, y, 8, x, y, 150);
    g.addColorStop(0, 'rgba(255,206,128,.55)');
    g.addColorStop(0.45, 'rgba(255,196,107,.22)');
    g.addColorStop(1, 'rgba(255,196,107,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 150, 0, TAU);
    ctx.fill();
    ctx.fillStyle = C.colors.sun;
    ctx.beginPath();
    ctx.arc(x, y, 44, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,.55)';
    ctx.beginPath();
    ctx.arc(x - 12, y - 12, 16, 0, TAU);
    ctx.fill();
  }

  function drawCloud(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.arc(30, 4, 20, 0, TAU);
    ctx.arc(-30, 6, 18, 0, TAU);
    ctx.arc(8, -14, 20, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawClouds() {
    const off = G.bgOff * 0.18 + G.time * 5;
    const span = C.W + 460;
    for (let i = 0; i < 5; i++) {
      const x = ((i * 293 - off) % span + span) % span - 230;
      const y = 66 + (i % 3) * 54;
      drawCloud(x, y, 0.7 + (i % 4) * 0.14);
    }
  }

  function drawHills(off, color, radius, span, baseY) {
    ctx.fillStyle = color;
    const shift = off % span;
    for (let i = -1; i < Math.ceil(C.W / span) + 2; i++) {
      const x = i * span - shift;
      ctx.beginPath();
      ctx.arc(x, baseY, radius, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawParallax() {
    drawHills(G.bgOff * 0.1, C.colors.hillFar, 200, 330, C.groundY + 70);
    drawHills(G.bgOff * 0.24 + 120, C.colors.hillNear, 136, 260, C.groundY + 48);
  }

  /* пустота под платформой: в неё проваливаются ямы */
  function drawVoid() {
    const g = ctx.createLinearGradient(0, C.groundY, 0, C.H);
    g.addColorStop(0, '#24201A');
    g.addColorStop(0.25, '#15120F');
    g.addColorStop(1, C.colors.earth);
    ctx.fillStyle = g;
    ctx.fillRect(0, C.groundY, C.W, C.H - C.groundY);
  }

  function slabGradient() {
    const g = ctx.createLinearGradient(0, C.groundY, 0, C.groundY + 190);
    g.addColorStop(0, C.colors.slabTop);
    g.addColorStop(0.45, '#B08F63');
    g.addColorStop(1, C.colors.slabBottom);
    return g;
  }

  function drawSlab() {
    ctx.beginPath();
    ctx.rect(-6, C.groundY, C.W + 12, C.H - C.groundY + 12);
    for (const p of G.pits) {
      if (p.state !== 'filled') {
        SH.addSub(ctx, p.shapeId, p.x + p.w / 2, C.groundY + p.h / 2, 0);
      }
    }
    ctx.fillStyle = slabGradient();
    ctx.fill('evenodd');
  }

  function drawGroundTicks() {
    const step = 58;
    const off = G.bgOff % step;

    ctx.fillStyle = 'rgba(255,249,238,.85)';
    for (let x = -off; x < C.W + step; x += step) {
      let inside = false;
      for (const p of G.pits) {
        if (x + step > p.x - 6 && x < p.x + p.w + 6) { inside = true; break; }
      }
      if (!inside) ctx.fillRect(x, C.groundY - 7, step, 4);
    }

    ctx.fillStyle = 'rgba(90,66,42,.20)';
    for (let x = -off; x < C.W; x += step) {
      let inside = false;
      for (const p of G.pits) {
        if (x > p.x - 16 && x < p.x + p.w + 16) { inside = true; break; }
      }
      if (!inside) {
        ctx.fillRect(x, C.groundY + 16, 3, 14);
        ctx.fillRect(x + 26, C.groundY + 46, 3, 10);
      }
    }
  }

  function drawPits() {
    for (const p of G.pits) {
      const cx = p.x + p.w / 2;
      const cy = C.groundY + p.h / 2;

      if (p.state === 'filled') {
        const g = ctx.createLinearGradient(0, C.groundY, 0, C.groundY + p.h);
        g.addColorStop(0, '#d9612f');
        g.addColorStop(1, C.colors.patch);
        SH.paint(ctx, p.shapeId, cx, cy, 0, {
          fill: g, stroke: C.colors.patchDark, lineWidth: 3.5
        });
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(0.84, 0.84);
        SH.path(ctx, p.shapeId, 0, 0, 0);
        ctx.setLineDash([7, 6]);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = C.colors.stitch;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      /* отказ: яма мигает красным контуром */
      if (p.reject > 0) {
        const k = p.reject / 0.5;
        ctx.globalAlpha = k * 0.9;
        ctx.strokeStyle = '#C0392B';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        SH.path(ctx, p.shapeId, cx, cy, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      /* дно ямы: почти чёрное, с лёгким светом снизу */
      SH.paint(ctx, p.shapeId, cx, cy, 0, { fill: '#080706' });

      ctx.save();
      SH.path(ctx, p.shapeId, cx, cy, 0);
      ctx.clip();
      const depth = ctx.createLinearGradient(0, C.groundY, 0, C.groundY + p.h * 1.6);
      depth.addColorStop(0, 'rgba(0,0,0,.85)');
      depth.addColorStop(0.5, 'rgba(0,0,0,.35)');
      depth.addColorStop(1, 'rgba(150,120,86,.16)');
      ctx.fillStyle = depth;
      ctx.fillRect(p.x - 20, C.groundY - 6, p.w + 40, p.h + 30);
      ctx.restore();

      /* светлая кромка по краю платформы, прерывается на яме */
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x - 60, C.groundY - 7, p.w + 120, 5);
      SH.addSub(ctx, p.shapeId, cx, cy, 0);
      ctx.clip('evenodd');
      ctx.fillStyle = 'rgba(255,249,238,.85)';
      ctx.fillRect(p.x - 60, C.groundY - 7, p.w + 120, 5);
      ctx.restore();

      /* тёмная фаска внутри ямы под кромкой */
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x - 24, C.groundY, p.w + 48, 26);
      ctx.clip();
      ctx.lineJoin = 'round';
      SH.path(ctx, p.shapeId, cx, cy, 0);
      ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFinishLine() {
    if (G.phase !== 'finish') return;
    const k = Math.min(1, G.finishT / 0.45);
    const x = C.runnerX + 120 - (1 - k) * 70;
    const top = C.groundY - 128;
    const w = 132;

    ctx.save();
    ctx.globalAlpha = k;

    ctx.fillStyle = '#f6e7c8';
    ctx.fillRect(x, top, 9, 128);
    ctx.fillRect(x + w - 9, top, 9, 128);

    const cell = 15;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#1d1712' : '#fff7ea';
        ctx.fillRect(x + 9 + c * cell, top + r * cell, cell, cell);
      }
    }

    ctx.fillStyle = '#fff7ea';
    ctx.strokeStyle = '#1d1712';
    ctx.lineWidth = 2.5;
    roundRect(x + 26, top + 34, w - 52, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d1712';
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ФИНИШ', x + w / 2, top + 47);

    ctx.restore();
  }

  /* высота, на которую бегун поднимается, пробегая по залатанной яме */
  function patchLift() {
    let lift = 0;
    for (const p of G.pits) {
      if (p.state !== 'filled') continue;
      const left = p.x - 12;
      const right = p.x + p.w + 12;
      if (C.runnerX > left && C.runnerX < right) {
        const k = 1 - Math.abs((C.runnerX - left) / (right - left) - 0.5) * 2;
        lift = Math.max(lift, 4.5 * Math.min(1, k * 1.6));
      }
    }
    return lift;
  }

  function drawRunner() {
    if (G.phase === 'gameover') return;

    const falling = G.phase === 'falling' && G.fall;
    const moving = G.phase === 'playing' || (G.phase === 'finish' && G.speed > 12);
    const run = moving ? 1 : (G.phase === 'finish' ? 0.4 : 0.1);
    const ph = G.runPhase;
    const bob = Math.abs(Math.sin(ph)) * 3 * run + Math.sin(G.time * 2.6) * 0.6;
    const x0 = falling ? G.fall.x : C.runnerX;
    const y0 = falling ? G.fall.y : 0;
    const lift = falling ? 0 : patchLift();

    if (!falling) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(x0 + 2, C.groundY - lift + 2, 17, 4.4, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(x0, C.groundY + y0 - bob - lift);
    if (falling) ctx.rotate(G.fall.rot);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    /* ноги */
    for (let i = 0; i < 2; i++) {
      const p = ph + i * Math.PI;
      const a = Math.sin(p) * 0.82 * run;
      const bend = Math.max(0, Math.cos(p)) * 0.85 * run;
      const hipY = -24;
      const kx = Math.sin(a) * 13;
      const ky = hipY + Math.cos(a) * 13;
      const b = a + bend;
      const fx = kx + Math.sin(b) * 11;
      const fy = ky + Math.cos(b) * 11;

      ctx.beginPath();
      ctx.moveTo(0, hipY);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.strokeStyle = C.colors.runnerDark;
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = i === 0 ? C.colors.runner : C.colors.runnerLight;
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.fillStyle = C.colors.runnerDark;
      ctx.beginPath();
      ctx.ellipse(fx + 3, fy + 1, 6, 3.4, 0, 0, TAU);
      ctx.fill();
    }

    /* шарф */
    const wave = Math.sin(ph * 1.6) * 5;
    ctx.beginPath();
    ctx.moveTo(-2, -52);
    ctx.quadraticCurveTo(-20, -54 + wave, -34, -44 + wave);
    ctx.strokeStyle = C.colors.scarf;
    ctx.lineWidth = 8;
    ctx.stroke();

    /* рука за корпусом */
    drawArm(ph + Math.PI, -1);

    /* корпус */
    ctx.fillStyle = C.colors.runner;
    ctx.strokeStyle = C.colors.runnerDark;
    ctx.lineWidth = 3;
    roundRect(-11, -52, 22, 30, 9);
    ctx.fill();
    ctx.stroke();

    /* рука перед корпусом */
    drawArm(ph, 1);

    /* голова */
    ctx.fillStyle = C.colors.skin;
    ctx.strokeStyle = C.colors.runnerDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -64, 12.5, 0, TAU);
    ctx.fill();
    ctx.stroke();

    /* волосы */
    ctx.fillStyle = C.colors.hair;
    ctx.beginPath();
    ctx.arc(0, -65, 12.5, Math.PI * 0.86, Math.PI * 0.14, false);
    ctx.quadraticCurveTo(6, -76, 0, -76);
    ctx.closePath();
    ctx.fill();

    /* глаз и улыбка */
    ctx.fillStyle = C.colors.ink;
    ctx.beginPath();
    ctx.arc(5.4, -66, 1.9, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = C.colors.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(5.5, -61.5, 3.2, 0.25, Math.PI * 0.72);
    ctx.stroke();

    ctx.restore();

    function drawArm(p, side) {
      const a = Math.sin(p) * 0.75 * run;
      const sx = 0;
      const sy = -46;
      const ex = sx + Math.sin(a + Math.PI * 0.5) * 16 * side;
      const ey = sy + Math.cos(a) * 16;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = C.colors.runnerDark;
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = side > 0 ? C.colors.runner : C.colors.runnerLight;
      ctx.lineWidth = 3.8;
      ctx.stroke();
    }
  }

  function paintPiece(id, x, y, angle, sc, alpha, glow) {
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.35 * glow;
      ctx.fillStyle = '#F0B429';
      SH.paint(ctx, id, x, y, angle, { scale: sc * 1.09, fill: '#F0B429' });
      ctx.restore();
    }
    SH.paint(ctx, id, x, y, angle, {
      scale: sc,
      fill: C.colors.piece,
      stroke: C.colors.pieceDark,
      lineWidth: 3.5,
      alpha: alpha
    });
    SH.paint(ctx, id, x, y, angle, {
      scale: sc * 0.9,
      stroke: 'rgba(255,214,190,.28)',
      lineWidth: 2,
      alpha: alpha
    });
  }

  function drawTray() {
    if (!G.tray.length) return;
    if (G.phase !== 'playing' && G.phase !== 'paused') return;

    const total = trayW();
    const x = (C.W - total) / 2;
    const pad = 14;

    roundRect(x - pad, TRAY.top - pad, total + pad * 2, TRAY.h + pad * 2, 26);
    ctx.fillStyle = 'rgba(255,247,234,.74)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(29,23,18,.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    for (let i = 0; i < G.tray.length; i++) {
      const p = G.tray[i];
      const c = slotCenter(i);
      const active = G.sel === i && p.state === 'ready';

      roundRect(c.x - TRAY.slotW / 2 + 4, c.y - TRAY.h / 2 + 4, TRAY.slotW - 8, TRAY.h - 8, 16);
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = active ? 2.6 : 2;
      ctx.strokeStyle = active ? 'rgba(228,87,46,.9)' : 'rgba(29,23,18,.16)';
      ctx.stroke();
      ctx.setLineDash([]);

      if (p.state === 'empty' || p.state === 'drag') continue;

      const sc = TRAY.piece * (p.state === 'reject' ? 1 : 0.72 + 0.28 * (1 - p.intro / 0.3));
      const bob = p.state === 'ready' ? Math.sin(G.time * 2 + i * 0.9) * 2 : 0;
      const py = p.state === 'reject' ? p.y : c.y + bob;

      if (p.state === 'ready') {
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 34, 26, 6, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      paintPiece(p.shapeId, p.x, py, p.angle, sc, 1, active ? 0.35 : 0);
    }
  }

  /* призрак фигуры над ямой, куда её сейчас отпустят */
  function drawGhost() {
    if (!G.drag) return;
    const p = G.drag.piece;
    const pit = pitAt(p.x, p.y);
    if (!pit) return;
    const ok = pit.shapeId === p.shapeId && SH.fits(p.steps, p.shapeId);
    SH.paint(ctx, p.shapeId, pit.x + pit.w / 2, C.groundY + pit.h / 2, p.steps * Math.PI / 2, {
      fill: ok ? 'rgba(79,195,161,.5)' : 'rgba(228,87,46,.42)',
      stroke: ok ? '#2E8B72' : '#A3300F',
      lineWidth: 3.5
    });
  }

  function drawDrag() {
    if (!G.drag) return;
    const p = G.drag.piece;
    if (G.drag.y > C.groundY - 190) {
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = '#1d1712';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 30);
      ctx.lineTo(p.x, C.groundY - 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    paintPiece(p.shapeId, p.x, p.y, p.angle, TRAY.grab, 1, 0.65);
  }

  function drawParticles() {
    for (const q of G.particles) {
      const a = clamp(q.life / q.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      if (q.square) {
        ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      } else {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawRipples() {
    for (const r of G.ripples) {
      const k = r.t / r.life;
      ctx.globalAlpha = (1 - k) * 0.55;
      ctx.strokeStyle = '#1d1712';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 8 + k * 26, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const sh = G.shake;
    if (sh > 0.01) {
      ctx.translate((Math.random() - 0.5) * 12 * sh, (Math.random() - 0.5) * 12 * sh);
    }

    drawSky();
    drawSun();
    drawClouds();
    drawParallax();
    drawVoid();
    drawSlab();
    drawGroundTicks();
    drawPits();
    drawFinishLine();
    drawRunner();
    drawTray();
    drawGhost();
    drawDrag();
    drawParticles();
    drawRipples();
  }

  /* ---------- ввод ---------- */

  stage.addEventListener('pointerdown', function (e) {
    if (G.phase !== 'playing') return;
    if (e.target && e.target.closest && e.target.closest('button, a, .overlay')) return;
    const pt = toCanvas(e);
    const i = trayHit(pt);
    if (i < 0) {
      addRipple(pt.x, pt.y);
      return;
    }
    const p = G.tray[i];
    p.state = 'drag';
    p.x = pt.x;
    p.y = pt.y;
    G.sel = i;
    G.drag = { piece: p, slot: i, x: pt.x, y: pt.y, sx: pt.x, sy: pt.y, moved: false };
    stage.classList.add('dragging');
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
  }, { passive: true });

  stage.addEventListener('pointermove', function (e) {
    const d = G.drag;
    if (!d) return;
    const pt = toCanvas(e);
    d.x = pt.x;
    d.y = pt.y;
    d.piece.x = pt.x;
    d.piece.y = pt.y;
    if (!d.moved && Math.hypot(pt.x - d.sx, pt.y - d.sy) > 12) d.moved = true;
  }, { passive: true });

  function endDrag(cancel) {
    const d = G.drag;
    if (!d) return;
    G.drag = null;
    stage.classList.remove('dragging');
    const p = d.piece;
    const c = slotCenter(d.slot);
    if (cancel) {
      p.state = 'ready';
      p.x = c.x;
      p.y = c.y;
      return;
    }
    if (!d.moved) {
      /* короткий тап — поворот на 90° */
      p.state = 'ready';
      p.x = c.x;
      p.y = c.y;
      rotatePiece(p);
      return;
    }
    const pit = pitAt(p.x, p.y);
    if (pit) placePiece(p, pit);
    else returnPiece(p);
  }

  stage.addEventListener('pointerup', function () { endDrag(false); });
  stage.addEventListener('pointercancel', function () { endDrag(true); });

  window.addEventListener('keydown', function (e) {
    if (window.__LBKeyCapture || G.phase !== 'playing' && G.phase !== 'paused') return;
    if (e.code === KEYS.rotate) {
      if (G.phase === 'playing') {
        e.preventDefault();
        rotatePiece(G.tray[G.sel]);
      }
    } else if (e.code === KEYS.prev || e.code === KEYS.next) {
      if (G.phase !== 'playing' || !G.tray.length) return;
      e.preventDefault();
      G.sel = (G.sel + (e.code === KEYS.next ? 1 : G.tray.length - 1)) % G.tray.length;
    } else if (e.code === KEYS.place) {
      if (G.phase !== 'playing') return;
      e.preventDefault();
      quickDrop();
    } else if (/^Digit[1-9]$/.test(e.code)) {
      if (G.phase !== 'playing') return;
      const i = Number(e.code.slice(5)) - 1;
      if (i < G.tray.length) G.sel = i;
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (G.phase === 'playing') {
        e.preventDefault();
        pause();
      } else if (G.phase === 'paused') {
        e.preventDefault();
        resume();
      }
    }
  });

  function pause() {
    if (G.phase !== 'playing') return false;
    G.phase = 'paused';
    stage.classList.remove('dragging');
    G.drag = null;
    for (let i = 0; i < G.tray.length; i++) {
      const p = G.tray[i];
      if (p.state === 'drag') {
        const c = slotCenter(i);
        p.state = 'ready';
        p.x = c.x;
        p.y = c.y;
      }
    }
    if (HOOKS.onPause) HOOKS.onPause(true, snapshot());
    return true;
  }

  function resume() {
    if (G.phase !== 'paused') return false;
    G.phase = 'playing';
    for (const p of G.tray) if (p.state === 'drag') p.state = 'ready';
    if (HOOKS.onPause) HOOKS.onPause(false, snapshot());
    return true;
  }

  /* ---------- цикл ---------- */

  let last = 0;
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });

  resize();
  requestAnimationFrame(frame);

  /* ---------- отладочный интерфейс (для автотестов) ---------- */

  const debug = {
    start(level, difficulty) { start(level || 1, difficulty); },
    sandbox(level, difficulty) {
      start(level || 1, difficulty);
      G.sandbox = true;
      return snapshot();
    },
    placePit(shapeId, steps, dx) {
      const d = SH.get(shapeId);
      G.sandbox = true;
      G.pits = [{
        id: G.nextId++,
        shapeId,
        w: d.w,
        h: d.h,
        x: C.runnerX + (dx == null ? 320 : dx),
        state: 'open',
        reject: 0,
        pop: 0
      }];
      G.pitTotal = 1;
      G.patched = 0;
      for (const q of G.tray) { q.state = 'ready'; q.rt = 0; }
      if (!G.tray.some(p => p.shapeId === shapeId)) {
        G.tray[0].shapeId = shapeId;
        G.tray[0].steps = steps || 0;
        G.tray[0].angleTarget = (steps || 0) * Math.PI / 2;
        G.tray[0].angle = G.tray[0].angleTarget;
      }
      return G.pits[0].id;
    },
    rotate(slot) { return rotatePiece(G.tray[slot == null ? G.sel : slot]); },
    drop(slot, pitIndex) {
      const p = G.tray[slot == null ? G.sel : slot];
      const pit = G.pits[pitIndex == null ? 0 : pitIndex];
      if (!p || !pit || p.state !== 'ready') return null;
      return placePiece(p, pit);
    },
    solveNext() {
      const pit = G.pits.find(q => q.state === 'open' && q.x > C.runnerX + 20);
      if (!pit) return null;
      const p = G.tray.find(q => q.shapeId === pit.shapeId && q.state === 'ready');
      if (!p) return null;
      let guard = 0;
      while (!SH.fits(p.steps, p.shapeId) && guard++ < 4) p.steps = (p.steps + 1) % 4;
      p.angleTarget = p.steps * Math.PI / 2;
      return placePiece(p, pit);
    },
    tray() {
      return G.tray.map(p => ({ shapeId: p.shapeId, steps: p.steps, state: p.state }));
    },
    slots() { return G.tray.map((_, i) => slotCenter(i)); },
    pitXY(i) {
      const p = G.pits[i];
      return p ? { x: p.x + p.w / 2, y: C.groundY + p.h * 0.5, w: p.w, h: p.h } : null;
    },
    view() { return { w: C.W, h: C.H, groundY: C.groundY, trayTop: TRAY.top, trayH: TRAY.h }; },
    win() {
      if (G.phase !== 'playing') start(50);
      G.level = 50;
      finish();
    },
    state() {
      return {
        phase: G.phase,
        level: G.level,
        meters: Math.round(G.totalPx / C.pxPerMeter),
        patched: G.patched,
        total: G.pitTotal,
        speed: Math.round(G.speed),
        selected: G.sel,
        dragging: !!G.drag,
        tray: G.tray.map(p => ({ shapeId: p.shapeId, steps: p.steps, state: p.state })),
        pits: G.pits.map(p => ({
          id: p.id, shapeId: p.shapeId, state: p.state, x: Math.round(p.x), w: p.w
        }))
      };
    }
  };

  LB.Game = {
    start, toMenu, pause, resume,
    restart() { start(G.level); },
    rotate() { return rotatePiece(G.tray[G.sel]); },
    setKeys, keys() { return Object.assign({}, KEYS); },
    state: snapshot,
    hooks: HOOKS,
    debug,
    canvas
  };
})();
