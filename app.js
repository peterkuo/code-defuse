'use strict';

const el = id => document.getElementById(id);
const storageKey = 'code-defuse.language';
const statsKey = 'code-defuse.stats';
const CORE = window.CodeDefuseCore;
const OFFICIAL_URL = 'https://peterkuo.github.io/code-defuse/';

const language = el('language');
const helpDialog = el('helpDialog');
const shareDialog = el('shareDialog');
const resultDialog = el('resultDialog');
const confirmDialog = el('confirmDialog');

// Used by site.js canApplyUpdate(): 0 when idle/finished, 1 when bomb round actively ticking.
let count = 0;

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(storageKey)); } catch {}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tr(key, vars) {
  const dict = messages[currentLang()] || messages.en;
  let text = dict[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.replaceAll('{' + k + '}', String(v));
  }
  return text;
}

el('version').textContent = RELEASE + ' · Beta';
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

// App state
const params = new URLSearchParams(location.search);
const dailyCodeToday = CORE.getDailyCode();
let currentCode = CORE.isValidCode(params.get('code') || '') ? CORE.normalizeCode(params.get('code')) : dailyCodeToday;
let currentRole = params.get('role') === 'expert' ? 'expert' : 'defuser';
let roundArmed = false;
let revealManual = false;
let syncExpandedDuringRound = false;
let pendingConfirm = null;
let gameState = CORE.createGameState(currentCode);
let timerHandle = null;
let lastFrameTime = 0;
let lastTickSecond = 180;
let toastTimer = null;
let stats = loadStats();

function loadStats() {
  try {
    const raw = localStorage.getItem(statsKey);
    if (!raw) return { cleared: 0, daily: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { cleared: 0, daily: {} };
    return {
      cleared: Number.isFinite(parsed.cleared) && parsed.cleared >= 0 ? Math.floor(parsed.cleared) : 0,
      daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {}
    };
  } catch {
    return { cleared: 0, daily: {} };
  }
}

function saveStats() {
  try { localStorage.setItem(statsKey, JSON.stringify(stats)); } catch {}
}

function isDailyCode(code) {
  return code === CORE.getDailyCode();
}

function showToast(text) {
  const node = el('toast');
  node.textContent = text;
  node.hidden = false;
  if (typeof node.showPopover === 'function') {
    try { node.showPopover(); } catch {}
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (typeof node.hidePopover === 'function') {
      try { node.hidePopover(); } catch {}
    }
    node.hidden = true;
  }, 1800);
}

function confirmAction(titleKey, bodyKey, okKey, onConfirm, onCancel) {
  pendingConfirm = { onConfirm, onCancel };
  el('confirmTitle').textContent = tr(titleKey);
  el('confirmMessage').textContent = tr(bodyKey);
  el('confirmOkBtn').textContent = tr(okKey);
  el('confirmCancelBtn').textContent = tr('cancel');
  if (!confirmDialog.open) confirmDialog.showModal();
}

function isRoundActive() {
  return roundArmed && gameState.status === 'playing' && currentRole === 'defuser';
}

function renderSyncBar() {
  const active = isRoundActive();
  const compact = active && !syncExpandedDuringRound;
  el('syncBar').classList.toggle('is-compact', compact);
  el('syncCompact').hidden = !active;
  el('syncExpanded').hidden = compact;
  el('compactCodeBadge').textContent = currentCode;
  el('compactRoleBadge').textContent = tr(currentRole === 'expert' ? 'roleExpert' : 'roleDefuser');
  el('syncExpandBtn').textContent = tr(syncExpandedDuringRound ? 'collapseBar' : 'changeBomb');
  el('defuserView').classList.toggle('is-armed', active);
}

function speakerIcon(muted) {
  if (muted) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>';
}

function renderMuteBtn() {
  const muted = DefuseAudio.isMuted();
  const btn = el('muteBtn');
  btn.innerHTML = speakerIcon(muted);
  btn.setAttribute('aria-pressed', String(muted));
  btn.setAttribute('aria-label', tr(muted ? 'unmute' : 'mute'));
}

