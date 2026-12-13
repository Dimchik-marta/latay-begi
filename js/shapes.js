/* Геометрия фигур. Каждая фигура задана контуром в локальных координатах
   вокруг центра; rot — период симметрии в шагах по 90° (1 = любой поворот,
   2 = только 0/180, 4 = только 0). */
(function () {
  'use strict';

  function poly(g, pts) {
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
  }

  const DEFS = {
    square: {
      w: 74, h: 74, rot: 1, label: 'квадрат',
      draw(g, w, h) { g.rect(-w / 2, -h / 2, w, h); }
    },
    triangle: {
      w: 100, h: 64, rot: 4, label: 'треугольник',
      draw(g, w, h) { poly(g, [-w / 2, -h / 2, w / 2, -h / 2, 0, h / 2]); }
    },
    semicircle: {
      w: 104, h: 52, rot: 4, label: 'полукруг',
      draw(g, w, h) {
        g.moveTo(-w / 2, -h / 2);
        g.arc(0, -h / 2, w / 2, Math.PI, 0, true);
        g.closePath();
      }
    },
    trapezoid: {
      w: 110, h: 58, rot: 4, label: 'трапеция',
      draw(g, w, h) { poly(g, [-w / 2, -h / 2, w / 2, -h / 2, w * 0.28, h / 2, -w * 0.28, h / 2]); }
    },
    gShape: {
      w: 96, h: 76, rot: 4, label: 'буква Г',
      draw(g, w, h) { poly(g, [-w / 2, -h / 2, w * 0.08, -h / 2, w * 0.08, 0, w / 2, 0, w / 2, h / 2, -w / 2, h / 2]); }
    },
    tShape: {
      w: 104, h: 70, rot: 4, label: 'буква Т',
      draw(g, w, h) {
        poly(g, [-w / 2, -h / 2, w / 2, -h / 2, w / 2, -h * 0.16, w * 0.17, -h * 0.16,
          w * 0.17, h / 2, -w * 0.17, h / 2, -w * 0.17, -h * 0.16, -w / 2, -h * 0.16]);
      }
    },
    zigzag: {
      w: 102, h: 66, rot: 2, label: 'зигзаг',
      draw(g, w, h) {
        poly(g, [-w / 2, -h / 2, w * 0.04, -h / 2, w * 0.04, -h * 0.1, w / 2, -h * 0.1,
          w / 2, h / 2, -w * 0.04, h / 2, -w * 0.04, h * 0.1, -w / 2, h * 0.1]);
      }
    },
    plus: {
      w: 90, h: 90, rot: 1, label: 'плюс',
      draw(g) {
        const a = 15, b = 45;
        poly(g, [-a, -b, a, -b, a, -a, b, -a, b, a, a, a, a, b, -a, b, -a, a, -b, a, -b, -a, -a, -a]);
      }
    },
    arch: {
      w: 96, h: 74, rot: 4, label: 'арка',
      draw(g, w, h) {
        const r = 26;
        g.moveTo(-w / 2, -h / 2);
        g.lineTo(w / 2, -h / 2);
        g.lineTo(w / 2, h / 2 - r);
        g.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
        g.lineTo(-w / 2 + r, h / 2);
        g.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
        g.closePath();
      }
    },
    quarter: {
      w: 92, h: 92, rot: 4, label: 'четверть круга',
      draw(g) {
        g.moveTo(-46, -46);
        g.lineTo(46, -46);
        g.arc(-46, -46, 92, 0, Math.PI / 2, false);
        g.closePath();
      }
    },
    slot: {
      w: 128, h: 36, rot: 2, label: 'щель',
      draw(g, w, h) { g.rect(-w / 2, -h / 2, w, h); }
    },
    ramp: {
      w: 104, h: 66, rot: 4, label: 'косая',
      draw(g, w, h) { poly(g, [-w / 2, -h / 2, w / 2, -h / 2, -w / 2, h / 2]); }
    }
  };

  function addSub(ctx, id, cx, cy, angle) {
    const d = DEFS[id];
    ctx.save();
    ctx.translate(cx, cy);
    if (angle) ctx.rotate(angle);
    d.draw(ctx, d.w, d.h);
    ctx.restore();
  }

  function path(ctx, id, cx, cy, angle) {
    ctx.beginPath();
    addSub(ctx, id, cx, cy, angle);
  }

  function paint(ctx, id, cx, cy, angle, opts) {
    opts = opts || {};
    const d = DEFS[id];
    ctx.save();
    ctx.translate(cx, cy);
    if (opts.scale && opts.scale !== 1) ctx.scale(opts.scale, opts.scale);
    if (angle) ctx.rotate(angle);
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    ctx.beginPath();
    d.draw(ctx, d.w, d.h);
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    if (opts.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (opts.dash) ctx.setLineDash(opts.dash);
      ctx.lineWidth = (opts.lineWidth || 3) / (opts.scale || 1);
      ctx.strokeStyle = opts.stroke;
      ctx.stroke();
    }
    ctx.restore();
  }

  LB.Shapes = {
    DEFS,
    ids: Object.keys(DEFS),
    get(id) { return DEFS[id]; },
    addSub,
    path,
    paint,
    fits(steps, id) { return steps % DEFS[id].rot === 0; }
  };
})();
