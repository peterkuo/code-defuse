'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CodeDefuseCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const WIRE_COLORS = ['red', 'blue', 'yellow', 'white', 'black', 'green'];
  const SYMBOL_IDS = [
    'ring', 'tri', 'diamond', 'bolt', 'moon', 'star',
    'cross', 'wave', 'hex', 'glass', 'arc', 'spiral'
  ];
  const DIAL_FREQS = ['88.0', '92.5', '96.0', '101.5', '105.0', '108.5'];
  const BANDS = ['α', 'β', 'γ', 'δ'];
  const INDICATORS = ['CAR', 'FRK', 'SIG'];
  const ROUND_SECONDS = 180;
  const MAX_STRIKES = 3;

  // FNV-1a 32-bit hash for arbitrary strings -> uint32 seed
  function hashSeed(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // Standard Mulberry32 deterministic PRNG
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, maxInclusive) {
    return min + Math.floor(rng() * (maxInclusive - min + 1));
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function shuffle(rng, arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function normalizeCode(raw) {
    if (typeof raw !== 'string') return '';
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }

  function isValidCode(raw) {
    return /^[A-Z0-9]{4}$/.test(normalizeCode(raw));
  }

  function randomCode(randFn = Math.random) {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += CODE_ALPHABET[Math.floor(randFn() * CODE_ALPHABET.length)];
    }
    return out;
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getDailyCode(dateOrKey = new Date()) {
    const key = typeof dateOrKey === 'string' ? dateOrKey : getLocalDateKey(dateOrKey);
    const rng = mulberry32(hashSeed('code-defuse:daily:' + key));
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    }
    return out;
  }

  function countColor(wires, color) {
    let n = 0;
    for (let i = 0; i < wires.length; i++) if (wires[i] === color) n++;
    return n;
  }

  function evalWireCond(cond, wires, casing) {
    switch (cond.type) {
      case 'noColor': return countColor(wires, cond.color) === 0;
      case 'manyColor': return countColor(wires, cond.color) >= 2;
      case 'hasColor': return countColor(wires, cond.color) >= 1;
      case 'lastIs': return wires[wires.length - 1] === cond.color;
      case 'firstIs': return wires[0] === cond.color;
      case 'batGte3': return casing.batteries >= 3;
      case 'serialEven': return casing.serialEven;
      case 'litCAR': return casing.indicators.CAR;
      case 'litFRK': return casing.indicators.FRK;
      case 'litSIG': return casing.indicators.SIG;
      default: return false;
    }
  }

  function resolveWireTarget(target, wires) {
    switch (target.type) {
      case 'lastOf':
        for (let i = wires.length - 1; i >= 0; i--) if (wires[i] === target.color) return i;
        return -1;
      case 'firstOf':
        for (let i = 0; i < wires.length; i++) if (wires[i] === target.color) return i;
        return -1;
      case 'pos':
        return target.index >= 0 && target.index < wires.length ? target.index : -1;
      case 'last':
        return wires.length - 1;
      default:
        return -1;
    }
  }

  function evaluateWireRules(rules, wires, casing) {
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      const hit = rule.cond.type === 'else' || evalWireCond(rule.cond, wires, casing);
      if (hit) {
        return { ruleIndex: i, cutIndex: resolveWireTarget(rule.target, wires) };
      }
    }
    return { ruleIndex: rules.length - 1, cutIndex: wires.length - 1 };
  }

  function buildWireTarget(rng, wires) {
    const present = [...new Set(wires)];
    const mode = rng();
    if (mode < 0.36) {
      const color = pick(rng, present);
      return { type: 'lastOf', color };
    }
    if (mode < 0.68) {
      const color = pick(rng, present);
      return { type: 'firstOf', color };
    }
    if (mode < 0.85) {
      return { type: 'pos', index: randInt(rng, 0, wires.length - 1) };
    }
    return { type: 'last' };
  }

  function buildWireConditionsPool(wires) {
    const pool = [];
    for (const c of WIRE_COLORS) {
      pool.push({ type: 'noColor', color: c });
      pool.push({ type: 'manyColor', color: c });
      pool.push({ type: 'lastIs', color: c });
      pool.push({ type: 'firstIs', color: c });
    }
    pool.push({ type: 'batGte3' });
    pool.push({ type: 'serialEven' });
    pool.push({ type: 'litCAR' });
    pool.push({ type: 'litFRK' });
    pool.push({ type: 'litSIG' });
    return pool;
  }

  function condSignature(cond) {
    return cond.type + ':' + (cond.color || '');
  }

  function generateWiresModule(rng, casing) {
    const wireCount = pick(rng, [4, 5, 6]);
    const wires = [];
    for (let i = 0; i < wireCount; i++) wires.push(pick(rng, WIRE_COLORS));
    // Ensure at least 2 distinct colors for visual interest
    if (new Set(wires).size < 2) wires[wireCount - 1] = WIRE_COLORS[(WIRE_COLORS.indexOf(wires[0]) + 1) % WIRE_COLORS.length];

    const pool = buildWireConditionsPool(wires);
    const trueConds = shuffle(rng, pool.filter(c => evalWireCond(c, wires, casing)));
    const falseConds = shuffle(rng, pool.filter(c => !evalWireCond(c, wires, casing)));

    // Choose which branch (0, 1, 2, or 3=else) fires for this bomb
    const r = rng();
    const activeBranch = r < 0.28 ? 0 : r < 0.56 ? 1 : r < 0.82 ? 2 : 3;
    const usedSigs = new Set();
    const usedTargets = new Set();

    function pickUniqueTarget(preferValid) {
      for (let attempt = 0; attempt < 24; attempt++) {
        const candidate = preferValid
          ? buildWireTarget(rng, wires)
          : (rng() < 0.5
            ? { type: 'pos', index: randInt(rng, 0, wireCount - 1) }
            : { type: rng() < 0.5 ? 'firstOf' : 'lastOf', color: pick(rng, WIRE_COLORS) });
        const key = candidate.type + ':' + (candidate.color || '') + ':' + (candidate.index ?? '');
        if (!usedTargets.has(key)) {
          usedTargets.add(key);
          return candidate;
        }
      }
      return { type: 'pos', index: randInt(rng, 0, wireCount - 1) };
    }

    const rules = [];
    let falseIdx = 0;
    for (let i = 0; i < 3; i++) {
      if (i < activeBranch) {
        let cond = falseConds[falseIdx++];
        while (cond && usedSigs.has(condSignature(cond))) cond = falseConds[falseIdx++];
        if (!cond) cond = { type: 'noColor', color: WIRE_COLORS.find(c => countColor(wires, c) > 0) };
        usedSigs.add(condSignature(cond));
        rules.push({ cond, target: pickUniqueTarget(false) });
      } else if (i === activeBranch) {
        let cond = trueConds.find(c => !usedSigs.has(condSignature(c)));
        if (!cond) cond = { type: 'hasColor', color: wires[0] };
        usedSigs.add(condSignature(cond));
        rules.push({ cond, target: pickUniqueTarget(true) });
      } else {
        const cond = shuffle(rng, pool).find(c => !usedSigs.has(condSignature(c))) || { type: 'serialEven' };
        usedSigs.add(condSignature(cond));
        rules.push({ cond, target: pickUniqueTarget(true) });
      }
    }
    rules.push({ cond: { type: 'else' }, target: pickUniqueTarget(true) });

    const evaluated = evaluateWireRules(rules, wires, casing);
    // Safety fallback guaranteeing valid index
    let cutIndex = evaluated.cutIndex;
    if (cutIndex < 0 || cutIndex >= wireCount) {
      cutIndex = wireCount - 1;
      rules[evaluated.ruleIndex].target = { type: 'last' };
    }

    return {
      wires,
      rules,
      activeRuleIndex: evaluated.ruleIndex,
      cutIndex
    };
  }

  function generateKeypadModule(rng) {
    const chosenSymbols = shuffle(rng, SYMBOL_IDS);
    // Build the winning 6-symbol column containing 4 displayed keys
    const winningCol = chosenSymbols.slice(0, 6);
    const winningColOrdered = shuffle(rng, winningCol);
    const keySubset = shuffle(rng, winningColOrdered).slice(0, 4);

    // Order the 4 keys by their top-to-bottom order in winningColOrdered
    const solution = winningColOrdered.filter(id => keySubset.includes(id));

    // Build 2 decoy columns; each shares AT MOST 3 of keySubset so the match is strictly unique
    const decoyCols = [];
    const outsidePool = SYMBOL_IDS.filter(id => !keySubset.includes(id));
    for (let d = 0; d < 2; d++) {
      const keepCount = randInt(rng, 2, 3);
      const shared = shuffle(rng, keySubset).slice(0, keepCount);
      const fillers = shuffle(rng, outsidePool).slice(0, 6 - keepCount);
      decoyCols.push(shuffle(rng, shared.concat(fillers)));
    }

    const winningIndex = randInt(rng, 0, 2);
    const columns = [];
    let decoyPtr = 0;
    for (let i = 0; i < 3; i++) {
      columns.push(i === winningIndex ? winningColOrdered : decoyCols[decoyPtr++]);
    }

    return {
      columns,
      winningColumnIndex: winningIndex,
      keys: shuffle(rng, keySubset),
      solution
    };
  }

  function evaluateDialSolution(matrix, modifier, leds, band, casing) {
    const litCount = leds.reduce((acc, v) => acc + (v ? 1 : 0), 0);
    const group = (band === 'α' || band === 'β') ? 0 : 1;
    let freqIdx = matrix[litCount][group];
    let modActive = false;
    if (modifier.cond === 'batGte3') modActive = casing.batteries >= 3;
    else if (modifier.cond === 'serialEven') modActive = casing.serialEven;
    else if (modifier.cond === 'litCAR') modActive = casing.indicators.CAR;
    else if (modifier.cond === 'litFRK') modActive = casing.indicators.FRK;
    else if (modifier.cond === 'litSIG') modActive = casing.indicators.SIG;
    if (modActive) {
      freqIdx = (freqIdx + modifier.step + DIAL_FREQS.length) % DIAL_FREQS.length;
    }
    return { freqIndex: freqIdx, freq: DIAL_FREQS[freqIdx], litCount, group, modActive };
  }

  function generateDialModule(rng, casing) {
    // 4 rows (0, 1, 2, 3 lit LEDs) x 2 band groups (0: α/β, 1: γ/δ)
    const matrix = [];
    for (let lit = 0; lit < 4; lit++) {
      const a = randInt(rng, 0, DIAL_FREQS.length - 1);
      let b = randInt(rng, 0, DIAL_FREQS.length - 1);
      if (b === a) b = (a + 1 + randInt(rng, 0, DIAL_FREQS.length - 2)) % DIAL_FREQS.length;
      matrix.push([a, b]);
    }

    const modOptions = ['batGte3', 'serialEven', 'litCAR', 'litFRK', 'litSIG'];
    const modifier = {
      cond: pick(rng, modOptions),
      step: rng() < 0.5 ? 1 : -1
    };

    const leds = [rng() < 0.5, rng() < 0.5, rng() < 0.5];
    const band = pick(rng, BANDS);
    const evalResult = evaluateDialSolution(matrix, modifier, leds, band, casing);
    // Start dial at a guaranteed different frequency
    let startIndex = randInt(rng, 0, DIAL_FREQS.length - 1);
    if (startIndex === evalResult.freqIndex) startIndex = (startIndex + 2) % DIAL_FREQS.length;

    return {
      matrix,
      modifier,
      leds,
      band,
      startIndex,
      targetIndex: evalResult.freqIndex,
      targetFreq: evalResult.freq,
      litCount: evalResult.litCount,
      group: evalResult.group,
      modActive: evalResult.modActive
    };
  }

  function generateSerial(rng) {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '0123456789';
    const c1 = letters[randInt(rng, 0, letters.length - 1)];
    const c2 = digits[randInt(rng, 0, 9)];
    const c3 = letters[randInt(rng, 0, letters.length - 1)];
    const c4 = digits[randInt(rng, 0, 9)];
    const serial = c1 + c2 + c3 + c4;
    return { serial, serialEven: Number(c4) % 2 === 0 };
  }

  function generateBomb(rawCode) {
    const code = normalizeCode(rawCode);
    if (!isValidCode(code)) throw new Error('Code must be 4 alphanumeric characters');
    const seed = hashSeed('code-defuse:v1:' + code);
    const rng = mulberry32(seed);

    const { serial, serialEven } = generateSerial(rng);
    const batteries = randInt(rng, 1, 4);
    const indicators = {
      CAR: rng() < 0.5,
      FRK: rng() < 0.5,
      SIG: rng() < 0.5
    };
    const casing = { serial, serialEven, batteries, indicators };

    const wires = generateWiresModule(rng, casing);
    const keypad = generateKeypadModule(rng);
    const dial = generateDialModule(rng, casing);

    return {
      code,
      seed,
      casing,
      durationSec: ROUND_SECONDS,
      maxStrikes: MAX_STRIKES,
      modules: { wires, keypad, dial }
    };
  }

  function createGameState(rawCode) {
    const bomb = generateBomb(rawCode);
    return {
      bomb,
      status: 'playing', // 'playing' | 'defused' | 'exploded'
      remainingMs: bomb.durationSec * 1000,
      strikes: 0,
      modules: {
        wires: {
          solved: false,
          cut: bomb.modules.wires.wires.map(() => false)
        },
        keypad: {
          solved: false,
          pressed: []
        },
        dial: {
          solved: false,
          index: bomb.modules.dial.startIndex
        }
      },
      lastEvent: null
    };
  }

  function checkVictory(state) {
    if (state.modules.wires.solved && state.modules.keypad.solved && state.modules.dial.solved) {
      state.status = 'defused';
      state.lastEvent = { type: 'defused' };
      return true;
    }
    return false;
  }

  function addStrike(state, moduleName) {
    state.strikes = Math.min(state.bomb.maxStrikes, state.strikes + 1);
    if (state.strikes >= state.bomb.maxStrikes) {
      state.status = 'exploded';
      state.lastEvent = { type: 'exploded', reason: 'strikes', module: moduleName };
    } else {
      state.lastEvent = { type: 'strike', module: moduleName, strikes: state.strikes };
    }
  }

  function cutWire(state, index) {
    if (state.status !== 'playing' || state.modules.wires.solved) return { ok: false, ignored: true };
    const ws = state.modules.wires;
    if (index < 0 || index >= ws.cut.length || ws.cut[index]) return { ok: false, ignored: true };
    ws.cut[index] = true;
    if (index === state.bomb.modules.wires.cutIndex) {
      ws.solved = true;
      state.lastEvent = { type: 'solved', module: 'wires', index };
      checkVictory(state);
      return { ok: true, solved: true, status: state.status };
    }
    addStrike(state, 'wires');
    return { ok: false, strike: true, status: state.status };
  }

  function pressKeypad(state, symbolId) {
    if (state.status !== 'playing' || state.modules.keypad.solved) return { ok: false, ignored: true };
    const ks = state.modules.keypad;
    const solution = state.bomb.modules.keypad.solution;
    if (ks.pressed.includes(symbolId)) return { ok: false, ignored: true };
    const expected = solution[ks.pressed.length];
    if (symbolId === expected) {
      ks.pressed.push(symbolId);
      if (ks.pressed.length === solution.length) {
        ks.solved = true;
        state.lastEvent = { type: 'solved', module: 'keypad', symbolId };
        checkVictory(state);
        return { ok: true, solved: true, status: state.status };
      }
      state.lastEvent = { type: 'step', module: 'keypad', symbolId };
      return { ok: true, solved: false, status: state.status };
    }
    addStrike(state, 'keypad');
    return { ok: false, strike: true, status: state.status };
  }

  function setDialIndex(state, index) {
    if (state.status !== 'playing' || state.modules.dial.solved) return false;
    const clamped = ((index % DIAL_FREQS.length) + DIAL_FREQS.length) % DIAL_FREQS.length;
    if (state.modules.dial.index === clamped) return false;
    state.modules.dial.index = clamped;
    return true;
  }

  function lockDial(state) {
    if (state.status !== 'playing' || state.modules.dial.solved) return { ok: false, ignored: true };
    const ds = state.modules.dial;
    if (ds.index === state.bomb.modules.dial.targetIndex) {
      ds.solved = true;
      state.lastEvent = { type: 'solved', module: 'dial', index: ds.index };
      checkVictory(state);
      return { ok: true, solved: true, status: state.status };
    }
    addStrike(state, 'dial');
    return { ok: false, strike: true, status: state.status };
  }

  function tickTimer(state, deltaMs) {
    if (state.status !== 'playing') return state.status;
    state.remainingMs = Math.max(0, state.remainingMs - Math.max(0, deltaMs));
    if (state.remainingMs === 0) {
      state.status = 'exploded';
      state.lastEvent = { type: 'exploded', reason: 'timeout' };
    }
    return state.status;
  }

  function getRemainingSeconds(ms) {
    return Math.max(0, Math.ceil(ms / 1000));
  }

  function formatClock(ms) {
    const clamped = getRemainingSeconds(ms);
    const min = Math.floor(clamped / 60);
    const sec = clamped % 60;
    return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  function formatReport(state, options = {}) {
    const code = state.bomb.code;
    const secs = getRemainingSeconds(state.remainingMs);
    const dailyTag = options.isDaily ? ' [DAILY]' : '';
    const icon = state.status === 'defused' ? 'DEFUSED' : 'BOOM';
    const url = options.url || `https://peterkuo.github.io/code-defuse/?code=${code}`;
    if (options.lang === 'zh-TW') {
      const zhStatus = state.status === 'defused' ? '拆除成功' : '引爆失敗';
      const zhDaily = options.isDaily ? ' [每日]' : '';
      return `Code Defuse [${code}]${zhDaily} · ${zhStatus} · 剩餘 ${secs} 秒 · 失誤 ${state.strikes}/${state.bomb.maxStrikes}\n${url}`;
    }
    return `Code Defuse [${code}]${dailyTag} · ${icon} · ${secs}s left · ${state.strikes}/${state.bomb.maxStrikes} strikes\n${url}`;
  }

  return {
    CODE_ALPHABET,
    WIRE_COLORS,
    SYMBOL_IDS,
    DIAL_FREQS,
    BANDS,
    INDICATORS,
    ROUND_SECONDS,
    MAX_STRIKES,
    hashSeed,
    mulberry32,
    normalizeCode,
    isValidCode,
    randomCode,
    getLocalDateKey,
    getDailyCode,
    evalWireCond,
    resolveWireTarget,
    evaluateWireRules,
    evaluateDialSolution,
    generateBomb,
    createGameState,
    cutWire,
    pressKeypad,
    setDialIndex,
    lockDial,
    tickTimer,
    getRemainingSeconds,
    formatClock,
    formatReport
  };
});