function colorLabel(color) {
  const map = {
    red: 'colorRed', blue: 'colorBlue', yellow: 'colorYellow',
    white: 'colorWhite', black: 'colorBlack', green: 'colorGreen'
  };
  return tr(map[color] || 'colorRed');
}

function formatCond(cond) {
  switch (cond.type) {
    case 'else': return tr('expertElse');
    case 'noColor': return tr('condNoColor', { c: colorLabel(cond.color) });
    case 'manyColor': return tr('condManyColor', { c: colorLabel(cond.color) });
    case 'hasColor': return tr('condHasColor', { c: colorLabel(cond.color) });
    case 'lastIs': return tr('condLastIs', { c: colorLabel(cond.color) });
    case 'firstIs': return tr('condFirstIs', { c: colorLabel(cond.color) });
    case 'batGte3': return tr('condBatGte3');
    case 'serialEven': return tr('condSerialEven');
    case 'litCAR': return tr('condLitCAR');
    case 'litFRK': return tr('condLitFRK');
    case 'litSIG': return tr('condLitSIG');
    default: return '';
  }
}

function formatTarget(target) {
  switch (target.type) {
    case 'lastOf': return tr('targetLastOf', { c: colorLabel(target.color) });
    case 'firstOf': return tr('targetFirstOf', { c: colorLabel(target.color) });
    case 'pos': return tr('targetPos', { n: target.index + 1 });
    case 'last': return tr('targetLast');
    default: return '';
  }
}

function stopTimer() {
  if (timerHandle !== null) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  count = 0;
}

function startTimer() {
  stopTimer();
  roundArmed = true;
  syncExpandedDuringRound = false;
  count = 1;
  lastFrameTime = Date.now();
  lastTickSecond = CORE.getRemainingSeconds(gameState.remainingMs);
  renderSyncBar();
  renderTimer();
  renderStartButton();
  timerHandle = setInterval(() => {
    if (!roundArmed || gameState.status !== 'playing') {
      stopTimer();
      return;
    }
    const now = Date.now();
    const dt = now - lastFrameTime;
    lastFrameTime = now;
    const prevStatus = gameState.status;
    CORE.tickTimer(gameState, dt);
    const sec = CORE.getRemainingSeconds(gameState.remainingMs);
    if (sec !== lastTickSecond && sec > 0) {
      lastTickSecond = sec;
      DefuseAudio.tick(sec <= 30);
    }
    renderTimer();
    if (prevStatus === 'playing' && gameState.status !== 'playing') {
      handleRoundEnd();
    }
  }, 120);
}

function ensureArmedOnAction() {
  DefuseAudio.unlock();
  if (!roundArmed && gameState.status === 'playing' && currentRole === 'defuser') {
    startTimer();
  }
}

function loadBomb(code, options = {}) {
  stopTimer();
  currentCode = CORE.normalizeCode(code);
  el('codeInput').value = currentCode;
  roundArmed = false;
  syncExpandedDuringRound = false;
  revealManual = Boolean(options.revealManual);
  gameState = CORE.createGameState(currentCode);
  lastTickSecond = gameState.bomb.durationSec;
  el('defuserView').classList.remove('strike-flash', 'defused-glow', 'is-armed');
  syncUrlSilently();
  renderAll();
}

function syncUrlSilently() {
  if (location.protocol === 'file:') return;
  try {
    const url = new URL(location.href);
    url.searchParams.set('code', currentCode);
    if (currentRole === 'expert') url.searchParams.set('role', 'expert');
    else url.searchParams.delete('role');
    history.replaceState(null, '', url);
  } catch {}
}

function getExpertShareUrl() {
  const base = location.protocol === 'http:' || location.protocol === 'https:'
    ? location.origin + location.pathname
    : OFFICIAL_URL;
  return `${base}?code=${encodeURIComponent(currentCode)}&role=expert`;
}

function triggerStrikeFlash() {
  const chassis = el('defuserView');
  chassis.classList.remove('strike-flash');
  void chassis.offsetWidth;
  chassis.classList.add('strike-flash');
  setTimeout(() => chassis.classList.remove('strike-flash'), 420);
}

