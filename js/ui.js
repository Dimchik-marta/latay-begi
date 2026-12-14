/* Меню, HUD, оверлеи, сохранения — всё, что снаружи canvas. */
(function () {
  'use strict';
  const GAME = LB.Game;
  const AU = LB.Audio;
  const C = LB.CONFIG;
  const $ = (id) => document.getElementById(id);

  const store = (function () {
    const base = { best: 0, unlocked: 1, sound: true, finished: false, tips: [] };
    try {
      const raw = localStorage.getItem(C.storageKey);
      if (raw) Object.assign(base, JSON.parse(raw));
    } catch (e) { /* приватный режим */ }
    return base;
  })();

  function save() {
    try { localStorage.setItem(C.storageKey, JSON.stringify(store)); } catch (e) { /* игнор */ }
  }

  const stage = $('stage');
  const hud = document.querySelector('.hud');
  const ovMenu = $('ovMenu');
  const ovPause = $('ovPause');
  const ovGameover = $('ovGameover');
  const ovFinish = $('ovFinish');
  const ovSecret = $('ovSecret');
  const secretStar = $('secretStar');
  const levelsWrap = $('levelsWrap');
  const levelsGrid = $('levelsGrid');
  const howto = $('howto');
  const tipEl = $('tip');
  const toastEl = $('toast');

  let lastGroup = null;
  let tipTimer = 0;
  let toastTimer = 0;
  let secretTimer = 0;

  /* ---------- мелкие помощники ---------- */

  function show(el) { el.classList.add('show'); }
  function hide(el) { el.classList.remove('show'); }
  function hideOverlays() {
    [ovMenu, ovPause, ovGameover, ovFinish, ovSecret].forEach(hide);
  }

  function tip(text, ms) {
    tipEl.textContent = text;
    show(tipEl);
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => hide(tipEl), ms || 3600);
  }

  function toast(text, ms) {
    toastEl.textContent = text;
    show(toastEl);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hide(toastEl), ms || 1400);
  }

  function seenTip(id) {
    return store.tips.indexOf(id) !== -1;
  }
  function markTip(id) {
    if (!seenTip(id)) { store.tips.push(id); save(); }
  }

  function groupTips(group) {
    if (group === lastGroup) return;
    lastGroup = group;
    if (group === 'a' && !seenTip('start')) {
      markTip('start');
      setTimeout(() => tip('Выбери фигуру в лотке и перетащи её в яму. Короткий тап по фигуре — поворот на 90°.'), 900);
    } else if (group === 'c' && !seenTip('rotate')) {
      markTip('rotate');
      setTimeout(() => tip('Фигуры теперь повёрнуты! Тапни по фигуре, чтобы развернуть её, и перетащи в яму.'), 700);
    } else if (group === 'd' && !seenTip('complex')) {
      markTip('complex');
      setTimeout(() => tip('Сложные формы. Сравни контур фигуры с ямой и перетащи подходящую.'), 700);
    } else if (group === 'f' && !seenTip('final')) {
      markTip('final');
      setTimeout(() => tip('Финал! Семь форм и последний рывок.'), 700);
    }
  }

  function bestLine() {
    return store.best > 0 ? 'Рекорд: ' + store.best + ' м' : 'Рекорд: —';
  }

  /* ---------- меню ---------- */

  function refreshMenu() {
    const unlocked = Math.min(50, store.unlocked || 1);
    $('menuBest').textContent = bestLine();
    $('menuProgress').textContent = 'Открыто уровней: ' + unlocked + ' из 50';
    $('levelsUnlocked').textContent = unlocked;
    $('btnPlay').textContent = store.finished
      ? 'Играть снова'
      : (unlocked > 1 ? 'Продолжить · уровень ' + unlocked : 'Играть');
  }

  function buildGrid() {
    levelsGrid.innerHTML = '';
    for (let i = 1; i <= 50; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-btn';
      b.textContent = i;
      const unlocked = i <= (store.unlocked || 1);
      if (!unlocked) {
        b.classList.add('locked');
        b.disabled = true;
      }
      if (store.finished || i < (store.unlocked || 1)) b.classList.add('done');
      if (i === 50) b.classList.add('final');
      if (unlocked) {
        b.addEventListener('click', () => play(i));
      }
      levelsGrid.appendChild(b);
    }
  }

  function openMenu() {
    hideOverlays();
    show(ovMenu);
    hud.classList.remove('show');
    secretStar.classList.remove('show');
    levelsWrap.hidden = true;
    howto.hidden = false;
    refreshMenu();
    buildGrid();
  }

  function startLevel() {
    if (store.finished) return 1;
    return Math.min(50, Math.max(1, store.unlocked || 1));
  }

  function play(level) {
    AU.init();
    hideOverlays();
    hud.classList.add('show');
    secretStar.classList.remove('show');
    levelsWrap.hidden = true;
    howto.hidden = true;
    lastGroup = null;
    GAME.start(level || startLevel());
  }

  /* ---------- кнопки меню ---------- */

  $('btnPlay').addEventListener('click', () => play());
  $('btnLevels').addEventListener('click', () => {
    const open = !levelsWrap.hidden;
    levelsWrap.hidden = open;
    if (!open) {
      howto.hidden = true;
      buildGrid();
    }
  });
  $('btnHow').addEventListener('click', () => {
    const open = !howto.hidden;
    howto.hidden = open;
    if (!open) levelsWrap.hidden = true;
  });

  $('btnPause').addEventListener('click', () => GAME.pause());
  $('btnExit').addEventListener('click', () => GAME.toMenu());
  $('btnExitMenu').addEventListener('click', () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    const info = document.querySelector('.info');
    if (info && info.scrollIntoView) info.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('btnResume').addEventListener('click', () => GAME.resume());
  $('btnRestartPause').addEventListener('click', () => { hide(ovPause); GAME.restart(); });
  $('btnMenuPause').addEventListener('click', () => { hide(ovPause); GAME.toMenu(); });

  $('btnRetry').addEventListener('click', () => { hide(ovGameover); GAME.restart(); });
  $('btnMenuOver').addEventListener('click', () => { hide(ovGameover); GAME.toMenu(); });

  $('btnPlayAgain').addEventListener('click', () => { hide(ovFinish); secretStar.classList.remove('show'); play(1); });
  $('btnMenuFinish').addEventListener('click', () => { hide(ovFinish); secretStar.classList.remove('show'); GAME.toMenu(); });

  $('btnSecretClose').addEventListener('click', () => hide(ovSecret));
  secretStar.addEventListener('click', () => {
    const link = $('secretLink');
    if (C.secretGameUrl) {
      link.href = C.secretGameUrl;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
    show(ovSecret);
  });

  /* ---------- звук и полный экран ---------- */

  const btnSound = $('btnSound');
  function paintSound() {
    btnSound.classList.toggle('muted', !store.sound);
    btnSound.setAttribute('aria-pressed', store.sound ? 'true' : 'false');
  }
  AU.setEnabled(store.sound);
  paintSound();
  btnSound.addEventListener('click', () => {
    store.sound = !store.sound;
    AU.setEnabled(store.sound);
    save();
    paintSound();
    if (store.sound) AU.play('rotate');
  });

  $('btnFull').addEventListener('click', () => {
    const el = document.querySelector('.stage-wrap');
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  /* ---------- HUD ---------- */

  const hudLevel = $('hudLevel');
  const hudDist = $('hudDist');
  const hudPatched = $('hudPatched');
  const hudBar = $('hudBar');
  const hudCache = { level: 0, dist: -1, patched: -1 };

  GAME.hooks.onHud = (s) => {
    if (s.level !== hudCache.level) {
      hudCache.level = s.level;
      hudLevel.textContent = s.level;
    }
    if (s.meters !== hudCache.dist) {
      hudCache.dist = s.meters;
      hudDist.textContent = s.meters;
    }
    if (s.patched !== hudCache.patched) {
      hudCache.patched = s.patched;
      hudPatched.textContent = s.patched;
    }
    hudBar.style.width = Math.round(s.progress * 100) + '%';
  };

  GAME.hooks.onStart = () => {
    hideOverlays();
    hud.classList.add('show');
    secretStar.classList.remove('show');
    groupTips(GAME.state().group);
  };

  GAME.hooks.onMenu = () => {
    openMenu();
  };

  GAME.hooks.onLevel = (s) => {
    toast('Уровень ' + s.level);
    store.unlocked = Math.max(store.unlocked || 1, s.level);
    save();
    groupTips(s.group);
  };

  GAME.hooks.onPause = (paused) => {
    if (paused) show(ovPause);
    else hide(ovPause);
  };

  GAME.hooks.onGameOver = (s) => {
    if (s.meters > store.best) {
      store.best = s.meters;
      save();
      refreshMenu();
    }
    $('goResult').textContent = s.meters + ' м · ' + s.patched + (s.patched === 1 ? ' латка' : ' латок');
    const hints = [
      'Фигура не совпала с ямой — подходящая осталась в лотке.',
      'Не успел перетащить? Смотри на ближайшую яму заранее.',
      'Контур фигуры должен точно повторять форму ямы.',
      'Тап по фигуре — поворот на 90°, перетаскивание — сброс в яму.'
    ];
    $('goHint').textContent = hints[Math.floor(Math.random() * hints.length)];
    hide(ovPause);
    show(ovGameover);
    hud.classList.remove('show');
  };

  GAME.hooks.onFinish = (s) => {
    store.finished = true;
    store.unlocked = 50;
    store.best = Math.max(store.best || 0, s.meters);
    save();
    refreshMenu();
    $('finResult').textContent = '50 уровней · ' + s.meters + ' м · ' + s.patched + ' латок';
    hud.classList.remove('show');
    setTimeout(() => show(ovFinish), 500);
    clearTimeout(secretTimer);
    secretTimer = setTimeout(() => secretStar.classList.add('show'), 2100);
  };

  /* ---------- прочие ссылки ---------- */

  $('playLink').addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (ovMenu.classList.contains('show')) play();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Enter') return;
    if (e.target && e.target.tagName === 'BUTTON') return;
    if (ovMenu.classList.contains('show')) play();
    else if (ovGameover.classList.contains('show')) play(GAME.state().level);
    else if (ovFinish.classList.contains('show')) play(1);
  });

  /* ---------- подсказка про горизонтальный экран ---------- */

  const rotateNote = $('rotateNote');
  let rotateDismissed = false;
  const portraitMq = window.matchMedia('(max-width: 900px) and (orientation: portrait)');

  function checkOrientation() {
    if (portraitMq.matches && !rotateDismissed) rotateNote.classList.add('show');
    else rotateNote.classList.remove('show');
  }
  $('btnRotateOk').addEventListener('click', () => {
    rotateDismissed = true;
    rotateNote.classList.remove('show');
  });
  if (portraitMq.addEventListener) portraitMq.addEventListener('change', checkOrientation);
  checkOrientation();

  /* ---------- старт ---------- */

  openMenu();
  $('year').textContent = new Date().getFullYear();
  window.__LB = LB;
})();
