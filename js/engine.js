/* KeyFlow · engine.js
 * 职责：打字引擎 —— 输入捕获、逐字符判定、会话状态机、节奏训练、生存模式、弱点采样。
 *
 * 关键算法注释：
 *  1) 逐字符判定「首次按键定终局」：每个目标位置只有一次判定机会。第一次打对即永久正确，
 *     第一次打错即永久错误；回退后重新输入不会改写最终状态，所以 WPM 只奖励「一次打对」。
 *  2) 会话状态机 idle / running / paused / finished 四态严格分离：paused 与 finished 不接收字符。
 *  3) 计时用 KeyFlow.Wpm.Timer（performance.now 单调时钟），暂停即累加已过时间，暂停段不计入。
 *  4) 英文模式屏蔽 IME：忽略 isComposing、key === 'Process'、keyCode === 229 的事件，
 *     保证用中文输入法时打英文不会吞键或重复。
 *  5) 中文模式完全不走本文件的击键判定，改由 chinese.js 用 compositionend 的上屏文本判定。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};

  // ---------- 轻量事件总线（全局唯一，供各模块解耦通信）----------
  var bus = KeyFlow.bus || (function () {
    var map = {};
    return {
      on: function (evt, fn) { (map[evt] = map[evt] || []).push(fn); return function () { bus.off(evt, fn); }; },
      off: function (evt, fn) {
        if (!map[evt]) return;
        var i = map[evt].indexOf(fn);
        if (i !== -1) map[evt].splice(i, 1);
      },
      emit: function (evt, payload) {
        var list = map[evt];
        if (!list) return;
        var copy = list.slice();
        for (var i = 0; i < copy.length; i++) {
          try { copy[i](payload); } catch (e) {
            if (global.console) console.error('[KeyFlow] 事件处理出错: ' + evt, e);
          }
        }
      }
    };
  })();
  KeyFlow.bus = bus;

  var DEFAULT_SETTINGS = {
    theme: 'dark',
    sound: true,
    virtualKeyboard: true,
    showFingerHints: true,
    tabSkip: true,
    metronomeBpm: 80,
    metronomeSound: true,
    skin: 0
  };

  var session = {
    mode: 'en',
    status: 'idle',
    type: 'lesson',
    title: '',
    sub: '',
    meta: {},
    text: '',
    chars: [],
    states: [],
    lines: [],
    cursor: 0,
    timer: new KeyFlow.Timer(),
    combo: new KeyFlow.Gamify.Combo(),
    stats: {
      keystrokes: 0, correctFirst: 0, errorStrokes: 0, backspaces: 0, corrections: 0,
      correctChars: 0, wrongChars: 0, skippedWords: 0
    },
    keyStats: {},       // 本局各键正确率 { char: { ok, bad } }
    rhythm: { enabled: false, bpm: 80, t0: null, interval: 500, inWindow: 0, total: 0 },
    survival: { enabled: false, errors: 0, tier: 1, nextTierAt: 15000 },
    finishReason: null,
    elapsedAtFinish: 0,
    lastMilestone: 0
  };

  var ROWS_PREVENT = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];

  function settings() {
    var s = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.settings, DEFAULT_SETTINGS);
    if (!s || typeof s !== 'object') s = KeyFlow.Storage.clone(DEFAULT_SETTINGS);
    for (var k in DEFAULT_SETTINGS) {
      if (!Object.prototype.hasOwnProperty.call(s, k)) s[k] = DEFAULT_SETTINGS[k];
    }
    return s;
  }
  function saveSettings(patch) {
    var s = settings();
    for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) s[k] = patch[k];
    KeyFlow.Storage.write(KeyFlow.Storage.KEYS.settings, s);
    return s;
  }

  // ---------- 会话装载 ----------
  function load(payload) {
    session.timer.reset();
    session.combo.reset();
    session.mode = payload.mode || 'en';
    session.status = 'idle';
    session.type = payload.type || 'lesson';
    session.title = payload.title || '';
    session.sub = payload.sub || '';
    session.meta = payload.meta || {};
    session.text = payload.text || '';
    session.chars = session.text.split('');
    session.states = new Array(session.chars.length);
    for (var i = 0; i < session.states.length; i++) session.states[i] = 'pending';
    session.lines = payload.lines && payload.lines.length ? payload.lines : [{ text: session.text, startIndex: 0 }];
    session.cursor = 0;
    session.stats = {
      keystrokes: 0, correctFirst: 0, errorStrokes: 0, backspaces: 0, corrections: 0,
      correctChars: 0, wrongChars: 0, skippedWords: 0
    };
    session.keyStats = {};
    session.finishReason = null;
    session.elapsedAtFinish = 0;
    session.lastMilestone = 0;
    session.rhythm = {
      enabled: !!(payload.rhythm && payload.rhythm.enabled),
      bpm: (payload.rhythm && payload.rhythm.bpm) || 80,
      t0: null,
      interval: 60000 / ((payload.rhythm && payload.rhythm.bpm) || 80),
      inWindow: 0,
      total: 0
    };
    session.survival = {
      enabled: !!(payload.survival && payload.survival.enabled),
      errors: 0,
      tier: 1,
      nextTierAt: 15000
    };
    bus.emit('session:load', session);
    bus.emit('session:status', { status: session.status });
    return session;
  }

  // ---------- 状态迁移 ----------
  function start() {
    if (session.status === 'running') return;
    if (session.status === 'finished') return;
    session.status = 'running';
    session.timer.start();
    if (session.rhythm.enabled && session.rhythm.t0 === null) {
      session.rhythm.t0 = session.timer.stamp();
    }
    bus.emit('session:status', { status: session.status });
    bus.emit('session:start', session);
  }

  function pause(reason) {
    if (session.status !== 'running') return;
    session.status = 'paused';
    session.timer.pause();
    bus.emit('session:status', { status: session.status, reason: reason || 'manual' });
  }

  function resume() {
    if (session.status !== 'paused') return;
    session.status = 'running';
    session.timer.start();
    bus.emit('session:status', { status: session.status });
  }

  function togglePause() {
    if (session.status === 'running') pause('manual');
    else if (session.status === 'paused') resume();
  }

  function restart() {
    var keep = {
      mode: session.mode, type: session.type, title: session.title, sub: session.sub, meta: session.meta,
      text: session.text, lines: session.lines
    };
    load({
      mode: keep.mode, type: keep.type, title: keep.title, sub: keep.sub, meta: keep.meta,
      text: keep.text, lines: keep.lines,
      rhythm: { enabled: session.rhythm.enabled, bpm: session.rhythm.bpm },
      survival: { enabled: session.survival.enabled }
    });
    bus.emit('session:restart');
  }

  // ---------- 英文击键判定 ----------
  function handleChar(ch) {
    if (session.status === 'idle') start();
    if (session.status !== 'running') return;
    var i = session.cursor;
    if (i >= session.chars.length) return;
    var target = session.chars[i];
    var pending = session.states[i] === 'pending';
    var isCorrect = ch === target;
    session.stats.keystrokes += 1;

    if (session.rhythm.enabled) recordBeat();

    if (pending) {
      session.states[i] = isCorrect ? 'correct' : 'wrong';
      if (isCorrect) {
        session.stats.correctFirst += 1;
        session.stats.correctChars += 1;
        recordKeyStat(target, ch, true, i);
        var milestone = session.combo.hit();
        if (milestone) {
          session.lastMilestone = milestone;
          bus.emit('combo:milestone', { count: milestone, multiplier: session.combo.multiplier() });
        }
        bus.emit('key:correct', { char: target, index: i });
      } else {
        session.stats.errorStrokes += 1;
        session.stats.wrongChars += 1;
        recordKeyStat(target, ch, false, i);
        session.combo.miss();
        onError(target, ch, i);
      }
    } else {
      // 该位置已判定：重复输入只计入总击键，不改写最终状态（回退修正不提高 WPM）
      if (isCorrect && session.states[i] === 'wrong') {
        session.stats.correctFirst += 0; // 非首次击键，不计入「正确第一次击键」
        session.stats.corrections += 1;
        bus.emit('key:corrected', { char: target, index: i });
      }
      bus.emit('key:correct', { char: target, index: i, repeat: true });
    }
    session.cursor += 1;
    bus.emit('key:any', { index: i, correct: isCorrect });
    if (session.cursor >= session.chars.length) finish('complete');
    bus.emit('session:tick', session);
  }

  function onError(target, typed, index) {
    if (session.survival.enabled) {
      session.survival.errors += 1;
      bus.emit('survival:error', { errors: session.survival.errors, max: 3 });
      if (session.survival.errors >= 3) {
        finish('survival');
        return;
      }
    }
    bus.emit('key:wrong', { target: target, typed: typed, index: index });
  }

  /** 弱点采样：键、字母对、易混对、错题本单词 */
  function recordKeyStat(target, typed, correct, index) {
    var ks = session.keyStats[target] || { ok: 0, bad: 0 };
    if (correct) ks.ok += 1; else ks.bad += 1;
    session.keyStats[target] = ks;

    var w = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.weaknesses, { keys: {}, pairs: {}, confusions: {}, mistakes: [], total: 0 });
    if (!w.keys) w.keys = {};
    if (!w.pairs) w.pairs = {};
    if (!w.confusions) w.confusions = {};
    if (!Array.isArray(w.mistakes)) w.mistakes = [];
    var isLetter = /^[a-zA-Z]$/.test(target);

    if (isLetter) {
      var lk = target.toLowerCase();
      var rec = w.keys[lk] || { ok: 0, bad: 0 };
      if (correct) rec.ok += 1; else rec.bad += 1;
      w.keys[lk] = rec;
    }
    // 字母对：当前字符与它的前一个字符组成的双字母组合（如 th / he）
    if (isLetter && index > 0) {
      var prev = session.chars[index - 1];
      if (prev && /^[a-zA-Z]$/.test(prev)) {
        var pk = (prev + target).toLowerCase();
        var pr = w.pairs[pk] || { ok: 0, bad: 0 };
        if (correct) pr.ok += 1; else pr.bad += 1;
        w.pairs[pk] = pr;
      }
    }
    if (!correct) {
      // 易混对：目标字符 -> 实际敲下的字符（例如把 b 敲成 d）
      var ck = target.toLowerCase() + '>' + String(typed).toLowerCase();
      w.confusions[ck] = (w.confusions[ck] || 0) + 1;
      var word = wordAt(session.text, index);
      if (word) {
        var found = null;
        for (var i = 0; i < w.mistakes.length; i++) if (w.mistakes[i].word === word) { found = w.mistakes[i]; break; }
        if (found) { found.count += 1; found.at = new Date().toISOString(); }
        else w.mistakes.push({ word: word, count: 1, at: new Date().toISOString() });
        if (w.mistakes.length > 120) w.mistakes = w.mistakes.slice(w.mistakes.length - 120);
      }
    }
    w.total += 1;
    KeyFlow.Storage.write(KeyFlow.Storage.KEYS.weaknesses, w);
  }

  /** 取 index 所在的英文单词（用于错题本） */
  function wordAt(text, index) {
    if (!text) return '';
    var start = index, end = index;
    while (start > 0 && /[A-Za-z']/.test(text.charAt(start - 1))) start -= 1;
    while (end < text.length && /[A-Za-z']/.test(text.charAt(end))) end += 1;
    var w = text.slice(start, end);
    return w.length >= 2 ? w : '';
  }

  function doBackspace() {
    if (session.status === 'idle' || session.status === 'paused' || session.status === 'finished') return;
    if (session.cursor <= 0) return;
    session.cursor -= 1;
    session.stats.backspaces += 1;
    bus.emit('key:backspace', { cursor: session.cursor });
    bus.emit('session:tick', session);
  }

  function skipWord() {
    if (session.status === 'idle' || session.status === 'paused' || session.status === 'finished') return;
    var t = session.text;
    var i = session.cursor;
    while (i < t.length && /\s/.test(t.charAt(i))) i += 1;
    // 跳过当前单词及其后的空白
    while (i < t.length && !/\s/.test(t.charAt(i))) i += 1;
    while (i < t.length && /\s/.test(t.charAt(i))) i += 1;
    while (session.cursor < i) {
      if (session.states[session.cursor] === 'pending') session.states[session.cursor] = 'wrong';
      session.cursor += 1;
    }
    session.stats.skippedWords += 1;
    bus.emit('session:tick', session);
    if (session.cursor >= session.chars.length) finish('complete');
  }

  // ---------- 节奏训练 ----------
  function recordBeat() {
    var t = session.timer.stamp();
    var r = session.rhythm;
    if (r.t0 === null) r.t0 = t;
    var phase = (t - r.t0) % r.interval;
    var dev = Math.min(phase, r.interval - phase);
    r.total += 1;
    if (dev <= 120) r.inWindow += 1;
  }
  function rhythmRate() {
    if (!session.rhythm.total) return null;
    return (session.rhythm.inWindow / session.rhythm.total) * 100;
  }

  // ---------- 结算 ----------
  function currentMetrics() {
    var ms = session.status === 'finished' ? session.elapsedAtFinish : session.timer.elapsed();
    if (session.mode === 'zh') return KeyFlow.Chinese.metrics(ms);
    var s = session.stats;
    return {
      mode: 'en',
      wpmRaw: KeyFlow.Wpm.calc(s.correctChars, ms),
      wpm: KeyFlow.Wpm.display(s.correctChars, ms),
      cpm: Math.round(KeyFlow.Wpm.cpm(s.correctChars, ms)),
      accuracy: KeyFlow.Wpm.accuracy(s.correctFirst, s.keystrokes),
      correctChars: s.correctChars,
      wrongChars: s.wrongChars,
      totalChars: session.chars.length,
      keystrokes: s.keystrokes,
      errorStrokes: s.errorStrokes,
      backspaces: s.backspaces,
      corrections: s.corrections,
      skippedWords: s.skippedWords,
      combo: session.combo.count,
      comboPeak: session.combo.peak,
      multiplier: session.combo.multiplier(),
      elapsedMs: ms,
      cursor: session.cursor,
      rhythmRate: rhythmRate()
    };
  }

  function finish(reason) {
    if (session.status === 'finished') return null;
    session.timer.pause();
    session.elapsedAtFinish = session.timer.elapsed();
    session.status = 'finished';
    session.finishReason = reason || 'complete';
    var result = buildResult();
    bus.emit('session:status', { status: session.status, reason: session.finishReason });
    bus.emit('session:finish', result);
    return result;
  }

  function buildResult() {
    if (session.mode === 'zh') {
      var zm = KeyFlow.Chinese.metrics(session.elapsedAtFinish);
      return {
        mode: 'zh',
        type: 'chinese',
        title: session.title,
        sub: session.sub,
        hanziPerMinute: zm.hanziPerMinute,
        accuracy: Math.round(zm.accuracy * 10) / 10,
        correctHanzi: zm.correctHanzi,
        wrong: zm.wrong,
        confirmed: zm.confirmed,
        backspaces: zm.backspaces,
        correctChars: zm.correctHanzi,
        wpm: 0,
        comboPeak: 0,
        combo: 0,
        elapsedMs: session.elapsedAtFinish,
        rhythmRate: null,
        survival: false,
        reason: session.finishReason
      };
    }
    var m = currentMetrics();
    return {
      mode: 'en',
      type: session.type,
      title: session.title,
      sub: session.sub,
      wpm: m.wpm,
      wpmRaw: m.wpmRaw,
      cpm: m.cpm,
      accuracy: Math.round(m.accuracy * 10) / 10,
      correctChars: m.correctChars,
      wrongChars: m.wrongChars,
      totalChars: m.totalChars,
      keystrokes: m.keystrokes,
      errorStrokes: m.errorStrokes,
      backspaces: m.backspaces,
      corrections: m.corrections,
      skippedWords: m.skippedWords,
      comboPeak: m.comboPeak,
      elapsedMs: m.elapsedMs,
      cursor: m.cursor,
      rhythmRate: m.rhythmRate,
      survival: session.survival.enabled,
      keyStats: session.keyStats,
      reason: session.finishReason
    };
  }

  // ---------- 事件绑定（只注册一次）----------
  var bound = false;
  function init() {
    if (bound) return;
    bound = true;
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('paste', onPaste, true);
    global.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    bindChineseInput();
    bus.emit('engine:ready');
  }

  function onKeyDown(e) {
    if (e.isComposing || e.keyCode === 229 || e.key === 'Process') return; // IME 合成事件：英文模式必须屏蔽
    var key = e.key;

    if (key === 'Escape') { e.preventDefault(); togglePause(); return; }
    if (key === 'Tab') {
      // 只在英文练习进行中把 Tab 当作「跳过当前词」；未开始时保留浏览器默认的焦点导航
      if (settings().tabSkip && session.mode === 'en' && session.status === 'running') {
        e.preventDefault();
        skipWord();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (key === 'r' || key === 'R')) { e.preventDefault(); restart(); return; }
    if ((e.ctrlKey || e.metaKey) && key === 'Enter') { e.preventDefault(); finish('manual'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (session.mode === 'zh') return; // 中文走 IME 通道
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) {
      if (e.target.id !== 'ime-input') return;
    }
    if (key === 'Backspace') { e.preventDefault(); doBackspace(); return; }
    if (ROWS_PREVENT.indexOf(key) !== -1) { e.preventDefault(); return; }
    if (key !== ' ' && key.length !== 1) return;
    if (key === ' ') e.preventDefault();   // 空格不得滚动页面
    e.preventDefault();
    handleChar(key);
  }

  function onPaste(e) {
    if (session.mode === 'zh' && e.target && e.target.id === 'ime-input') {
      // 中文输入框同样禁止粘贴：粘进来的文本不是键盘输入
      e.preventDefault();
      bus.emit('notice', { text: '请用键盘输入（粘贴已被拦截）' });
      return;
    }
    e.preventDefault();
    bus.emit('notice', { text: '请用键盘输入（粘贴已被拦截）' });
  }

  function onBlur() {
    if (session.status === 'running') pause('blur');
  }
  function onVisibility() {
    if (document.hidden && session.status === 'running') pause('visibility');
  }

  // ---------- 中文输入通道（IME）----------
  function bindChineseInput() {
    var input = document.getElementById('ime-input');
    if (!input) return;
    var zh = KeyFlow.Chinese;

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Backspace' && !zh.state.composing) {
        // 中文回退：只回退光标，不改变已确认的判定
        if (zh.state.cursor > 0) {
          e.preventDefault();
          zh.backspace();
          syncChinese();
        }
      }
    });

    input.addEventListener('compositionstart', function () {
      zh.state.composing = true;
      zh.state.composingText = '';
      zh.noteComposingActivity();
      bus.emit('zh:composition', { composing: true, text: '' });
    });

    input.addEventListener('compositionupdate', function (e) {
      zh.state.composingText = e.data || '';
      zh.noteComposingActivity();
      bus.emit('zh:composition', { composing: true, text: zh.state.composingText });
    });

    input.addEventListener('compositionend', function (e) {
      zh.state.composing = false;
      var text = e.data || '';
      if (!text) {
        // 某些输入法取消合成时不带上屏文本：此时不得吞掉下一次真实输入
        zh.state.skipNextInput = null;
        input.value = '';
        syncChinese();
        bus.emit('zh:composition', { composing: false, text: '' });
        return;
      }
      if (session.status === 'idle') start();
      if (session.status !== 'running') { input.value = ''; syncChinese(); return; }
      var res = zh.handleText(text);
      zh.state.skipNextInput = text;   // 紧随其后的 input 事件会重复同一段文本，跳过它
      zh.state.skipNextInputAt = zh.now();
      input.value = '';
      bus.emit('zh:composition', { composing: false, text: text });
      syncChinese();
      if (res.finished) finish('complete');
    });

    input.addEventListener('input', function (e) {
      // 合成中的 input 事件绝不参与判定。
      // 有的输入法（含部分中文 IME 的「先上字母再转换」模式、以及浏览器在
      // compositionstart 之前就派发的首个 input）只给 input 事件里的 isComposing，
      // 所以两个信号都要看：本地 composingTracked 与事件自带 isComposing。
      // inputType=insertCompositionText 本身也是「这是合成输入」的强信号：
      // 有些输入法/浏览器不给 isComposing，但会给这个 inputType。仅用它延长宽限窗，
      // 不无条件丢弃，以免个别浏览器用它在 compositionend 之后补发真正的上屏文本。
      if (e.inputType === 'insertCompositionText') zh.noteComposingActivity();
      if (zh.state.composing || e.isComposing === true) {
        // 合成期间绝不清空输入框：某些输入法会因此丢失合成缓冲，把拼音字母直接上屏
        zh.noteComposingActivity();
        if (zh.state.composing) zh.state.composingText = e.data || input.value || '';
        return;
      }
      if (zh.consumeSkipNextInput()) {        // 与 compositionend 重复的一次
        input.value = '';
        return;
      }
      // 兜底：合成刚开始、compositionstart 还没到的极短窗口（<600ms）内出现的
      // 非汉字文本（拼音字母、编码串）一律视为合成中间态，不判分。
      var text = (e.data !== undefined && e.data !== null) ? e.data : input.value;
      if (!text) { input.value = ''; return; }
      if (!/[㐀-䶿一-鿿　-〿＀-￯]/.test(text)
          && zh.recentComposingActivity()) {
        input.value = '';
        return;
      }
      if (session.status === 'idle') start();
      if (session.status !== 'running') { input.value = ''; return; }
      var res = zh.handleText(text);
      input.value = '';
      syncChinese();
      if (res.finished) finish('complete');
    });

    input.addEventListener('focus', function () { bus.emit('zh:focus'); });
  }

  /** 把中文模块的状态镜像到 session，供统一的渲染路径使用 */
  function syncChinese() {
    var zh = KeyFlow.Chinese;
    session.text = zh.state.text;
    session.chars = zh.state.chars;
    session.states = zh.state.states;
    session.cursor = zh.state.cursor;
    session.lines = zh.state.lines;
    bus.emit('session:tick', session);
  }

  function focusChineseInput() {
    var input = document.getElementById('ime-input');
    if (input && session.mode === 'zh') {
      try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) { /* 忽略 */ } }
    }
  }

  KeyFlow.Engine = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    session: session,
    settings: settings,
    saveSettings: saveSettings,
    init: init,
    load: load,
    start: start,
    pause: pause,
    resume: resume,
    togglePause: togglePause,
    restart: restart,
    finish: finish,
    handleChar: handleChar,
    doBackspace: doBackspace,
    skipWord: skipWord,
    currentMetrics: currentMetrics,
    buildResult: buildResult,
    rhythmRate: rhythmRate,
    syncChinese: syncChinese,
    focusChineseInput: focusChineseInput,
    wordAt: wordAt
  };
})(window);