function handleRoundEnd() {
  stopTimer();
  roundArmed = false;
  syncExpandedDuringRound = false;
  if (gameState.status === 'defused') {
    DefuseAudio.defused();
    el('defuserView').classList.add('defused-glow');
    stats.cleared += 1;
    if (isDailyCode(currentCode)) {
      const key = CORE.getLocalDateKey();
      const leftSec = CORE.getRemainingSeconds(gameState.remainingMs);
      const prev = stats.daily[key];
      if (typeof prev !== 'number' || leftSec > prev) stats.daily[key] = leftSec;
    }
    saveStats();
  } else {
    DefuseAudio.explode();
    triggerStrikeFlash();
  }
  renderAll();
  openResultDialog();
}

function openResultDialog() {
  const won = gameState.status === 'defused';
  const leftSec = CORE.getRemainingSeconds(gameState.remainingMs);
  el('resultTitle').textContent = tr(won ? 'resultDefused' : 'resultExploded');
  el('resultTitle').style.color = won ? '#1f6f43' : '#b42f26';
  el('resultCodeBadge').textContent = currentCode;
  el('resultDailyBadge').hidden = !isDailyCode(currentCode);
  const reasonKey = gameState.lastEvent?.reason === 'strikes'
    ? 'resultReasonStrikes'
    : gameState.lastEvent?.reason === 'timeout'
      ? 'resultReasonTimeout'
      : '';
  el('resultReason').textContent = won ? '' : (reasonKey ? tr(reasonKey) : '');
  el('resultTimeValue').textContent = CORE.formatClock(gameState.remainingMs);
  el('resultStrikeValue').textContent = `${gameState.strikes}/${gameState.bomb.maxStrikes}`;
  const todayBest = stats.daily[CORE.getLocalDateKey()];
  el('resultBestValue').textContent = typeof todayBest === 'number' ? `${todayBest}s` : (won && isDailyCode(currentCode) ? `${leftSec}s` : '—');
  if (!resultDialog.open) resultDialog.showModal();
}

function renderStatsPill() {
  const dailyBest = stats.daily[CORE.getLocalDateKey()];
  const parts = [`${tr('statsCleared')}: ${stats.cleared}`];
  if (typeof dailyBest === 'number') parts.push(`${tr('statsBest')}: ${dailyBest}s`);
  el('statsSummary').textContent = parts.join(' · ');
}

function renderCasing() {
  const { serial, batteries, indicators } = gameState.bomb.casing;
  el('casingSerial').textContent = serial;
  const batWrap = el('casingBatteries');
  batWrap.innerHTML = '';
  for (let i = 0; i < batteries; i++) {
    const b = document.createElement('span');
    b.className = 'bat-icon';
    b.setAttribute('aria-hidden', 'true');
    batWrap.appendChild(b);
  }
  batWrap.setAttribute('aria-label', `${batteries}`);

  const indWrap = el('casingIndicators');
  indWrap.innerHTML = '';
  for (const name of CORE.INDICATORS) {
    const lit = indicators[name];
    const chip = document.createElement('span');
    chip.className = 'ind-chip' + (lit ? ' lit' : '');
    chip.innerHTML = `<span class="ind-dot" aria-hidden="true"></span><span>${name}</span>`;
    indWrap.appendChild(chip);
  }
}

function renderTimer() {
  const clock = el('timerDisplay');
  clock.textContent = CORE.formatClock(gameState.remainingMs);
  clock.classList.toggle('urgent', gameState.status === 'playing' && gameState.remainingMs <= 30000);
  clock.classList.toggle('safe', gameState.status === 'defused');

  const statusText = el('roundStatusText');
  if (gameState.status === 'defused') statusText.textContent = tr('resultDefused');
  else if (gameState.status === 'exploded') statusText.textContent = tr('resultExploded');
  else if (roundArmed) statusText.textContent = tr('armed');
  else statusText.textContent = tr('statusIdle');

  const leds = el('strikeLeds');
  leds.innerHTML = '';
  for (let i = 0; i < gameState.bomb.maxStrikes; i++) {
    const pip = document.createElement('span');
    pip.className = 'strike-led' + (i < gameState.strikes ? ' hit' : '');
    pip.textContent = '×';
    leds.appendChild(pip);
  }

  const solvedCount =
    (gameState.modules.wires.solved ? 1 : 0) +
    (gameState.modules.keypad.solved ? 1 : 0) +
    (gameState.modules.dial.solved ? 1 : 0);
  el('progressPill').textContent = `${solvedCount}/3`;
}

