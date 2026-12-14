/* Уровни и режимы сложности: скорость, формы, лоток, повороты. */
(function () {
  'use strict';
  const C = LB.CONFIG;

  /* gap - сколько секунд между ямами в группе; от него считается расстояние,
     чтобы в любом режиме игрок успевал осмотреться и повернуть фигуру. */
  const GROUPS = {
    a: {
      id: 'a', name: 'Разминка',
      shapes: ['square', 'triangle', 'semicircle'],
      rotated: false, gap: 4.4
    },
    b: {
      id: 'b', name: 'Пока просто',
      shapes: ['square', 'triangle', 'semicircle', 'trapezoid'],
      rotated: false, gap: 4.1
    },
    c: {
      id: 'c', name: 'Повороты',
      shapes: ['square', 'triangle', 'semicircle', 'trapezoid', 'gShape'],
      rotated: true, gap: 3.8
    },
    d: {
      id: 'd', name: 'Больше форм',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch'],
      rotated: false, gap: 3.5
    },
    e: {
      id: 'e', name: 'Формы сложнее',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter'],
      rotated: true, gap: 3.2
    },
    f: {
      id: 'f', name: 'Финал',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter', 'ramp'],
      rotated: true, gap: 2.9
    }
  };

  /* Режимы сложности. speedDiv дробит шаг роста скорости,
     noRotate — все фигуры всегда стоят правильно,
     forceRotate / tray — переопределения для групп на среднем. */
  const MODES = {
    easy: {
      id: 'easy', name: 'Лёгкий',
      note: 'Скорость растёт в 3 раза медленнее, фигуры всегда стоят правильно — поворачивать не нужно.',
      speedDiv: 3, noRotate: true
    },
    normal: {
      id: 'normal', name: 'Средний',
      note: 'Скорость растёт в 2 раза медленнее. На уровнях 30–39 в лотке 2 фигуры, 40–49 — 3, на 50 — 4, и их нужно поворачивать.',
      speedDiv: 2,
      forceRotate: { d: true, e: true, f: true },
      tray: { d: 2, e: 3, f: 4 }
    },
    hard: {
      id: 'hard', name: 'Сложный',
      note: 'Полная скорость и максимум фигур в лотке.',
      speedDiv: 1
    }
  };

  let activeId = 'normal';

  function active() { return MODES[activeId] ? activeId : 'normal'; }
  function setActive(id) { if (MODES[id]) activeId = id; return activeId; }
  function modeInfo(id) { return MODES[id || active()] || MODES.normal; }
  function modeList() { return [MODES.easy, MODES.normal, MODES.hard]; }

  function groupId(level) {
    if (level <= 9) return 'a';
    if (level <= 19) return 'b';
    if (level <= 29) return 'c';
    if (level <= 39) return 'd';
    if (level <= 49) return 'e';
    return 'f';
  }

  function pitsFor(level) {
    return Math.min(10, 3 + Math.floor((level - 1) / 6));
  }

  function forLevel(level, difficulty) {
    const m = MODES[difficulty] || MODES[active()] || MODES.normal;
    const g = GROUPS[groupId(level)];
    const step = C.speedStep / (m.speedDiv || 1);
    const speed = Math.round(Math.min(C.speedMax, C.speedBase + (level - 1) * step));
    const pits = pitsFor(level);
    const spacing = Math.round(speed * g.gap);
    const rotated = m.noRotate
      ? false
      : (m.forceRotate && m.forceRotate[g.id] ? true : g.rotated);
    const tray = (m.tray && m.tray[g.id]) || g.shapes.length;
    return {
      level,
      difficulty: m.id,
      modeName: m.name,
      group: g.id,
      name: g.name,
      shapes: g.shapes,
      tray,
      spacing,
      rotated,
      gap: g.gap,
      pits,
      speed,
      target: 200 + spacing * pits
    };
  }

  LB.Levels = { forLevel, groupId, GROUPS, MODES, active, setActive, modeInfo, modeList };
})();
