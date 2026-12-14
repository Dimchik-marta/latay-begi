/* Прогрессия уровней: скорость, набор форм, расстояние между ямами. */
(function () {
  'use strict';
  const C = LB.CONFIG;

  /* gap — сколько секунд бегун едет от ямы до ямы; от этого растёт дистанция,
     чтобы с ростом скорости время на выбор и перенос фигуры уменьшалось плавно. */
  const GROUPS = {
    a: {
      id: 'a', name: 'Разминка',
      shapes: ['square', 'triangle', 'semicircle'],
      rotated: false, gap: 4.4
    },
    b: {
      id: 'b', name: 'Новые формы',
      shapes: ['square', 'triangle', 'semicircle', 'trapezoid'],
      rotated: false, gap: 4.1
    },
    c: {
      id: 'c', name: 'Повороты',
      shapes: ['square', 'triangle', 'semicircle', 'trapezoid', 'gShape'],
      rotated: true, gap: 3.8
    },
    d: {
      id: 'd', name: 'Сложные формы',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch'],
      rotated: false, gap: 3.5
    },
    e: {
      id: 'e', name: 'Сложные повороты',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter'],
      rotated: true, gap: 3.2
    },
    f: {
      id: 'f', name: 'Финал',
      shapes: ['gShape', 'tShape', 'zigzag', 'plus', 'arch', 'quarter', 'ramp'],
      rotated: true, gap: 2.9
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

  function pitsFor(level) {
    return Math.min(10, 3 + Math.floor((level - 1) / 6));
  }

  function forLevel(level) {
    const g = GROUPS[groupId(level)];
    const speed = Math.min(C.speedMax, C.speedBase + (level - 1) * C.speedStep);
    const pits = pitsFor(level);
    const spacing = Math.round(speed * g.gap);
    return {
      level,
      group: g.id,
      name: g.name,
      shapes: g.shapes,
      spacing,
      rotated: g.rotated,
      gap: g.gap,
      pits,
      speed,
      target: 200 + spacing * pits
    };
  }

  LB.Levels = { forLevel, groupId, GROUPS };
})();