function renderStartButton() {
  const btn = el('startBtn');
  if (gameState.status !== 'playing') {
    btn.hidden = false;
    btn.textContent = tr('restartMission');
  } else if (roundArmed) {
    btn.hidden = false;
    btn.textContent = tr('resetMission');
  } else {
    btn.hidden = true;
  }
}

function renderWiresModule() {
  const card = el('modWiresCard');
  const ws = gameState.modules.wires;
  const wires = gameState.bomb.modules.wires.wires;
  card.classList.toggle('solved', ws.solved);

  const mount = el('wiresMount');
  mount.innerHTML = '';
  wires.forEach((color, idx) => {
    const meta = WIRE_COLOR_META[color];
    const isCut = ws.cut[idx];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wire-row' + (isCut ? ' is-cut' : '');
    btn.disabled = isCut || ws.solved || gameState.status !== 'playing';
    btn.style.setProperty('--w-hex', meta.hex);
    btn.style.setProperty('--w-stripe', meta.stripe);
    const label = colorLabel(color);
    btn.setAttribute('aria-label', tr(isCut ? 'wireCutDone' : 'wireBtnHint', { n: idx + 1, c: label }));
    btn.innerHTML =
      `<span class="wire-index">${idx + 1}</span>` +
      `<span class="wire-track"><span class="wire-terminal"></span><span class="wire-body"></span><span class="wire-terminal"></span></span>` +
      `<span class="wire-badge">${meta.glyph} ${label}</span>`;
    btn.onclick = () => {
      ensureArmedOnAction();
      const res = CORE.cutWire(gameState, idx);
      if (res.ignored) return;
      DefuseAudio.cut();
      if (res.solved && gameState.status === 'playing') DefuseAudio.moduleSolved();
      if (res.strike && gameState.status === 'playing') {
        DefuseAudio.strike();
        triggerStrikeFlash();
      }
      renderTimer();
      renderWiresModule();
      if (gameState.status !== 'playing') handleRoundEnd();
    };
    mount.appendChild(btn);
  });
}

function renderKeypadModule() {
  const card = el('modKeypadCard');
  const ks = gameState.modules.keypad;
  const keys = gameState.bomb.modules.keypad.keys;
  card.classList.toggle('solved', ks.solved);
  el('keypadProgress').textContent = `${ks.pressed.length}/4`;

  const mount = el('keypadMount');
  mount.innerHTML = '';
  const lang = currentLang() === 'zh-TW' ? 'zh-TW' : 'en';
  keys.forEach(symId => {
    const latched = ks.pressed.includes(symId);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sym-key' + (latched ? ' latched' : '');
    btn.disabled = latched || ks.solved || gameState.status !== 'playing';
    btn.setAttribute('aria-label', DEFUSE_SYMBOLS[symId][lang] || symId);
    btn.innerHTML = renderSymbolSVG(symId);
    btn.onclick = () => {
      ensureArmedOnAction();
      const res = CORE.pressKeypad(gameState, symId);
      if (res.ignored) return;
      DefuseAudio.keyPress();
      if (res.solved && gameState.status === 'playing') DefuseAudio.moduleSolved();
      if (res.strike && gameState.status === 'playing') {
        DefuseAudio.strike();
        triggerStrikeFlash();
        btn.classList.add('wrong-flash');
        setTimeout(() => btn.classList.remove('wrong-flash'), 260);
        return renderTimer();
      }
      renderTimer();
      renderKeypadModule();
      if (gameState.status !== 'playing') handleRoundEnd();
    };
    mount.appendChild(btn);
  });
}

function buildDialTicks() {
  const wrap = el('dialTicks');
  wrap.innerHTML = '';
  const r = 46;
  for (let i = 0; i < CORE.DIAL_FREQS.length; i++) {
    const angle = (-125 + i * 50) * (Math.PI / 180);
    const x = Math.sin(angle) * r;
    const y = -Math.cos(angle) * r;
    const dot = document.createElement('span');
    dot.className = 'dial-tick';
    dot.dataset.idx = String(i);
    dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    wrap.appendChild(dot);
  }
}

