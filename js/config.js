/* Общие настройки игры. Меняются без пересборки — файл читается напрямую. */
window.LB = window.LB || {};

LB.CONFIG = {
  W: 960,
  H: 540,
  groundY: 428,
  runnerX: 252,
  runnerHalf: 16,

  speedBase: 190,
  speedStep: 3.6,
  speedMax: 366,
  pxPerMeter: 12,

  storageKey: 'latay-begi-v1',

  /* Если появится вторая игра — вставь сюда ссылку, и секретная кнопка на финише
     начнёт вести на неё. Пока пусто: показывается загадка-заглушка. */
  secretGameUrl: '',

  /* Кнопки «Поддержать проект» в меню и на паузе. Без подписок и автосписаний. */
  support: [
    { id: 'boosty', label: 'Boosty', url: 'https://boosty.to/dcollaram' },
    { id: 'cloudtips', label: 'CloudTips', url: 'https://pay.cloudtips.ru/p/d140435e' }
  ],

  colors: {
    skyTop: '#FFF6E6',
    skyMid: '#FFEBCB',
    skyBottom: '#FFD9AE',
    sun: '#FFC46B',
    sunGlow: 'rgba(255,196,107,.45)',
    hillFar: '#F4D2A2',
    hillNear: '#E8B77C',
    earth: '#0C0A08',
    slabTop: '#C9A87C',
    slabBottom: '#8B6E4C',
    pitRim: '#0B0908',
    piece: '#E4572E',
    pieceLight: '#F58C5F',
    pieceDark: '#7E2B12',
    patch: '#C4471F',
    patchDark: '#6E2410',
    stitch: 'rgba(255,228,205,.72)',
    ink: '#1D1712',
    runner: '#1F7A8C',
    runnerLight: '#2C94A8',
    runnerDark: '#0E3A44',
    skin: '#F3C79A',
    hair: '#2B211B',
    scarf: '#E4572E'
  }
};
