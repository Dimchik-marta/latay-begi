/* Прогрессия уровней: скорость, набор форм, дистанция между ямами. */
(function () {
  'use strict';
  const C = LB.CONFIG;

  const GROUPS = {
    a: {
      id: 'a', name: 'Разминка', shapes: ['square', 'triangle', 'semicircle'],
      spacing: 1000, pits: 4, rotated: false
    },
    b: {
      id: 'b', name: 'Новые формы', shapes: ['square', 'triangle', 'semicircle', 'trapezoid'],
      spacing: 920, pits: 5, rotated: false
    },
    c: {
      id: 'c', name: 'Повороты', shapes: ['square', 'triangle', 'semicircle', 'trapezoid', 'gShape'],
      spacing: 850, pits: 5, rotated: true
    },
    d: {
      id: 'd', name: 'Сложные формы', shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch'],
      spacing: 790, pits: 6, rotated: false
    },
    e: {
      id: 'e', name: 'Сложные повороты', shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter'],
      spacing: 740, pits: 6, rotated: true
    },
    f: {
      id: 'f', name: 'Финал', shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter', 'ramp'],
      spacing: 690, pits: 8, rotated: true
    }
  };

  function groupId(level) {
    if (level <= 9) return 'a';
    if (level <= 19) return 'b';
    if (level <= 29) return 'c';
    if (level <= 39) return 'd';
    if (level <= 49) return 'e';
    return 'f';
  }

  function forLevel(level) {
    const g = GROUPS[groupId(level)];
    const speed = Math.min(C.speedMax, C.speedBase + (level - 1) * C.speedStep);
    return {
      level,
      group: g.id,
      name: g.name,
      shapes: g.shapes,
      spacing: g.spacing,
      rotated: g.rotated,
      pits: g.pits,
      speed,
      /* 858 px — путь от старта уровня до первой ямы, дальше шаг между ямами,
         в конце ещё запас на разбег после последней заплатки. */
      target: 858 + (g.pits - 1) * g.spacing + 470
    };
  }

  LB.Levels = { forLevel, groupId, GROUPS };
})();