function renderDialModule() {
  const card = el('modDialCard');
  const ds = gameState.modules.dial;
  const dialCfg = gameState.bomb.modules.dial;
  card.classList.toggle('solved', ds.solved);

  el('dialBandText').textContent = dialCfg.band;
  const pipWrap = el('dialStatusLeds');
  pipWrap.innerHTML = '';
  dialCfg.leds.forEach(lit => {
    const pip = document.createElement('span');
    pip.className = 'led-pip' + (lit ? ' lit' : '');
    pipWrap.appendChild(pip);
  });

  const deg = -125 + ds.index * 50;
  el('dialRotor').style.transform = `rotate(${deg}deg)`;
  el('dialKnob').setAttribute('aria-valuenow', String(ds.index));
  el('dialKnob').setAttribute('aria-valuetext', `${CORE.DIAL_FREQS[ds.index]} MHz`);
  for (const dot of el('dialTicks').children) {
    dot.classList.toggle('active', Number(dot.dataset.idx) === ds.index);
  }

  el('dialFreqText').textContent = CORE.DIAL_FREQS[ds.index];
  const locked = ds.solved || gameState.status !== 'playing';
  el('dialPrevBtn').disabled = locked;
  el('dialNextBtn').disabled = locked;
  el('dialLockBtn').disabled = locked;
  el('dialLockBtn').textContent = ds.solved ? tr('solved') : tr('lockAction');
}

function renderExpertManual() {
  const bomb = gameState.bomb;
  el('manualCodeBadge').textContent = bomb.code;

  // Panel 1: Wire Rules Decision Tree
  const wireList = el('expertWiresMount');
  wireList.innerHTML = '';
  bomb.modules.wires.rules.forEach((rule, idx) => {
    const li = document.createElement('li');
    li.className = 'rule-item' + (revealManual && idx === bomb.modules.wires.activeRuleIndex ? ' reveal-hit' : '');
    const isElse = rule.cond.type === 'else';
    const condMeta = rule.cond.color ? WIRE_COLOR_META[rule.cond.color] : null;
    const tgtMeta = rule.target.color ? WIRE_COLOR_META[rule.target.color] : null;
    const condSwatch = condMeta
      ? `<span class="swatch" style="background:${condMeta.hex}"></span><span class="swatch-glyph" aria-hidden="true">${condMeta.glyph}</span>`
      : '';
    const tgtSwatch = tgtMeta
      ? `<span class="swatch" style="background:${tgtMeta.hex}"></span><span class="swatch-glyph" aria-hidden="true">${tgtMeta.glyph}</span>`
      : '';
    li.innerHTML =
      `<span class="rule-tag">${isElse ? tr('expertElse') : tr('ifPrefix') + ' ' + (idx + 1)}</span>` +
      (isElse ? '' : `<span class="rule-cond">${condSwatch}${formatCond(rule.cond)}</span>`) +
      `<span class="rule-arrow">${tr('thenArrow')}</span>` +
      `<span class="rule-target">${tr('expertCut')} ${tgtSwatch}${formatTarget(rule.target)}</span>`;
    wireList.appendChild(li);
  });

  // Panel 2: Symbol Keypad Columns
  const colWrap = el('expertKeypadMount');
  colWrap.innerHTML = '';
  const colTitles = [tr('colA'), tr('colB'), tr('colC')];
  bomb.modules.keypad.columns.forEach((col, cIdx) => {
    const box = document.createElement('div');
    const isWinCol = revealManual && cIdx === bomb.modules.keypad.winningColumnIndex;
    box.className = 'sym-col' + (isWinCol ? ' reveal-hit' : '');
    const head = document.createElement('div');
    head.className = 'sym-col-title';
    head.textContent = colTitles[cIdx];
    box.appendChild(head);
    col.forEach((symId, rIdx) => {
      const cell = document.createElement('div');
      const isSolKey = isWinCol && bomb.modules.keypad.solution.includes(symId);
      cell.className = 'sym-col-cell' + (isSolKey ? ' reveal-order' : '');
      cell.innerHTML = `<span class="sym-ord">${rIdx + 1}</span>${renderSymbolSVG(symId)}`;
      box.appendChild(cell);
    });
    colWrap.appendChild(box);
  });

  // Panel 3: Frequency Lookup Matrix + Shift Badge
  const mod = bomb.modules.dial.modifier;
  const modBadge = el('expertDialModBadge');
  const modCondText = formatCond({ type: mod.cond });
  const shiftLabel = mod.step > 0 ? tr('expertStepPlus') : tr('expertStepMinus');
  const shiftTriggered = Boolean(revealManual && bomb.modules.dial.modActive);
  modBadge.classList.toggle('reveal-hit', shiftTriggered);
  modBadge.textContent = shiftTriggered
    ? `${tr('ifPrefix')} ${modCondText}  ${tr('thenArrow')}  ${shiftLabel}  (${bomb.modules.dial.targetFreq} MHz)`
    : `${tr('ifPrefix')} ${modCondText}  ${tr('thenArrow')}  ${shiftLabel}`;

  const wrap = el('expertDialMount');
  const tbl = document.createElement('table');
  tbl.className = 'freq-matrix';
  const thead = document.createElement('thead');
  thead.innerHTML = `<tr><th>${tr('expertLitCount')}</th><th>α / β</th><th>γ / δ</th></tr>`;
  tbl.appendChild(thead);
  const tbody = document.createElement('tbody');
  bomb.modules.dial.matrix.forEach((pair, litCount) => {
    const trEl = document.createElement('tr');
    const th = document.createElement('th');
    let pips = '<span class="lit-chip-row" aria-label="' + litCount + '">';
    for (let p = 0; p < 3; p++) pips += `<span class="mini-pip${p < litCount ? ' on' : ''}"></span>`;
    pips += '</span>';
    th.innerHTML = pips;
    trEl.appendChild(th);

    pair.forEach((freqIdx, grp) => {
      const td = document.createElement('td');
      td.textContent = CORE.DIAL_FREQS[freqIdx];
      if (revealManual && litCount === bomb.modules.dial.litCount && grp === bomb.modules.dial.group) {
        if (bomb.modules.dial.modActive) {
          td.classList.add('reveal-base');
          const badge = document.createElement('span');
          badge.className = 'reveal-shifted';
          badge.textContent = `${tr('thenArrow')} ${bomb.modules.dial.targetFreq}`;
          td.appendChild(badge);
        } else {
          td.classList.add('reveal-hit');
        }
      }
      trEl.appendChild(td);
    });
    tbody.appendChild(trEl);
  });
  tbl.appendChild(tbody);
  wrap.innerHTML = '';
  wrap.appendChild(tbl);
}

