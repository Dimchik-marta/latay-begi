/* Меню, HUD, оверлеи, сохранения — всё, что снаружи canvas. */
(function () {
  'use strict';
  const GAME = LB.Game;
  const AU = LB.Audio;
  const C = LB.CONFIG;
  const LV = LB.Levels;
  const $ = (id) => document.getElementById(id);

  function clampInt(v, a, b) {
    v = Math.round(Number(v) || a);
    return Math.max(a, Math.min(b, v));
  }
  function modeDefaults() {
    return {
      easy: { unlocked: 1, best: 0, finished: false },
      normal: { unlocked: 1, best: 0, finished: false },
      hard: { unlocked: 1, best: 0, finished: false }
    };
  }

  const store = (function () {
    const raw = (function () {
      try {
        const s = localStorage.getItem(C.storageKey);
        return s ? JSON.parse(s) : null;
      } catch (e) { return null; }
    })();
    const base = { sound: true, tips: [], difficulty: 'normal', progress: modeDefaults(), keys: null };
    if (raw && typeof raw === 'object') {
      if (raw.sound != null) base.sound = !!raw.sound;
      if (Array.isArray(raw.tips)) base.tips = raw.tips;
      if (raw.keys && typeof raw.keys === 'object') base.keys = raw.keys;
      if (raw.progress && typeof raw.progress === 'object') {
        for (const id of ['easy', 'normal', 'hard']) {
          const p = raw.progress[id];
          if (p && typeof p === 'object') {
            base.progress[id] = {
              unlocked: clampInt(p.unlocked, 1, 50),
              best: Math.max(0, Number(p.best) || 0),
              finished: !!p.finished
            };
          }
        }
        if (raw.difficulty && base.progress[raw.difficulty]) base.difficulty = raw.difficulty;
      } else if (raw.unlocked != null || raw.finished != null || raw.best != null) {
        /* старые сохранения были без режимов — считаем их сложными */
        base.progress.hard = {
          unlocked: clampInt(raw.unlocked, 1, 50),
          best: Math.max(0, Number(raw.best) || 0),
          finished: !!raw.finished
        };
        base.difficulty = 'hard';
      }
    }
    return base;
  })();

  function save() {
    try { localStorage.setItem(C.storageKey, JSON.stringify(store)); } catch (e) { /* игнор */ }
  }

  function mode() {
    return store.progress[store.difficulty] || (store.progress[store.difficulty] = { unlocked: 1, best: 0, finished: false });
  }

  LV.setActive(store.difficulty);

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
  const keysWrap = $('keysWrap');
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

  function groupTips(group, difficulty) {
    if (group === lastGroup) return;
    lastGroup = group;
    if (group === 'a' && !seenTip('start')) {
      markTip('start');
      setTimeout(() => tip('Выбери фигуру в лотке и перетащи её в яму. Короткий тап по фигуре — поворот на 90°.'), 900);
    } else if (group === 'c' && difficulty !== 'easy' && !seenTip('rotate')) {
      markTip('rotate');
      setTimeout(() => tip('Фигуры теперь повёрнуты! Тапни по фигуре, чтобы развернуть её, и перетащи в яму.'), 700);
    } else if (group === 'd' && !seenTip('complex')) {
      markTip('complex');
      setTimeout(() => tip('Сложные формы. Сравни контур фигуры с ямой и перетащи подходящую.'), 700);
    } else if (group === 'f' && !seenTip('final')) {
      markTip('final');
      setTimeout(() => tip('Финал! Последний рывок.'), 700);
    }
  }

  /* ---------- режимы сложности ---------- */

  const diffBtns = Array.from(document.querySelectorAll('.diff-btn'));

  function paintDiff() {
    const info = LV.modeInfo(store.difficulty);
    diffBtns.forEach((b) => {
      const on = b.dataset.diff === info.id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('diffNote').textContent = info.note;
    const hudDiff = $('hudDiff');
    if (hudDiff) hudDiff.textContent = info.name;
  }

  diffBtns.forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.diff;
      if (!LV.MODES[id] || store.difficulty === id) return;
      store.difficulty = id;
      LV.setActive(id);
      save();
      paintDiff();
      refreshMenu();
      buildGrid();
    });
  });

  /* ---------- привязки клавиш ---------- */

  const ACTIONS = ['rotate', 'prev', 'next', 'place'];
  let keys = GAME.setKeys(store.keys);
  let captureAct = null;

  function keyLabel(code) {
    const special = {
      Space: 'Пробел', Enter: 'Enter', NumpadEnter: 'Num Enter', Escape: 'Esc', Backspace: 'Backspace',
      Tab: 'Tab', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
      Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
      Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
      Backslash: '\\', Comma: ',', Period: '.', Slash: '/', Backquote: '`',
      ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
      AltLeft: 'Alt', AltRight: 'Alt'
    };
    if (special[code]) return special[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return 'Num ' + code.slice(6);
    if (/^F\d{1,2}$/.test(code)) return code;
    return code;
  }

  const keyBtns = Array.from(document.querySelectorAll('.key-btn'));

  function paintKeys() {
    keyBtns.forEach((btn) => {
      const act = btn.dataset.act;
      btn.textContent = captureAct === act ? 'Нажми клавишу…' : keyLabel(keys[act]);
      btn.classList.toggle('waiting', captureAct === act);
    });
  }

  function stopCapture() {
    captureAct = null;
    window.__LBKeyCapture = false;
    paintKeys();
  }

  function assignKey(act, code) {
    const prevAct = ACTIONS.find((a) => keys[a] === code && a !== act);
    if (prevAct) keys[prevAct] = keys[act];
    keys[act] = code;
    store.keys = Object.assign({}, keys);
    save();
  }

  keyBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      captureAct = btn.dataset.act;
      window.__LBKeyCapture = true;
      paintKeys();
    });
  });

  window.addEventListener('keydown', (e) => {
    if (!captureAct) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { stopCapture(); return; }
    if (e.repeat) return;
    const act = captureAct;
    captureAct = null;
    window.__LBKeyCapture = false;
    assignKey(act, e.code);
    GAME.setKeys(keys);
    paintKeys();
  }, true);

  $('btnKeysReset').addEventListener('click', () => {
    keys = GAME.setKeys(null);
    store.keys = null;
    save();
    stopCapture();
  });

  /* ---------- меню ---------- */

  function refreshMenu() {
    const m = mode();
    const unlocked = Math.min(50, m.unlocked || 1);
    $('menuBest').textContent = m.best > 0 ? 'Рекорд: ' + m.best + ' м' : 'Рекорд: —';
    $('menuProgress').textContent = LV.modeInfo(store.difficulty).name + ' · открыто уровней: ' + unlocked + ' из 50';
    $('levelsUnlocked').textContent = unlocked;
    $('btnPlay').textContent = m.finished
      ? 'Играть снова'
      : (unlocked > 1 ? 'Продолжить · уровень ' + unlocked : 'Играть');
  }

  function buildGrid() {
    const m = mode();
    levelsGrid.innerHTML = '';
    for (let i = 1; i <= 50; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-btn';
      b.textContent = i;
      const unlocked = i <= (m.unlocked || 1);
      if (!unlocked) {
        b.classList.add('locked');
        b.disabled = true;
      }
      if (m.finished || i < (m.unlocked || 1)) b.classList.add('done');
      if (i === 50) b.classList.add('final');
      if (unlocked) {
        b.addEventListener('click', () => play(i));
      }
      levelsGrid.appendChild(b);
    }
  }

  function closePanels() {
    levelsWrap.hidden = true;
    howto.hidden = true;
    keysWrap.hidden = true;
    stopCapture();
  }

  function openMenu() {
    hideOverlays();
    show(ovMenu);
    hud.classList.remove('show');
    secretStar.classList.remove('show');
    closePanels();
    paintDiff();
    paintKeys();
    refreshMenu();
    buildGrid();
  }

  function startLevel() {
    const m = mode();
    if (m.finished) return 1;
    return Math.min(50, Math.max(1, m.unlocked || 1));
  }

  function play(level) {
    AU.init();
    hideOverlays();
    hud.classList.add('show');
    secretStar.classList.remove('show');
    closePanels();
    lastGroup = null;
    paintDiff();
    GAME.start(level || startLevel());
  }

  /* ---------- кнопки меню ---------- */

  $('btnPlay').addEventListener('click', () => play());
  $('btnLevels').addEventListener('click', () => {
    const open = !levelsWrap.hidden;
    closePanels();
    levelsWrap.hidden = open;
    if (!open) { howto.hidden = true; buildGrid(); }
  });
  $('btnHow').addEventListener('click', () => {
    const open = !howto.hidden;
    closePanels();
    howto.hidden = open;
  });
  $('btnKeys').addEventListener('click', () => {
    const open = !keysWrap.hidden;
    closePanels();
    keysWrap.hidden = open;
    if (!open) { paintKeys(); }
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
  const hudDiff = $('hudDiff');
  const hudCache = { level: 0, dist: -1, patched: -1, diff: '' };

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
    if (s.difficulty !== hudCache.diff) {
      hudCache.diff = s.difficulty;
      hudDiff.textContent = LV.modeInfo(s.difficulty).name;
    }
    hudBar.style.width = Math.round(s.progress * 100) + '%';
  };

  GAME.hooks.onStart = (s) => {
    hideOverlays();
    hud.classList.add('show');
    secretStar.classList.remove('show');
    hudDiff.textContent = LV.modeInfo(s.difficulty).name;
    groupTips(s.group, s.difficulty);
  };

  GAME.hooks.onMenu = () => {
    openMenu();
  };

  GAME.hooks.onLevel = (s) => {
    toast('Уровень ' + s.level);
    const m = mode();
    m.unlocked = Math.max(m.unlocked || 1, s.level);
    save();
    groupTips(s.group, s.difficulty);
  };

  GAME.hooks.onPause = (paused) => {
    if (paused) show(ovPause);
    else hide(ovPause);
  };

  GAME.hooks.onGameOver = (s) => {
    const m = mode();
    if (s.meters > (m.best || 0)) {
      m.best = s.meters;
      save();
      refreshMenu();
    }
    $('goResult').textContent = s.meters + ' м · ' + s.patched + (s.patched === 1 ? ' латка' : ' латок');
    const hints = [
      'Фигура не совпала с ямой — подходящая осталась в лотке.',
      'Не успел перетащить? Смотри на ближайшую яму заранее.',
      'Контур фигуры должен точно повторять форму ямы.',
      'Тап по фигуре — поворот на 90°, перетаскивание — сброс в яму.',
      'Стрелки выбирают фигуру, Enter устанавливает её в яму.',
      'Если слишком быстро — попробуй более лёгкий режим сложности.'
    ];
    $('goHint').textContent = hints[Math.floor(Math.random() * hints.length)];
    hide(ovPause);
    show(ovGameover);
    hud.classList.remove('show');
  };

  GAME.hooks.onFinish = (s) => {
    const m = mode();
    m.finished = true;
    m.unlocked = 50;
    m.best = Math.max(m.best || 0, s.meters);
    save();
    refreshMenu();
    $('finResult').textContent = LV.modeInfo(store.difficulty).name + ' · 50 уровней · ' + s.meters + ' м · ' + s.patched + ' латок';
    hud.classList.remove('show');
    setTimeout(() => show(ovFinish), 500);
    clearTimeout(secretTimer);
    secretStar.classList.remove('show');
    if (store.difficulty === 'hard') {
      secretTimer = setTimeout(() => secretStar.classList.add('show'), 2100);
    }
  };

  /* ---------- прочие ссылки ---------- */

  $('playLink').addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (ovMenu.classList.contains('show')) play();
  });

  window.addEventListener('keydown', (e) => {
    if (window.__LBKeyCapture) return;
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

  /* ---------- поддержать проект ---------- */

  function renderSupport() {
    const links = (C.support || []).filter((l) => l && l.url);
    if (!links.length) return;
    const html =
      '<span class="support-label">Поддержать проект</span>' +
      '<span class="support-links">' +
      links.map((l) =>
        '<a class="support-btn support-' + l.id + '" href="' + l.url + '" target="_blank" rel="noopener noreferrer">' + l.label + '</a>'
      ).join('') +
      '</span>';
    document.querySelectorAll('[data-support]').forEach((el) => { el.innerHTML = html; });
  }
  renderSupport();

  /* ---------- старт ---------- */

  openMenu();
  $('year').textContent = new Date().getFullYear();
  window.__LB = LB;
})();