function renderAll() {
  const daily = isDailyCode(currentCode);
  el('dailyTag').hidden = !daily;
  el('dailyBtn').hidden = daily;
  el('roleDefuserBtn').setAttribute('aria-pressed', String(currentRole === 'defuser'));
  el('roleExpertBtn').setAttribute('aria-pressed', String(currentRole === 'expert'));
  el('defuserView').hidden = currentRole !== 'defuser';
  el('expertView').hidden = currentRole !== 'expert';
  renderSyncBar();
  renderStatsPill();
  renderCasing();
  renderTimer();
  renderStartButton();
  renderWiresModule();
  renderKeypadModule();
  renderDialModule();
  renderExpertManual();
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle || 'Code Defuse';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  el('shareCloseBtn').setAttribute('aria-label', t.close);
  el('resultCloseBtn').setAttribute('aria-label', t.close);
  el('confirmCloseBtn').setAttribute('aria-label', t.close);
  el('dialPrevBtn').setAttribute('aria-label', t.dialPrev);
  el('dialNextBtn').setAttribute('aria-label', t.dialNext);
  el('wiresLed').setAttribute('aria-label', tr('wiresStatusAria'));
  el('keypadLed').setAttribute('aria-label', tr('keypadStatusAria'));
  el('dialLed').setAttribute('aria-label', tr('dialStatusAria'));
  el('dialKnob').setAttribute('aria-label', tr('dialKnobAria'));
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key] !== undefined) node.textContent = t[key];
  }
  renderMuteBtn();
  renderAll();
}

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(tr('copiedToast'))).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(tr('copiedToast'));
  } catch {
    showToast(text.slice(0, 24));
  }
}

// Dial rotation helper (buttons, keyboard, pointer drag)
function stepDial(delta) {
  ensureArmedOnAction();
  const changed = CORE.setDialIndex(gameState, gameState.modules.dial.index + delta);
  if (changed) {
    DefuseAudio.dialClick();
    renderDialModule();
  }
}

function setupDialDrag() {
  const knob = el('dialKnob');
  let dragging = false;
  let lastIdx = -1;

  function updateFromPointer(clientX, clientY) {
    const rect = knob.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    if (dx * dx + dy * dy < 64) return;
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    let idx;
    // Prevent ±180° wraparound jump when dragging across 6 o'clock dead zone
    if (deg > 135 || deg < -135) {
      idx = lastIdx <= 2 ? 0 : CORE.DIAL_FREQS.length - 1;
    } else {
      const clamped = Math.max(-125, Math.min(125, deg));
      idx = Math.round((clamped + 125) / 50);
    }
    if (idx !== lastIdx) {
      lastIdx = idx;
      if (CORE.setDialIndex(gameState, idx)) {
        DefuseAudio.dialClick();
        renderDialModule();
      }
    }
  }

  knob.addEventListener('pointerdown', e => {
    if (gameState.modules.dial.solved || gameState.status !== 'playing') return;
    dragging = true;
    lastIdx = gameState.modules.dial.index;
    knob.setPointerCapture?.(e.pointerId);
    ensureArmedOnAction();
    updateFromPointer(e.clientX, e.clientY);
  });
  knob.addEventListener('pointermove', e => {
    if (!dragging) return;
    updateFromPointer(e.clientX, e.clientY);
  });
  const end = () => { dragging = false; };
  knob.addEventListener('pointerup', end);
  knob.addEventListener('pointercancel', end);
  knob.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); stepDial(-1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); stepDial(1); }
  });
}

// Event bindings
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(storageKey, choice);
    else localStorage.removeItem(storageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!choice) translate(); });

el('help').onclick = () => { DefuseAudio.unlock(); helpDialog.showModal(); };
el('muteBtn').onclick = () => {
  DefuseAudio.setMuted(!DefuseAudio.isMuted());
  renderMuteBtn();
  if (!DefuseAudio.isMuted()) DefuseAudio.dialClick();
};

el('syncExpandBtn').onclick = () => {
  DefuseAudio.unlock();
  syncExpandedDuringRound = !syncExpandedDuringRound;
  renderSyncBar();
};

el('confirmOkBtn').onclick = () => {
  const action = pendingConfirm;
  pendingConfirm = null;
  confirmDialog.close();
  action?.onConfirm?.();
};
el('confirmCancelBtn').onclick = () => {
  const action = pendingConfirm;
  pendingConfirm = null;
  confirmDialog.close();
  action?.onCancel?.();
};
confirmDialog.addEventListener('cancel', () => {
  const action = pendingConfirm;
  pendingConfirm = null;
  action?.onCancel?.();
});
confirmDialog.addEventListener('close', () => {
  if (pendingConfirm) {
    const action = pendingConfirm;
    pendingConfirm = null;
    action?.onCancel?.();
  }
});

const codeInput = el('codeInput');
codeInput.addEventListener('input', () => {
  const clean = CORE.normalizeCode(codeInput.value);
  if (codeInput.value !== clean) codeInput.value = clean;
  if (clean.length === 4 && clean !== currentCode) {
    DefuseAudio.unlock();
    if (isRoundActive()) {
      confirmAction(
        'confirmChangeTitle',
        'confirmChangeBody',
        'confirmChangeOk',
        () => { DefuseAudio.keyPress(); loadBomb(clean); },
        () => { codeInput.value = currentCode; }
      );
      return;
    }
    DefuseAudio.keyPress();
    loadBomb(clean);
  }
});
codeInput.addEventListener('blur', () => {
  if (!CORE.isValidCode(codeInput.value)) codeInput.value = currentCode;
});

el('dailyBtn').onclick = () => {
  DefuseAudio.unlock();
  const apply = () => {
    DefuseAudio.keyPress();
    loadBomb(CORE.getDailyCode());
    showToast(tr('statusDailyNote'));
  };
  if (isRoundActive()) {
    confirmAction('confirmChangeTitle', 'confirmChangeBody', 'confirmChangeOk', apply);
  } else {
    apply();
  }
};

el('newCodeBtn').onclick = () => {
  DefuseAudio.unlock();
  const apply = () => {
    DefuseAudio.keyPress();
    let next = CORE.randomCode();
    if (next === currentCode) next = CORE.randomCode();
    loadBomb(next);
  };
  if (isRoundActive()) {
    confirmAction('confirmChangeTitle', 'confirmChangeBody', 'confirmChangeOk', apply);
  } else {
    apply();
  }
};

el('roleDefuserBtn').onclick = () => {
  DefuseAudio.unlock();
  currentRole = 'defuser';
  revealManual = false;
  syncUrlSilently();
  renderAll();
};

el('roleExpertBtn').onclick = () => {
  DefuseAudio.unlock();
  if (isRoundActive()) {
    confirmAction('confirmSwitchTitle', 'confirmSwitchBody', 'confirmSwitchOk', () => {
      currentRole = 'expert';
      loadBomb(currentCode);
    });
    return;
  }
  currentRole = 'expert';
  stopTimer();
  roundArmed = false;
  syncUrlSilently();
  renderAll();
};

el('startBtn').onclick = () => {
  DefuseAudio.unlock();
  if (isRoundActive()) {
    confirmAction('confirmResetTitle', 'confirmResetBody', 'confirmResetOk', () => {
      loadBomb(currentCode);
    });
    return;
  }
  loadBomb(currentCode);
};

el('dialPrevBtn').onclick = () => stepDial(-1);
el('dialNextBtn').onclick = () => stepDial(1);
el('dialLockBtn').onclick = () => {
  ensureArmedOnAction();
  const res = CORE.lockDial(gameState);
  if (res.ignored) return;
  if (res.solved && gameState.status === 'playing') DefuseAudio.moduleSolved();
  if (res.strike && gameState.status === 'playing') {
    DefuseAudio.strike();
    triggerStrikeFlash();
  }
  renderTimer();
  renderDialModule();
  if (gameState.status !== 'playing') handleRoundEnd();
};

el('shareBtn').onclick = () => {
  DefuseAudio.unlock();
  const shareUrl = getExpertShareUrl();
  el('shareCodeHero').textContent = currentCode;
  el('shareUrlText').textContent = shareUrl;
  const qrWrap = el('qrContainer');
  try {
    qrWrap.innerHTML = QrEncode(shareUrl, 'svg', { border: 2 });
  } catch {
    qrWrap.textContent = shareUrl;
  }
  el('nativeShareBtn').hidden = typeof navigator.share !== 'function';
  shareDialog.showModal();
};

el('copyLinkBtn').onclick = () => copyText(getExpertShareUrl());
el('nativeShareBtn').onclick = () => {
  if (typeof navigator.share === 'function') {
    navigator.share({
      title: `Code Defuse [${currentCode}]`,
      text: `${tr('shareTitle')}: ${currentCode}`,
      url: getExpertShareUrl()
    }).catch(() => {});
  }
};

el('copyReportBtn').onclick = () => {
  const report = CORE.formatReport(gameState, {
    lang: currentLang() === 'zh-TW' ? 'zh-TW' : 'en',
    isDaily: isDailyCode(currentCode),
    url: `${OFFICIAL_URL}?code=${currentCode}`
  });
  copyText(report);
};
el('retrySameBtn').onclick = () => {
  resultDialog.close();
  loadBomb(currentCode);
};
el('playNewBtn').onclick = () => {
  resultDialog.close();
  loadBomb(CORE.randomCode());
};
el('inspectManualBtn').onclick = () => {
  resultDialog.close();
  currentRole = 'expert';
  revealManual = true;
  syncUrlSilently();
  renderAll();
};

// First-gesture audio unlock
document.addEventListener('pointerdown', () => DefuseAudio.unlock(), { once: true });

buildDialTicks();
setupDialDrag();
codeInput.value = currentCode;
translate();
