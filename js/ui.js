/* KeyFlow · ui.js
 * 职责：界面渲染 —— 指标卡、练习文本逐字符着色、虚拟键盘（手指分区配色 + 下一键高亮）、
 *       侧边面板（练习 / 统计 / 弱点 / 徽章 / 故事）、弹层、吐司、音效合成、图表。
 * 说明：全部图形用内联 SVG 或 CSS 绘制，零外部图片、零 emoji 图标。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};
  var UI = {};

  // ---------- 基础工具 ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function setText(el, text) { if (el && el.textContent !== String(text)) el.textContent = String(text); }
  var NBSP = String.fromCharCode(160);
  var TICK = String.fromCharCode(96);

  // ---------- 内联 SVG 线性图标 ----------
  var ICONS = {
    brand: '<path d="M3 6h18M3 12h12M3 18h7"/><path d="M18 14l3 3-3 3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1 .9-1 1.6"/><path d="M12 17.2h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    volume: '<path d="M4 9v6h3l5 4V5L7 9H4z"/><path d="M16 8.6a5 5 0 0 1 0 6.8"/><path d="M18.6 6a8.5 8.5 0 0 1 0 12"/>',
    volumeOff: '<path d="M4 9v6h3l5 4V5L7 9H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
    flag: '<path d="M5 3v18"/><path d="M5 4h12l-2 4 2 4H5z"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
    rocket: '<path d="M12 3c4 2 6 6 6 10l-3 2H9l-3-2c0-4 2-8 6-10z"/><circle cx="12" cy="10" r="2"/><path d="M9 15l-2 4 3-1M15 15l2 4-3-1"/>',
    crown: '<path d="M3 8l4 4 5-6 5 6 4-4v9H3V8z"/>',
    chain: '<path d="M9.5 12h5"/><path d="M8 8H6a4 4 0 0 0 0 8h2"/><path d="M16 8h2a4 4 0 0 1 0 8h-2"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5z"/><path d="M8 3v18"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6l8-3z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18-3-3-3-15 0-18z"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    metronome: '<path d="M12 3l5 17H7L12 3z"/><path d="M7.5 14h9"/>',
    download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    chart: '<path d="M4 19V9M10 19V4M16 19v-7"/><path d="M2 21h20"/>',
    play: '<path d="M7 4l12 8-12 8V4z"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4.5h-4.5"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2"/><path d="M9 2h6"/>',
    wave: '<path d="M3 12h3l2-5 3 10 3-7 2 4h5"/>'
  };
  function icon(name, size, cls) {
    var s = size || 18;
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" width="' + s + '" height="' + s +
      '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONS[name] || '') + '</svg>';
  }

  // ---------- 音效：Web Audio 现场合成（无音频文件）----------
  var Sound = {
    ctx: null,
    enabled: true,
    ensure: function () {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          var AC = global.AudioContext || global.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
        return this.ctx;
      } catch (e) { this.enabled = false; return null; }
    },
    tone: function (freq, durMs, type, gainValue, delayMs) {
      var ctx = this.ensure();
      if (!ctx) return;
      try {
        var t0 = ctx.currentTime + (delayMs || 0) / 1000;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(gainValue || 0.06, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + durMs / 1000 + 0.02);
      } catch (e) { /* 音效失败不影响功能 */ }
    },
    key: function () { this.tone(880, 40, 'triangle', 0.035); },
    error: function () { this.tone(160, 130, 'sawtooth', 0.05); this.tone(120, 160, 'square', 0.03, 0.02); },
    milestone: function (n) {
      var base = 523.25;
      var steps = n >= 100 ? 4 : (n >= 50 ? 3 : (n >= 25 ? 2 : 1));
      for (var i = 0; i < steps; i++) this.tone(base * Math.pow(1.26, i), 180, 'sine', 0.07, i * 90);
    },
    finish: function () { this.tone(587.33, 220, 'sine', 0.07); this.tone(880, 260, 'sine', 0.06, 0.14); this.tone(1174.66, 320, 'sine', 0.05, 0.28); },
    beat: function (accent) { this.tone(accent ? 1400 : 900, 45, 'square', accent ? 0.05 : 0.03); },
    tick: function () { this.tone(660, 30, 'sine', 0.03); }
  };

  // ---------- 虚拟键盘布局与手指分区 ----------
  var FINGERS = {
    lp: { name: '左手小指', color: 'var(--f-lp)' },
    lr: { name: '左手无名指', color: 'var(--f-lr)' },
    lm: { name: '左手中指', color: 'var(--f-lm)' },
    li: { name: '左手食指', color: 'var(--f-li)' },
    ri: { name: '右手食指', color: 'var(--f-ri)' },
    rm: { name: '右手中指', color: 'var(--f-rm)' },
    rr: { name: '右手无名指', color: 'var(--f-rr)' },
    rp: { name: '右手小指', color: 'var(--f-rp)' },
    th: { name: '双拇指', color: 'var(--f-th)' }
  };
  var KB_ROWS = [
    [
      { k: TICK, s: '~', w: 'lp' }, { k: '1', s: '!', w: 'lp' }, { k: '2', s: '@', w: 'lr' }, { k: '3', s: '#', w: 'lm' },
      { k: '4', s: '$', w: 'li' }, { k: '5', s: '%', w: 'li' }, { k: '6', s: '^', w: 'ri' }, { k: '7', s: '&', w: 'ri' },
      { k: '8', s: '*', w: 'rm' }, { k: '9', s: '(', w: 'rr' }, { k: '0', s: ')', w: 'rp' }, { k: '-', s: '_', w: 'rp' },
      { k: '=', s: '+', w: 'rp' }, { k: 'Backspace', label: 'Back', w: 'rp', wide: 2 }
    ],
    [
      { k: 'Tab', label: 'Tab', w: 'lp', wide: 1.5 }, { k: 'q', w: 'lp' }, { k: 'w', w: 'lr' }, { k: 'e', w: 'lm' },
      { k: 'r', w: 'li' }, { k: 't', w: 'li' }, { k: 'y', w: 'ri' }, { k: 'u', w: 'ri' }, { k: 'i', w: 'rm' },
      { k: 'o', w: 'rr' }, { k: 'p', w: 'rp' }, { k: '[', s: '{', w: 'rp' }, { k: ']', s: '}', w: 'rp' },
      { k: String.fromCharCode(92), s: '|', w: 'rp', wide: 1.5 }
    ],
    [
      { k: 'CapsLock', label: 'Caps', w: 'lp', wide: 1.75 }, { k: 'a', w: 'lp' }, { k: 's', w: 'lr' }, { k: 'd', w: 'lm' },
      { k: 'f', w: 'li' }, { k: 'g', w: 'li' }, { k: 'h', w: 'ri' }, { k: 'j', w: 'ri' }, { k: 'k', w: 'rm' },
      { k: 'l', w: 'rr' }, { k: ';', s: ':', w: 'rp' }, { k: "'", s: '"', w: 'rp' },
      { k: 'Enter', label: 'Enter', w: 'rp', wide: 2.25 }
    ],
    [
      { k: 'ShiftLeft', label: 'Shift', w: 'lp', wide: 2.25 }, { k: 'z', w: 'lp' }, { k: 'x', w: 'lr' }, { k: 'c', w: 'lm' },
      { k: 'v', w: 'li' }, { k: 'b', w: 'li' }, { k: 'n', w: 'ri' }, { k: 'm', w: 'ri' }, { k: ',', s: '<', w: 'rm' },
      { k: '.', s: '>', w: 'rr' }, { k: '/', s: '?', w: 'rp' }, { k: 'ShiftRight', label: 'Shift', w: 'rp', wide: 2.75 }
    ],
    [
      { k: 'space', label: 'Space', w: 'th', wide: 9 }
    ]
  ];

  KeyFlow.KB_ROWS = KB_ROWS;
  function fingerOf(k) {
    var rows = KB_ROWS;
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r][c].k === k) return rows[r][c].w;
      }
    }
    return null;
  }

  var refs = {};
  var charEls = [];
  var lineEls = [];
  var lastStates = [];
  var lastCursor = -1;
  var lastLineIndex = -1;
  var kbKeyEls = {};
  var currentKbKey = null;

  function reducedMotion() {
    try { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  }

  // ---------- 练习文本渲染 ----------
  function buildText(session) {
    var tv = refs.textView;
    if (!tv) return;
    while (tv.firstChild) tv.removeChild(tv.firstChild);
    charEls = [];
    lineEls = [];
    lastStates = [];
    lastCursor = -1;
    lastLineIndex = -1;
    var frag = document.createDocumentFragment();
    var lines = session.lines && session.lines.length ? session.lines : [{ text: session.text, startIndex: 0 }];
    var index = 0;
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      var lineDiv = document.createElement('div');
      lineDiv.className = 'line';
      var text = line.text || '';
      for (var ci = 0; ci < text.length; ci++) {
        var ch = text.charAt(ci);
        var span = document.createElement('span');
        span.className = 'ch';
        span.textContent = ch === ' ' ? NBSP : ch;
        if (ch === ' ') span.className += ' ch-space';
        span.setAttribute('data-i', String(index));
        lineDiv.appendChild(span);
        charEls[index] = span;
        lastStates[index] = 'pending';
        index++;
      }
      lineDiv.setAttribute('data-line', String(li));
      frag.appendChild(lineDiv);
      lineEls[li] = lineDiv;
    }
    tv.appendChild(frag);
  }

  function paintText(session) {
    var states = session.states || [];
    var cursor = session.cursor;
    for (var i = 0; i < states.length; i++) {
      var el = charEls[i];
      if (!el) continue;
      var st = states[i] || 'pending';
      var cls = 'ch' + (el.classList.contains('ch-space') ? ' ch-space' : '');
      if (st === 'correct') cls += ' correct';
      else if (st === 'wrong') cls += ' wrong';
      if (i === cursor) cls += ' caret';
      if (el.className !== cls) el.className = cls;
      lastStates[i] = st;
    }
    lastCursor = cursor;
    var lineIndex = lineIndexOf(session, cursor);
    if (lineIndex !== lastLineIndex) {
      lastLineIndex = lineIndex;
      scrollToLine(lineIndex);
    }
  }

  function lineIndexOf(session, cursor) {
    var lines = session.lines && session.lines.length ? session.lines : [{ text: session.text, startIndex: 0 }];
    for (var i = lines.length - 1; i >= 0; i--) {
      if (cursor >= (lines[i].startIndex || 0)) return i;
    }
    return 0;
  }

  function scrollToLine(lineIndex) {
    var tv = refs.textView;
    var line = lineEls[lineIndex];
    if (!tv || !line) return;
    var top = line.offsetTop - tv.clientHeight / 2 + line.clientHeight / 2;
    if (top < 0) top = 0;
    try {
      tv.scrollTo({ top: top, behavior: reducedMotion() ? 'auto' : 'smooth' });
    } catch (e) { tv.scrollTop = top; }
  }

  // ---------- 虚拟键盘 ----------
  function buildKeyboard() {
    var root = refs.keyboard;
    if (!root) return;
    while (root.firstChild) root.removeChild(root.firstChild);
    kbKeyEls = {};
    for (var r = 0; r < KB_ROWS.length; r++) {
      var rowDiv = document.createElement('div');
      rowDiv.className = 'kb-row';
      for (var c = 0; c < KB_ROWS[r].length; c++) {
        var key = KB_ROWS[r][c];
        var kd = document.createElement('div');
        kd.className = 'kb-key finger-' + key.w;
        if (key.wide) kd.style.flexGrow = String(key.wide);
        var label = key.label || key.k;
        if (key.k === 'space') label = 'Space';
        var dot = '<i class="kb-finger-dot finger-' + key.w + '" title="' + esc(FINGERS[key.w].name) + '"></i>';
        if (key.s) {
          kd.innerHTML = dot + '<span class="kb-shift">' + esc(key.s) + '</span><span class="kb-main">' + esc(label) + '</span>';
        } else {
          kd.innerHTML = dot + '<span class="kb-main">' + esc(label) + '</span>';
        }
        kd.setAttribute('data-key', key.k);
        rowDiv.appendChild(kd);
        kbKeyEls[key.k] = kd;
      }
      root.appendChild(rowDiv);
    }
    var legend = refs.fingerLegend;
    if (legend) {
      var parts = [];
      for (var f in FINGERS) {
        if (!Object.prototype.hasOwnProperty.call(FINGERS, f)) continue;
        parts.push('<span class="legend-item"><i class="legend-dot finger-' + f + '"></i>' + esc(FINGERS[f].name) + '</span>');
      }
      legend.innerHTML = parts.join('');
    }
    if (refs.fingerHints) refs.fingerHints.checked = !!KeyFlow.Engine.settings().showFingerHints;
    highlightKey(null);
  }

  function highlightKey(ch) {
    var k = null, needShift = false;
    if (ch) {
      if (ch === ' ') k = 'space';
      else if (/[A-Z]/.test(ch)) { k = ch.toLowerCase(); needShift = true; }
      else if (/[a-z0-9\x60\-=\[\];',.\/\\]/.test(ch)) k = ch;
      else {
        var map = { '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
          '_': '-', '+': '=', '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '|': String.fromCharCode(92), '~': TICK };
        k = map[ch] || null;
        needShift = !!k;
      }
    }
    if (currentKbKey && kbKeyEls[currentKbKey]) kbKeyEls[currentKbKey].classList.remove('is-next');
    var s = qa('.kb-key.is-shift');
    for (var i = 0; i < s.length; i++) s[i].classList.remove('is-shift');
    if (k && kbKeyEls[k]) {
      kbKeyEls[k].classList.add('is-next');
      currentKbKey = k;
    } else {
      currentKbKey = null;
    }
    if (needShift) {
      if (kbKeyEls['ShiftRight']) kbKeyEls['ShiftRight'].classList.add('is-shift');
      if (kbKeyEls['ShiftLeft']) kbKeyEls['ShiftLeft'].classList.add('is-shift');
    }
  }

  function flashKey(k, cls) {
    var el = kbKeyEls[k];
    if (!el) return;
    el.classList.add(cls);
    global.setTimeout(function () { el.classList.remove(cls); }, 130);
  }

  // ---------- 指标卡 ----------
  var METRIC_LABELS = {
    en: { primary: 'WPM', note: 'WPM = (正确字符数 ÷ 5) ÷ 已用分钟' },
    zh: { primary: '汉字/分钟', note: '汉字/分钟 = 正确汉字数 ÷ 已用分钟' }
  };

  function renderMetrics(session) {
    var m = KeyFlow.Engine.currentMetrics();
    var zh = session.mode === 'zh';
    var label = zh ? METRIC_LABELS.zh : METRIC_LABELS.en;
    setText(refs.metricPrimaryLabel, label.primary);
    setText(refs.metricPrimary, zh ? m.hanziPerMinute : m.wpm);
    setText(refs.metricPrimaryNote, label.note);
    setText(refs.metricAccuracy, m.accuracy.toFixed(1) + '%');
    setText(refs.metricAccuracyNote, zh ? '正确汉字 ÷ 已确认汉字' : '正确第一次击键 ÷ 总击键');
    if (zh) {
      setText(refs.metricChars, m.correctHanzi + ' / ' + m.total);
      setText(refs.metricCharsNote, '正确汉字 / 目标汉字');
      setText(refs.metricErrors, m.wrong);
      setText(refs.metricErrorsNote, '错误字符 ' + m.wrong + ' · 回退 ' + m.backspaces);
      setText(refs.metricTimeNote, '中文练习已用时间');
    } else {
      setText(refs.metricChars, m.correctChars + ' / ' + m.totalChars);
      setText(refs.metricCharsNote, '正确 / 总字符（含空格与标点）');
      setText(refs.metricErrors, m.wrongChars);
      setText(refs.metricErrorsNote, '错误字符 ' + m.wrongChars + ' · 错误击键 ' + m.errorStrokes);
      setText(refs.metricTimeNote, 'CPM ' + m.cpm + ' · 字符/分钟');
    }
    setText(refs.metricBackspace, m.backspaces + ' / ' + (m.corrections || 0));
    setText(refs.metricBackspaceNote, zh ? '回退只移动光标，不改判定' : '回退不计入 WPM');
    setText(refs.metricTime, KeyFlow.Wpm.formatTime(m.elapsedMs));
    setText(refs.comboBadge, '连击 ' + (m.combo || 0) + ' ×' + (m.multiplier || 1));
    if (refs.comboBadge) {
      refs.comboBadge.classList.toggle('is-hot', (m.combo || 0) >= 10);
      refs.comboBadge.classList.toggle('is-blazing', (m.combo || 0) >= 50);
    }
    renderRunBadges(session);
    highlightKey(session.status === 'finished' ? null : (session.chars[session.cursor] || null));
  }

  function renderRunBadges(session) {
    if (refs.rhythmBadge) {
      if (session.rhythm && session.rhythm.enabled && session.mode === 'en') {
        refs.rhythmBadge.hidden = false;
        var rate = KeyFlow.Engine.rhythmRate();
        setText(refs.rhythmBadge, '节拍 ' + session.rhythm.bpm + ' BPM · 达成率 ' + (rate === null ? '--' : rate.toFixed(0) + '%'));
      } else {
        refs.rhythmBadge.hidden = true;
      }
    }
    if (refs.survivalBadge) {
      if (session.survival && session.survival.enabled) {
        refs.survivalBadge.hidden = false;
        setText(refs.survivalBadge, '生存 · 第 ' + session.survival.tier + ' 档 · 错误 ' + session.survival.errors + '/3');
      } else {
        refs.survivalBadge.hidden = true;
      }
    }
  }

  // ---------- 引用缓存 ----------
  // 内部引用名 -> index.html 中的真实 id（注意是 kebab-case）
  var ID_MAP = {
    storageWarning: 'storage-warning',
    metricPrimaryLabel: 'metric-primary-label',
    metricPrimary: 'metric-primary',
    metricPrimaryNote: 'metric-primary-note',
    metricAccuracy: 'metric-accuracy',
    metricAccuracyNote: 'metric-accuracy-note',
    metricChars: 'metric-chars',
    metricCharsNote: 'metric-chars-note',
    metricErrors: 'metric-errors',
    metricErrorsNote: 'metric-errors-note',
    metricBackspace: 'metric-backspace',
    metricBackspaceNote: 'metric-backspace-note',
    metricTime: 'metric-time',
    metricTimeNote: 'metric-time-note',
    comboBadge: 'combo-badge',
    rhythmBadge: 'rhythm-badge',
    survivalBadge: 'survival-badge',
    practiceTitle: 'practice-title',
    practiceSub: 'practice-sub',
    statusBanner: 'status-banner',
    textView: 'text-view',
    imeInput: 'ime-input',
    btnStart: 'btn-start',
    btnPause: 'btn-pause',
    btnRestart: 'btn-restart',
    btnFinish: 'btn-finish',
    keyboard: 'keyboard',
    fingerLegend: 'finger-legend',
    fingerHints: 'finger-hints',
    panelPractice: 'panel-practice',
    panelStats: 'panel-stats',
    panelWeak: 'panel-weak',
    panelBadges: 'panel-badges',
    panelStory: 'panel-story',
    btnClear: 'btn-clear',
    modalRoot: 'modal-root',
    toastRoot: 'toast-root',
    liveRegion: 'live-region',
    levelIndicator: 'level-indicator',
    zhNotice: 'zh-notice',
    btnAbout: 'btn-about',
    btnTheme: 'btn-theme',
    btnSound: 'btn-sound',
    btnKeyboardShow: 'btn-keyboard-show',
    keyboardPanel: 'keyboard-panel',
    modeEn: 'mode-en',
    modeZh: 'mode-zh',
    metrics: 'metrics'
  };
  function cacheRefs() {
    for (var name in ID_MAP) {
      if (!Object.prototype.hasOwnProperty.call(ID_MAP, name)) continue;
      refs[name] = $(ID_MAP[name]);
    }
  }

  // ---------- 吐司与读屏播报 ----------
  function toast(text, kind) {
    if (!refs.toastRoot) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' toast-' + kind : '');
    el.textContent = text;
    refs.toastRoot.appendChild(el);
    global.setTimeout(function () {
      el.classList.add('is-out');
      global.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 400);
    }, 2600);
  }
  /** 只在关键节点播报（结算 / 连击里程碑），避免读屏器被每帧更新刷屏 */
  function announce(text) { if (refs.liveRegion) refs.liveRegion.textContent = text; }

  // ---------- 弹层 ----------
  var modalState = { onKey: null };
  function openModal(opts) {
    var root = refs.modalRoot;
    if (!root) return;
    var actions = opts.actions || [];
    var html = '<div class="modal-backdrop" data-close="1"></div>' +
      '<div class="modal ' + (opts.wide ? 'modal-wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><h2 id="modal-title">' + esc(opts.title) + '</h2>' +
      '<button class="icon-btn" data-close="1" aria-label="关闭">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body">' + (opts.bodyHtml || '') + '</div>' +
      '<div class="modal-foot">' + actions.map(function (a, i) {
        return '<button class="btn ' + (a.cls || '') + '" data-action="' + i + '">' + esc(a.label) + '</button>';
      }).join('') + '</div></div>';
    root.innerHTML = html;
    root.hidden = false;
    document.body.classList.add('modal-open');

    function close() {
      root.hidden = true;
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onModalKey, true);
      if (opts.onClose) opts.onClose();
    }
    function onModalKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    }
    document.addEventListener('keydown', onModalKey, true);
    qa('[data-close]', root).forEach(function (el) { el.addEventListener('click', close); });
    qa('[data-action]', root).forEach(function (el) {
      el.addEventListener('click', function () {
        var idx = parseInt(el.getAttribute('data-action'), 10);
        var a = actions[idx];
        if (a && a.onClick) a.onClick({ close: close, root: root });
        if (!a || a.close !== false) close();
      });
    });
    var first = q('.modal-foot .btn', root);
    if (first) first.focus();
    return { close: close, root: root };
  }

  function confirmDialog(opts) {
    return openModal({
      title: opts.title || '请确认',
      bodyHtml: '<p class="modal-text">' + esc(opts.message) + '</p>' + (opts.extraHtml || ''),
      actions: [
        { label: opts.confirmLabel || '确认', cls: 'btn-danger', onClick: opts.onConfirm },
        { label: '取消', cls: '' }
      ]
    });
  }

  // ---------- 主题与设置 ----------
  function applyTheme() {
    var s = KeyFlow.Engine.settings();
    document.documentElement.setAttribute('data-theme', s.theme === 'light' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-skin', String(s.skin || 0));
    if (refs.btnTheme) {
      refs.btnTheme.innerHTML = icon(s.theme === 'light' ? 'moon' : 'sun', 18);
      refs.btnTheme.setAttribute('aria-label', s.theme === 'light' ? '切换到深色主题' : '切换到浅色主题');
      refs.btnTheme.title = refs.btnTheme.getAttribute('aria-label');
    }
    if (refs.btnSound) {
      refs.btnSound.innerHTML = icon(s.sound ? 'volume' : 'volumeOff', 18);
      refs.btnSound.setAttribute('aria-pressed', String(!!s.sound));
      refs.btnSound.setAttribute('aria-label', s.sound ? '音效已开启，点击静音' : '音效已静音，点击开启');
    }
    if (refs.btnKeyboardShow) {
      refs.btnKeyboardShow.setAttribute('aria-pressed', String(!!s.virtualKeyboard));
      refs.btnKeyboardShow.innerHTML = icon('keyboard', 18);
      refs.btnKeyboardShow.setAttribute('aria-label', s.virtualKeyboard ? '隐藏虚拟键盘' : '显示虚拟键盘');
    }
    if (refs.keyboardPanel) refs.keyboardPanel.hidden = !s.virtualKeyboard;
    Sound.enabled = !!s.sound;
  }

  // ---------- 面板：练习 ----------
  function lessonProgress() {
    var p = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.lessonProgress, { unlocked: 1, lessons: {}, completedCount: 0 });
    if (!p || typeof p !== 'object') p = { unlocked: 1, lessons: {}, completedCount: 0 };
    if (!p.lessons) p.lessons = {};
    if (typeof p.unlocked !== 'number') p.unlocked = 1;
    if (typeof p.completedCount !== 'number') p.completedCount = 0;
    return p;
  }

  function practicePanelHtml() {
    var st = KeyFlow.Engine.session;
    if (st.mode === 'zh') return zhPracticeHtml();
    var lp = lessonProgress();
    var lessons = KeyFlow.Lessons.list.map(function (l, i) {
      var locked = i + 1 > lp.unlocked;
      return '<option value="' + l.id + '"' + (locked ? ' disabled' : '') + '>' + esc(l.id + ' · ' + l.title) + (locked ? '（未解锁）' : '') + '</option>';
    }).join('');
    var groups = KeyFlow.Lessons.WORD_GROUPS.map(function (g, i) {
      return '<option value="' + i + '">' + esc(g.name) + '</option>';
    }).join('');
    var tiers = KeyFlow.Lessons.SENTENCE_TIERS.map(function (t, i) {
      return '<option value="' + i + '">' + esc(t.label) + '</option>';
    }).join('');
    var s = KeyFlow.Engine.settings();
    return '' +
      '<div class="panel-block">' +
      '<label class="field"><span class="field-label">练习类型</span>' +
      '<select id="sel-type">' +
      '<option value="lesson">键位渐进课程（12 课）</option>' +
      '<option value="words">高频词与词组</option>' +
      '<option value="sentence">整句与长文</option>' +
      '<option value="paragraph">长文段落</option>' +
      '<option value="rhythm">节奏训练（节拍器）</option>' +
      '<option value="custom">自定义文本</option>' +
      '<option value="weakness">我的弱点 · 针对练习</option>' +
      '<option value="mistake">错题本重练</option>' +
      '</select></label>' +
      '<div class="field" id="opt-lesson"><span class="field-label">课程</span><select id="sel-lesson">' + lessons + '</select>' +
      '<p class="hint" id="lesson-info"></p></div>' +
      '<div class="field" id="opt-words" hidden><span class="field-label">词表分组</span><select id="sel-group">' + groups + '</select></div>' +
      '<div class="field" id="opt-sentence" hidden><span class="field-label">长度档</span><select id="sel-tier">' + tiers + '</select></div>' +
      '<div class="field" id="opt-rhythm" hidden><span class="field-label">节拍 BPM（40–120）</span>' +
      '<input type="range" id="rng-bpm" min="40" max="120" step="5" value="' + (s.metronomeBpm || 80) + '">' +
      '<span class="hint" id="bpm-label">' + (s.metronomeBpm || 80) + ' BPM · 击键落在节拍 ±120ms 内记为达成</span></div>' +
      '<div class="field" id="opt-custom" hidden><span class="field-label">自定义文本（仅本次会话，保存在本地）</span>' +
      '<textarea id="txt-custom" rows="4" spellcheck="false" placeholder="粘贴或输入自定义练习文本（单词间用空格分隔）"></textarea>' +
      '<button class="btn btn-small" id="btn-custom-save">保存并使用</button></div>' +
      '<div class="btn-row"><button class="btn btn-primary" id="btn-load">装载本段</button>' +
      '<button class="btn" id="btn-auto">按当前难度生成</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">自适应难度</div>' +
      '<p class="hint">' + esc(KeyFlow.Adaptive.describe()) + '</p>' +
      '<p class="hint">' + esc(KeyFlow.Adaptive.get().lastReason || '') + '</p>' +
      '<div class="btn-row"><button class="btn btn-small" id="btn-adaptive-reset">重置难度</button>' +
      '<button class="btn btn-small" id="btn-survival">进入生存模式</button></div>' +
      '</div>';
  }

  function zhPracticeHtml() {
    var st = KeyFlow.Chinese.story();
    var chapters = KeyFlow.Chinese.chapters();
    var opts = chapters.map(function (c, i) {
      var locked = !KeyFlow.Chinese.isChapterUnlocked(i, st);
      var done = KeyFlow.Chinese.completedCount(i, st);
      var total = KeyFlow.Chinese.totalParas(i);
      return '<option value="' + i + '"' + (locked ? ' disabled' : '') + '>' +
        '第 ' + (i + 1) + ' 章 · ' + esc(c.title) + (locked ? '（未解锁）' : ' (' + done + '/' + total + ')') + '</option>';
    }).join('');
    var cur = KeyFlow.Chinese.state.chapterIndex;
    var curDone = KeyFlow.Chinese.completedCount(cur, st);
    var curTotal = KeyFlow.Chinese.totalParas(cur);
    return '' +
      '<div class="panel-block">' +
      '<div class="block-title">故事任务线 · 中文练习</div>' +
      '<p class="hint">指标：汉字/分钟 与 准确率。中文练习不计入 English WPM。</p>' +
      '<p class="hint">中文素材：' + esc(novelMeta().title) + ' · 作者 ' + esc(novelMeta().author) + '（保留署名，仅用于中文练习）。</p>' +
      '<div class="story-progress">第 ' + (cur + 1) + ' 章 · 进度 ' + curDone + ' / ' + curTotal + ' 段</div>' +
      '<label class="field"><span class="field-label">选择章节</span><select id="sel-chapter">' + opts + '</select></label>' +
      '<div class="btn-row"><button class="btn btn-primary" id="btn-zh-start">练习本章下一段</button>' +
      '<button class="btn" id="btn-zh-next">下一段</button></div>' +
      '<div class="btn-row"><button class="btn btn-small" id="btn-zh-reset">重置故事进度</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">中文输入提示</div>' +
      '<p class="hint">中文必须使用系统输入法（IME）上屏；本 App 在 compositionend 时比对最终文本，' +
      '与英文的逐击键判定完全分开。请把光标放在练习区后通过输入法输入。</p>' +
      '</div>';
  }

  function refreshPracticePanel() {
    var host = refs.panelPractice;
    if (!host) return;
    host.innerHTML = practicePanelHtml();
    bindPracticePanel();
  }

  function bindPracticePanel() {
    var host = refs.panelPractice;
    if (!host) return;
    var st = KeyFlow.Engine.session;

    if (st.mode === 'zh') {
      var selCh = q('#sel-chapter', host);
      if (selCh) selCh.addEventListener('change', function () { UI.setZhChapter(parseInt(selCh.value, 10)); });
      var b1 = q('#btn-zh-start', host);
      if (b1) b1.addEventListener('click', function () { KeyFlow.Core.startZh(KeyFlow.Chinese.state.chapterIndex); });
      var b2 = q('#btn-zh-next', host);
      if (b2) b2.addEventListener('click', function () { KeyFlow.Core.nextZhParagraph(); });
      var b3 = q('#btn-zh-reset', host);
      if (b3) b3.addEventListener('click', function () {
        confirmDialog({
          title: '重置故事进度', message: '将清空中文 10 章的解锁与完成进度（中文成绩历史保留）。确定继续吗？',
          onConfirm: function () { KeyFlow.Chinese.resetProgress(); refreshPracticePanel(); toast('故事进度已重置'); }
        });
      });
      return;
    }

    var selType = q('#sel-type', host);
    var opts = { lesson: '#opt-lesson', words: '#opt-words', sentence: '#opt-sentence', rhythm: '#opt-rhythm', custom: '#opt-custom' };
    function syncType() {
      var v = selType.value;
      for (var k in opts) {
        if (!Object.prototype.hasOwnProperty.call(opts, k)) continue;
        var el = q(opts[k], host);
        if (el) el.hidden = (k !== v);
      }
      if (v === 'lesson') updateLessonInfo();
    }
    function updateLessonInfo() {
      var sel = q('#sel-lesson', host);
      var info = q('#lesson-info', host);
      if (!sel || !info) return;
      var l = KeyFlow.Lessons.getLesson(sel.value);
      info.innerHTML = '<strong>学什么：</strong>' + esc(l.learn) + '<br><strong>为什么：</strong>' + esc(l.why) + '<br><strong>键位：</strong>' + esc(l.keys);
    }
    if (selType) { selType.addEventListener('change', syncType); selType.value = st.type && opts[st.type] ? st.type : 'lesson'; syncType(); }
    var selLesson = q('#sel-lesson', host);
    if (selLesson) selLesson.addEventListener('change', updateLessonInfo);
    updateLessonInfo();
    var rngBpm = q('#rng-bpm', host);
    if (rngBpm) rngBpm.addEventListener('input', function () {
      var lbl = q('#bpm-label', host);
      if (lbl) lbl.textContent = rngBpm.value + ' BPM · 击键落在节拍 ±120ms 内记为达成';
      KeyFlow.Engine.saveSettings({ metronomeBpm: parseInt(rngBpm.value, 10) });
    });
    var btnCustom = q('#btn-custom-save', host);
    if (btnCustom) btnCustom.addEventListener('click', function () {
      var ta = q('#txt-custom', host);
      var text = ta && ta.value ? ta.value.replace(/\s+/g, ' ').trim() : '';
      if (!text) { toast('请先输入自定义文本'); return; }
      KeyFlow.Core.startSpec({ type: 'custom', text: text, title: '自定义文本' });
    });
    var btnLoad = q('#btn-load', host);
    if (btnLoad) btnLoad.addEventListener('click', function () { KeyFlow.Core.startFromPanel(buildPanelSpec(host)); });
    var btnAuto = q('#btn-auto', host);
    if (btnAuto) btnAuto.addEventListener('click', function () { KeyFlow.Core.startAuto(); });
    var btnAR = q('#btn-adaptive-reset', host);
    if (btnAR) btnAR.addEventListener('click', function () { KeyFlow.Adaptive.reset(); refreshPracticePanel(); toast('自适应难度已重置为 L1'); });
    var btnSv = q('#btn-survival', host);
    if (btnSv) btnSv.addEventListener('click', function () { KeyFlow.Core.startSurvival(); });
  }

  function buildPanelSpec(host) {
    var v = q('#sel-type', host).value;
    if (v === 'lesson') return { type: 'lesson', lessonId: q('#sel-lesson', host).value };
    if (v === 'words') return { type: 'words', groupIndex: parseInt(q('#sel-group', host).value, 10) };
    if (v === 'sentence') return { type: 'sentence', tierIndex: parseInt(q('#sel-tier', host).value, 10) };
    if (v === 'rhythm') return { type: 'rhythm', bpm: parseInt(q('#rng-bpm', host).value, 10) };
    if (v === 'custom') {
      var ta = q('#txt-custom', host);
      return { type: 'custom', text: ta ? ta.value.replace(/\s+/g, ' ').trim() : '', title: '自定义文本' };
    }
    if (v === 'weakness') return { type: 'weakness' };
    if (v === 'mistake') return { type: 'mistake' };
    return { type: 'lesson', lessonId: 'L01' };
  }

  // ---------- 面板：统计 ----------
  function renderStatsPanel() {
    var host = refs.panelStats;
    if (!host) return;
    var en = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.enHistory, []);
    if (!Array.isArray(en)) en = [];
    var zh = KeyFlow.Chinese.history();
    var sv = KeyFlow.Gamify.survivalData();
    var prof = KeyFlow.Gamify.profile();
    var xp = KeyFlow.Gamify.xpToNext(prof.xp);

    var enRows = en.slice(-12).reverse().map(function (r) {
      return '<tr><td>' + esc((r.date || '').slice(5, 16).replace('T', ' ')) + '</td><td class="num">' + r.wpm +
        '</td><td class="num">' + r.accuracy + '%</td><td>' + esc((r.title || r.type || '').slice(0, 18)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="muted">还没有英文成绩</td></tr>';

    var zhRows = zh.slice(-12).reverse().map(function (r) {
      return '<tr><td>' + esc((r.date || '').slice(5, 16).replace('T', ' ')) + '</td><td class="num">' + r.hanziPerMinute +
        '</td><td class="num">' + r.accuracy + '%</td><td>' + esc((r.chapter || '').slice(0, 18)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="muted">还没有中文成绩</td></tr>';

    var svRows = sv.records.slice(-8).reverse().map(function (r) {
      return '<tr><td>' + esc((r.date || '').slice(5, 16).replace('T', ' ')) + '</td><td class="num">' +
        KeyFlow.Wpm.formatTime(r.elapsedMs) + '</td><td class="num">' + r.peakWpm + '</td><td class="num">' + r.errors + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="muted">还没有生存模式纪录</td></tr>';

    host.innerHTML = '' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('chart', 16) + ' 英文成绩历史（WPM）</div>' +
      '<canvas id="chart-en" class="chart" width="640" height="150" aria-label="英文 WPM 趋势图" role="img"></canvas>' +
      '<table class="data-table"><thead><tr><th>时间</th><th>WPM</th><th>准确率</th><th>练习</th></tr></thead><tbody>' + enRows + '</tbody></table>' +
      '<div class="btn-row"><button class="btn btn-small" id="btn-clear-en">清空英文成绩</button>' +
      '<button class="btn btn-small" id="btn-export-best">导出最好一局成绩单</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('book', 16) + ' 中文成绩历史（汉字/分钟）</div>' +
      '<p class="hint">中文练习不计入 English WPM；以下数值为汉字/分钟。</p>' +
      '<canvas id="chart-zh" class="chart" width="640" height="130" aria-label="中文汉字每分钟趋势图" role="img"></canvas>' +
      '<table class="data-table"><thead><tr><th>时间</th><th>汉字/分钟</th><th>准确率</th><th>章节</th></tr></thead><tbody>' + zhRows + '</tbody></table>' +
      '<div class="btn-row"><button class="btn btn-small" id="btn-clear-zh">清空中文成绩</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('shield', 16) + ' 生存模式纪录（单独存放）</div>' +
      '<table class="data-table"><thead><tr><th>时间</th><th>坚持时长</th><th>峰值 WPM</th><th>错误</th></tr></thead><tbody>' + svRows + '</tbody></table>' +
      '<div class="btn-row"><button class="btn btn-small" id="btn-clear-sv">清空生存模式纪录</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">等级与经验</div>' +
      '<p class="hint">Lv.' + prof.level + ' · ' + prof.xp + ' XP · 距下一级还差 ' + xp.remain + ' XP（累计练习 ' + prof.totals.sessions + ' 局）</p>' +
      '</div>';

    drawLineChart($('chart-en'), en.slice(-20).map(function (r) { return r.wpm; }), '#4dabf7');
    drawLineChart($('chart-zh'), zh.slice(-20).map(function (r) { return r.hanziPerMinute; }), '#69db7c');

    bindClick('btn-clear-en', function () {
      confirmDialog({ title: '清空英文成绩', message: '将删除全部英文成绩历史（不影响中文与徽章）。确定吗？', confirmLabel: '清空',
        onConfirm: function () { KeyFlow.Storage.write(KeyFlow.Storage.KEYS.enHistory, []); renderStatsPanel(); toast('英文成绩已清空'); } });
    });
    bindClick('btn-clear-zh', function () {
      confirmDialog({ title: '清空中文成绩', message: '将删除全部中文成绩历史（不影响英文与故事进度）。确定吗？', confirmLabel: '清空',
        onConfirm: function () { KeyFlow.Storage.write(KeyFlow.Storage.KEYS.zhHistory, []); renderStatsPanel(); toast('中文成绩已清空'); } });
    });
    bindClick('btn-clear-sv', function () {
      confirmDialog({ title: '清空生存模式纪录', message: '将删除生存模式的全部纪录。确定吗？', confirmLabel: '清空',
        onConfirm: function () { KeyFlow.Storage.write(KeyFlow.Storage.KEYS.survival, { best: null, records: [] }); renderStatsPanel(); toast('生存模式纪录已清空'); } });
    });
    bindClick('btn-export-best', function () {
      var best = null;
      for (var i = 0; i < en.length; i++) if (!best || en[i].wpm > best.wpm) best = en[i];
      if (!best) { toast('还没有可导出的英文成绩'); return; }
      KeyFlow.Export.download({
        mode: 'en', title: best.title || '英文练习', wpm: best.wpm, accuracy: best.accuracy,
        correctChars: best.correctChars, totalChars: best.totalChars, wrongChars: best.wrongChars,
        errorStrokes: best.errorStrokes || 0, backspaces: best.backspaces || 0, comboPeak: best.comboPeak || 0,
        cpm: best.cpm || 0, elapsedMs: best.elapsedMs
      }, { bestWpm: prof.totals.bestWpm, isBest: true, xpGained: 0, level: prof.level });
    });
  }

  /** 绑定点按支持内部引用名或真实 id：优先用已缓存的 refs，再退回 id 映射表 */
  function bindClick(id, fn) {
    var el = refs[id] || $(ID_MAP[id] || id);
    if (el) el.addEventListener('click', fn);
    return el;
  }

  function drawLineChart(canvas, values, color) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(140,160,200,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h - 20); ctx.lineTo(w, h - 20); ctx.stroke();
    if (!values || values.length < 1) {
      ctx.fillStyle = 'rgba(150,165,195,0.8)';
      ctx.font = '16px sans-serif';
      ctx.fillText('暂无数据', 12, h / 2);
      return;
    }
    var max = Math.max.apply(null, values);
    if (max <= 0) max = 1;
    var stepX = values.length > 1 ? (w - 24) / (values.length - 1) : 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < values.length; i++) {
      var x = 12 + i * stepX;
      var y = (h - 30) - (values[i] / max) * (h - 50);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = color;
    for (var j = 0; j < values.length; j++) {
      var x2 = 12 + j * stepX;
      var y2 = (h - 30) - (values[j] / max) * (h - 50);
      ctx.beginPath(); ctx.arc(x2, y2, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(150,165,195,0.9)';
    ctx.font = '13px sans-serif';
    ctx.fillText('最高 ' + max, 12, 16);
  }

  // ---------- 面板：弱点 ----------
  function renderWeakPanel() {
    var host = refs.panelWeak;
    if (!host) return;
    var w = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.weaknesses, { keys: {}, pairs: {}, confusions: {}, mistakes: [], total: 0 });
    if (!w.keys) w.keys = {};
    if (!w.pairs) w.pairs = {};
    if (!w.confusions) w.confusions = {};
    if (!Array.isArray(w.mistakes)) w.mistakes = [];

    function topList(obj, n, minTotal) {
      var arr = [];
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        var rec = obj[k];
        var total = (rec.ok || 0) + (rec.bad || 0);
        if (total < (minTotal || 1)) continue;
        arr.push({ k: k, total: total, rate: ((rec.ok || 0) / total) * 100 });
      }
      arr.sort(function (a, b) { return a.rate - b.rate; });
      return arr.slice(0, n);
    }
    function bars(list, labelKey) {
      if (!list.length) return '<p class="muted">样本不足，多练几局后这里会出现你的弱点。</p>';
      return '<ul class="weak-list">' + list.map(function (r) {
        var cls = r.rate < 85 ? 'bad' : (r.rate < 95 ? 'warn' : 'ok');
        return '<li><span class="weak-key">' + esc(r.k) + '</span>' +
          '<span class="weak-bar"><i class="' + cls + '" style="width:' + Math.max(2, Math.round(r.rate)) + '%"></i></span>' +
          '<span class="weak-rate">' + r.rate.toFixed(1) + '% <em>(' + r.total + ')</em></span></li>';
      }).join('') + '</ul>';
    }

    var keys = topList(w.keys, 5, 3);
    var pairs = topList(w.pairs, 5, 3);
    var conf = [];
    for (var ck in w.confusions) {
      if (!Object.prototype.hasOwnProperty.call(w.confusions, ck)) continue;
      conf.push({ k: ck, n: w.confusions[ck] });
    }
    conf.sort(function (a, b) { return b.n - a.n; });
    conf = conf.slice(0, 5);
    var mistakes = w.mistakes.slice().sort(function (a, b) { return b.count - a.count; }).slice(0, 20);
    var zhWeak = KeyFlow.Chinese.weaknessTop(8);

    host.innerHTML = '' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('target', 16) + ' 英文最弱 5 个键（首次击键正确率）</div>' + bars(keys, 'key') +
      '<div class="btn-row"><button class="btn btn-small btn-primary" id="btn-drill-keys">生成针对练习</button>' +
      '<button class="btn btn-small" id="btn-clear-weak">清空英文弱点统计</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">最容易打错的 5 个字母对</div>' + bars(pairs, 'pair') +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">易混对（把 A 打成 B 的次数）</div>' +
      (conf.length ? '<ul class="weak-list plain">' + conf.map(function (r) {
        return '<li><span class="weak-key wide">' + esc(r.k.split('>')[0]) + ' → ' + esc(r.k.split('>')[1]) + '</span><span class="weak-rate">' + r.n + ' 次</span></li>';
      }).join('') + '</ul>' : '<p class="muted">暂无数据。</p>') +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('book', 16) + ' 错题本（打错过的单词）</div>' +
      (mistakes.length ? '<ul class="mistake-list">' + mistakes.map(function (m) {
        return '<li><span>' + esc(m.word) + '</span><em>' + m.count + ' 次</em></li>';
      }).join('') + '</ul>' : '<p class="muted">还没有错题。</p>') +
      '<div class="btn-row"><button class="btn btn-small btn-primary" id="btn-drill-mistakes">一键重练错题</button>' +
      '<button class="btn btn-small" id="btn-clear-mistakes">清空错题本</button></div>' +
      '</div>' +
      '<div class="panel-block">' +
      '<div class="block-title">中文弱点（与英文分库）</div>' +
      (zhWeak.length ? '<ul class="weak-list">' + zhWeak.map(function (r) {
        var cls = r.rate < 85 ? 'bad' : (r.rate < 95 ? 'warn' : 'ok');
        return '<li><span class="weak-key">' + esc(r.char) + '</span>' +
          '<span class="weak-bar"><i class="' + cls + '" style="width:' + Math.max(2, Math.round(r.rate)) + '%"></i></span>' +
          '<span class="weak-rate">' + r.rate.toFixed(1) + '% <em>(' + r.total + ')</em></span></li>';
      }).join('') + '</ul>' : '<p class="muted">还没有中文练习数据。</p>') +
      '<div class="btn-row"><button class="btn btn-small" id="btn-clear-zh-weak">清空中文弱点统计</button></div>' +
      '</div>';

    bindClick('btn-drill-keys', function () {
      var ks = keys.map(function (r) { return r.k; });
      var ps = pairs.map(function (r) { return r.k; });
      if (!ks.length) ks = ['a', 's', 'd', 'f'];
      if (!ps.length) ps = ['th', 'he'];
      KeyFlow.Core.startSpec({ type: 'weakness', keys: ks, pairs: ps });
    });
    bindClick('btn-drill-mistakes', function () {
      var words = mistakes.map(function (m) { return m.word; });
      KeyFlow.Core.startSpec({ type: 'mistake', words: words });
    });
    bindClick('btn-clear-weak', function () {
      confirmDialog({ title: '清空英文弱点统计', message: '将删除英文键位/字母对/易混对与错题本数据。确定吗？', confirmLabel: '清空',
        onConfirm: function () {
          KeyFlow.Storage.remove(KeyFlow.Storage.KEYS.weaknesses);
          renderWeakPanel(); toast('英文弱点统计已清空');
        } });
    });
    bindClick('btn-clear-mistakes', function () {
      confirmDialog({ title: '清空错题本', message: '将删除错题本中的全部单词记录。确定吗？', confirmLabel: '清空',
        onConfirm: function () {
          var cur = KeyFlow.Storage.read(KeyFlow.Storage.KEYS.weaknesses, { keys: {}, pairs: {}, confusions: {}, mistakes: [], total: 0 });
          cur.mistakes = [];
          KeyFlow.Storage.write(KeyFlow.Storage.KEYS.weaknesses, cur);
          renderWeakPanel(); toast('错题本已清空');
        } });
    });
    bindClick('btn-clear-zh-weak', function () {
      confirmDialog({ title: '清空中文弱点统计', message: '将删除中文弱点字数据。确定吗？', confirmLabel: '清空',
        onConfirm: function () { KeyFlow.Chinese.resetWeakness(); renderWeakPanel(); toast('中文弱点统计已清空'); } });
    });
  }

  // ---------- 面板：徽章 ----------
  function renderBadgesPanel() {
    var host = refs.panelBadges;
    if (!host) return;
    var p = KeyFlow.Gamify.profile();
    var xp = KeyFlow.Gamify.xpToNext(p.xp);
    var streak = KeyFlow.Gamify.streakDays(p.days);
    var grid = KeyFlow.Gamify.BADGES.map(function (b) {
      var got = p.badges.indexOf(b.id) !== -1;
      return '<div class="badge ' + (got ? 'is-got' : 'is-locked') + '" title="' + esc(b.desc) + '">' +
        '<span class="badge-icon">' + icon(b.icon, 22) + '</span>' +
        '<span class="badge-name">' + esc(b.name) + '</span>' +
        '<span class="badge-desc">' + esc(b.desc) + '</span></div>';
    }).join('');
    host.innerHTML = '' +
      '<div class="panel-block">' +
      '<div class="block-title">' + icon('bolt', 16) + ' 等级与经验</div>' +
      '<div class="level-card"><div class="level-num">Lv.' + p.level + '</div>' +
      '<div class="xp-bar"><i style="width:' + Math.round(xp.progress * 100) + '%"></i></div>' +
      '<div class="hint">' + p.xp + ' XP · 距下一级还需 ' + xp.remain + ' XP</div>' +
      '<div class="hint">连续练习 ' + streak + ' 天 · 累计 ' + p.totals.sessions + ' 局 · 历史最好 WPM ' + p.totals.bestWpm +
      ' · 最高连击 ' + p.totals.bestCombo + '</div></div>' +
      '</div>' +
      '<div class="panel-block"><div class="block-title">徽章（' + p.badges.length + ' / ' + KeyFlow.Gamify.BADGES.length + '）</div>' +
      '<div class="badge-grid">' + grid + '</div></div>' +
      '<div class="panel-block"><div class="block-title">视觉皮肤</div>' +
      '<p class="hint">等级越高解锁更多皮肤；当前等级可用 ' + p.themeUnlocked + ' / ' + KeyFlow.Gamify.SKINS.length + ' 种。</p>' +
      '<div class="skin-row">' + KeyFlow.Gamify.SKINS.map(function (name, i) {
        var locked = i + 1 > p.themeUnlocked;
        return '<button class="btn btn-small skin-btn" data-skin="' + i + '"' + (locked ? ' disabled' : '') + '>' +
          esc(name) + (locked ? '（Lv.' + ((i) * 3) + '）' : '') + '</button>';
      }).join('') + '</div></div>';
    qa('.skin-btn', host).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-skin'), 10);
        KeyFlow.Engine.saveSettings({ skin: idx });
        applyTheme();
        toast('已切换皮肤：' + KeyFlow.Gamify.SKINS[idx]);
      });
    });
  }

  // ---------- 面板：故事 ----------
  function renderStoryPanel() {
    var host = refs.panelStory;
    if (!host) return;
    var st = KeyFlow.Chinese.story();
    var chapters = KeyFlow.Chinese.chapters();
    if (!chapters.length) {
      host.innerHTML = '<div class="panel-block"><p class="muted">未找到中文素材（js/novel-data.js 未加载）。</p></div>';
      return;
    }
    var list = chapters.map(function (c, i) {
      var unlocked = KeyFlow.Chinese.isChapterUnlocked(i, st);
      var done = KeyFlow.Chinese.completedCount(i, st);
      var total = KeyFlow.Chinese.totalParas(i);
      var pct = total ? Math.round((done / total) * 100) : 0;
      return '<li class="chapter ' + (unlocked ? '' : 'is-locked') + '">' +
        '<div class="chapter-head"><span class="chapter-title">第 ' + (i + 1) + ' 章 · ' + esc(c.title) + '</span>' +
        '<span class="chapter-pct">' + done + '/' + total + '</span></div>' +
        '<div class="chapter-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="chapter-meta muted">' + (unlocked ? (done >= total ? '已完成' : '进度 ' + pct + '%') : '未解锁（完成上一章后解锁）') + '</div>' +
        (unlocked ? '<button class="btn btn-small" data-ch="' + i + '">练习这一章</button>' : '') +
        '</li>';
    }).join('');
    host.innerHTML = '<div class="panel-block"><div class="block-title">' + icon('book', 16) + ' 中文故事任务线（10 章逐章解锁）</div>' +
      '<p class="hint">中文进度独立存储，不与英文成绩混算。指标为汉字/分钟与准确率。</p>' +
      '<p class="hint">素材：' + esc(novelMeta().title) + ' · 作者 ' + esc(novelMeta().author) + '（保留署名，仅用于中文练习）。</p>' +
      '<ul class="chapter-list">' + list + '</ul>' +
      (st.best ? '<p class="hint">最好成绩：' + st.best.hanziPerMinute + ' 汉字/分钟（' + esc(st.best.chapterTitle || '') + '）</p>' : '') +
      '</div>';
    qa('[data-ch]', host).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-ch'), 10);
        UI.switchTab('practice');
        KeyFlow.Core.startZh(idx);
      });
    });
  }

  // ---------- 结果与建议 ----------
  function lessonForChar(ch) {
    var c = String(ch).toLowerCase();
    var list = KeyFlow.Lessons.list;
    for (var i = 0; i < list.length; i++) {
      if (list[i].keys.toLowerCase().indexOf(c) !== -1) return list[i].id;
    }
    return null;
  }

  function buildSuggestion(result) {
    if (result.mode === 'zh') {
      var top = KeyFlow.Chinese.weaknessTop(3);
      if (result.accuracy < 90) return '本段准确率 ' + result.accuracy.toFixed(1) + '%，先放慢速度、把候选选准再上屏；准确率稳定到 95% 以上再提速。';
      if (top.length && top[0].rate < 90) return '你最容易打错的字是「' + top[0].char + '」（' + top[0].rate.toFixed(0) + '%），可以在弱点面板里多做几轮含它的段落。';
      return '本段 ' + result.hanziPerMinute + ' 汉字/分钟，节奏稳定；可以试着提高每屏的连续上屏长度，减少候选选择时间。';
    }
    var ks = result.keyStats || {};
    var worst = null;
    for (var k in ks) {
      if (!Object.prototype.hasOwnProperty.call(ks, k)) continue;
      var rec = ks[k];
      var total = rec.ok + rec.bad;
      if (total < 3) continue;
      var rate = (rec.ok / total) * 100;
      if (!worst || rate < worst.rate) worst = { key: k, rate: rate, total: total };
    }
    if (worst && worst.rate < 95) {
      var lesson = lessonForChar(worst.key);
      var tail = lesson ? ('建议重练 ' + lesson + ' 的相关键位。') : '建议做一次弱点针对练习。';
      return '你的 ' + (worst.key === ' ' ? '空格' : worst.key) + ' 键正确率只有 ' + worst.rate.toFixed(0) + '%（' +
        worst.total + ' 次采样），' + tail;
    }
    if (result.accuracy < 92) return '准确率 ' + result.accuracy.toFixed(1) + '% 偏低：把速度降一档，先保证每个字符一次打对，WPM 会随准确率一起上升。';
    if (result.backspaces > result.correctChars * 0.08) return '本局回退 ' + result.backspaces + ' 次偏多，说明击键时不够确定；试着把视线提前一个词，减少回头修正。';
    if (result.wpm < KeyFlow.Adaptive.levelInfo(KeyFlow.Adaptive.get().level).targetWpm) {
      return '本局 ' + result.wpm + ' WPM / 准确率 ' + result.accuracy.toFixed(1) + '% 未达当前等级目标 ' +
        KeyFlow.Adaptive.levelInfo(KeyFlow.Adaptive.get().level).targetWpm + ' WPM；连续 2 局达标才升级，保持当前难度多练。';
    }
    return '本局 ' + result.wpm + ' WPM、准确率 ' + result.accuracy.toFixed(1) + '%、连击峰值 ' + result.comboPeak +
      '，数据健康；可以尝试更长的文本档或提高节拍 BPM 继续加压。';
  }

  function showResult(result, extra) {
    extra = extra || {};
    var zh = result.mode === 'zh';
    var rows;
    if (zh) {
      rows = [
        ['汉字/分钟', result.hanziPerMinute],
        ['准确率', result.accuracy.toFixed(1) + '%'],
        ['正确汉字 / 已确认', result.correctHanzi + ' / ' + result.confirmed],
        ['错误字符数', result.wrong],
        ['回退次数', result.backspaces],
        ['已用时间', KeyFlow.Wpm.formatTime(result.elapsedMs)]
      ];
    } else {
      rows = [
        ['WPM', result.wpm + '　(公式：正确字符 ÷ 5 ÷ 已用分钟)'],
        ['准确率', result.accuracy.toFixed(1) + '%'],
        ['正确字符 / 总字符', result.correctChars + ' / ' + result.totalChars],
        ['错误字符 / 错误击键', result.wrongChars + ' / ' + result.errorStrokes],
        ['连击峰值', result.comboPeak],
        ['回退 / 修正', result.backspaces + ' / ' + result.corrections],
        ['CPM', result.cpm],
        ['已用时间', KeyFlow.Wpm.formatTime(result.elapsedMs)]
      ];
      if (result.rhythmRate !== null && result.rhythmRate !== undefined) rows.push(['节奏达成率（±120ms）', result.rhythmRate.toFixed(1) + '%']);
      if (result.survival) rows.push(['生存模式', '坚持 ' + KeyFlow.Wpm.formatTime(result.elapsedMs) + ' · 错误 ' + result.survivalErrors + '/3']);
    }
    var badgeHtml = '';
    if (extra.badges && extra.badges.length) {
      badgeHtml = '<div class="result-badges"><strong>新解锁徽章：</strong>' + extra.badges.map(function (b) {
        return '<span class="badge-chip">' + icon(b.icon, 16) + esc(b.name) + '</span>';
      }).join('') + '</div>';
    }
    var extraHtml = '';
    if (extra.record) extraHtml += '<p class="result-flash">' + esc(extra.record) + '</p>';
    if (extra.lessonSummary) extraHtml += '<p class="result-flash">' + esc(extra.lessonSummary) + '</p>';
    if (extra.adaptiveReason) extraHtml += '<p class="hint">' + esc(extra.adaptiveReason) + '</p>';

    openModal({
      title: zh ? '中文练习结算' : '本局结算',
      wide: true,
      bodyHtml: '<div class="result-grid">' + rows.map(function (r) {
        return '<div class="result-item"><span class="result-label">' + esc(r[0]) + '</span><span class="result-value">' + esc(r[1]) + '</span></div>';
      }).join('') + '</div>' +
        '<p class="result-suggest">' + icon('target', 16) + esc(extra.suggestion || buildSuggestion(result)) + '</p>' +
        badgeHtml + extraHtml +
        (zh ? '<p class="hint">中文练习不计入 English WPM；中文速度以汉字/分钟显示。</p>' : ''),
      actions: [
        { label: '导出成绩单 PNG', cls: '', onClick: function () { doExport(result, extra); } },
        { label: '再来一局', cls: 'btn-primary', onClick: function () { KeyFlow.Core.restartCurrent(); } },
        { label: '关闭', cls: '' }
      ]
    });
    announce(zh ? ('中文练习结算：' + result.hanziPerMinute + ' 汉字每分钟，准确率 ' + result.accuracy.toFixed(1) + '%')
      : ('本局结算：' + result.wpm + ' WPM，准确率 ' + result.accuracy.toFixed(1) + '%'));
  }

  function doExport(result, extra) {
    var res = KeyFlow.Export.download(result, extra || {});
    if (res.mode === 'download') { toast(res.message); return; }
    if (res.mode === 'preview' && res.canvas) {
      var url = res.canvas.toDataURL('image/png');
      openModal({
        title: '成绩单预览（右键图片可另存为）', wide: true,
        bodyHtml: '<p class="hint">' + esc(res.message) + '</p><img class="preview-img" alt="KeyFlow 成绩单" src="' + url + '">',
        actions: [{ label: '关闭', cls: '' }]
      });
      return;
    }
    toast(res.message || '导出失败');
  }

  // 中文素材的署名信息（影之风 仅为小说作者；App 作者为 xiaole1173）
  function novelMeta() {
    var m = (KeyFlow.NOVEL && KeyFlow.NOVEL.meta) || {};
    return { title: m.title || '《器魂？抱歉，我觉醒的是无限兵器！》', author: m.author || '影之风' };
  }

  // ---------- 关于 WPM 面板 ----------
  function showAboutWpm() {
    openModal({
      title: '关于 WPM 与计算口径',
      wide: true,
      bodyHtml: '' +
        '<div class="about-block"><h3>英文 WPM 公式</h3>' +
        '<p class="formula">WPM = (正确输入的英文字符数 ÷ 5) ÷ 已用时间（分钟）</p>' +
        '<p>示例：150 个正确输入的字符在 60 秒内完成 → (150 ÷ 5) ÷ 1 = <strong>30 WPM</strong>。</p></div>' +
        '<div class="about-block"><h3>空格与标点怎么算</h3>' +
        '<p>英文字母、空格、标点符号、数字，只要打对，每 1 个都算 1 个正确字符。也就是说，句号与空格并不是"免费"的，它们同样参与 WPM。</p></div>' +
        '<div class="about-block"><h3>为什么回退修正不会提高 WPM</h3>' +
        '<p>每个目标位置只有一次判定机会：第一次打对就永久记为正确，第一次打错就永久记为错误。' +
        '回退只移动光标并计入回退次数，不会改写已经判定的结果，所以靠打错再改回来不会让 WPM 变高。' +
        '准确率 = 正确第一次击键数 ÷ 总击键数，乱打再回退只会拉低它。</p></div>' +
        '<div class="about-block"><h3>计时口径</h3>' +
        '<p>从第一次按键开始计时；暂停、切走标签页、窗口失焦期间都不计时。计时使用 performance.now() 单调时钟，长时间运行不漂移。</p></div>' +
        '<div class="about-block"><h3>其它指标</h3>' +
        '<p>总击键数、错误击键数、回退次数、修正次数只用于准确率与反馈，不直接计入 WPM。' +
        '字符/分钟（CPM）= 正确字符数 ÷ 已用分钟，是补充指标。</p></div>' +
        '<div class="about-block"><h3>与其它工具的口径差异</h3>' +
        '<p>不同打字工具对错误、回退、标点的处理各不相同，得出的 WPM 不可直接横向比较。本 App 的口径以上述规则为准。</p></div>' +
        '<div class="about-block"><h3>中文练习为什么没有 WPM</h3>' +
        '<p>中文通过输入法上屏，字符与词的关系和英文完全不同，把中文字符数换算成 WPM 会得出没有意义的大数字。' +
        '因此中文练习只报「汉字/分钟」与「准确率」，绝不进入英文 WPM 统计。</p></div>' +
        '<div class="about-block"><h3>作者与素材署名</h3>' +
        '<p>KeyFlow 键流 · 英文打字训练 Web App，作者 <strong>xiaole1173</strong>（<a href="https://github.com/xiaole1173" target="_blank" rel="noopener noreferrer">GitHub</a>）。© 2026 xiaole1173，保留所有权利。</p>' +
        '<p>中文练习素材：' + esc(novelMeta().title) + ' © 2026 ' + esc(novelMeta().author) + '（原创中文小说，经作者许可随本项目展示，保留署名）。</p></div>',
      actions: [{ label: '知道了', cls: 'btn-primary' }]
    });
  }

  // ---------- 标签页 ----------
  function switchTab(name) {
    qa('.tab').forEach(function (t) { t.classList.toggle('is-active', t.getAttribute('data-tab') === name); });
    qa('.tab-panel').forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-panel') === name); });
    renderPanel(name);
  }

  function renderPanel(name) {
    if (name === 'practice') refreshPracticePanel();
    else if (name === 'stats') renderStatsPanel();
    else if (name === 'weak') renderWeakPanel();
    else if (name === 'badges') renderBadgesPanel();
    else if (name === 'story') renderStoryPanel();
  }

  function renderAllPanels() {
    var active = q('.tab.is-active');
    renderPanel(active ? active.getAttribute('data-tab') : 'practice');
    var p = KeyFlow.Gamify.profile();
    setText(refs.levelIndicator, 'Lv.' + p.level + ' · ' + p.xp + ' XP · 徽章 ' + p.badges.length + '/' + KeyFlow.Gamify.BADGES.length);
  }

  // ---------- 模式与状态 ----------
  function setModeUi(mode) {
    if (refs.modeEn) {
      refs.modeEn.classList.toggle('is-active', mode === 'en');
      refs.modeEn.setAttribute('aria-selected', String(mode === 'en'));
    }
    if (refs.modeZh) {
      refs.modeZh.classList.toggle('is-active', mode === 'zh');
      refs.modeZh.setAttribute('aria-selected', String(mode === 'zh'));
    }
    if (refs.zhNotice) refs.zhNotice.hidden = mode !== 'zh';
    if (refs.imeInput) refs.imeInput.hidden = mode !== 'zh';
    if (refs.textView) refs.textView.classList.toggle('is-zh', mode === 'zh');
  }

  var STATUS_TEXT = {
    idle: '按任意字符键开始，或点击「开始」',
    running: '进行中 —— 按 Esc 可暂停',
    paused: '已暂停 —— 按 Esc 或点击「继续」恢复计时',
    finished: '本局已结束 —— 点击「重开」再练一次'
  };
  function setStatusUi(status, session) {
    var text = STATUS_TEXT[status] || '';
    if (status === 'idle' && session && session.mode === 'zh') text = '把光标放在练习区，用中文输入法开始输入';
    setText(refs.statusBanner, text);
    if (refs.statusBanner) refs.statusBanner.setAttribute('data-status', status);
    if (refs.btnPause) setText(refs.btnPause, status === 'paused' ? '继续' : '暂停');
  }

  // ---------- 初始化 ----------
  var inited = false;
  function init() {
    if (inited) return;
    inited = true;
    cacheRefs();
    applyTheme();
    buildKeyboard();
    setModeUi(KeyFlow.Engine.session.mode);
    setStatusUi('idle', KeyFlow.Engine.session);

    if (refs.storageWarning && !KeyFlow.Storage.isAvailable()) refs.storageWarning.hidden = false;

    // 顶栏按钮
    bindClick('btnAbout', showAboutWpm);
    bindClick('btnTheme', function () {
      var s = KeyFlow.Engine.settings();
      KeyFlow.Engine.saveSettings({ theme: s.theme === 'light' ? 'dark' : 'light' });
      applyTheme();
    });
    bindClick('btnSound', function () {
      var s = KeyFlow.Engine.settings();
      KeyFlow.Engine.saveSettings({ sound: !s.sound });
      applyTheme();
      toast(!s.sound ? '音效已开启' : '音效已静音');
    });
    bindClick('btnKeyboardShow', function () {
      var s = KeyFlow.Engine.settings();
      KeyFlow.Engine.saveSettings({ virtualKeyboard: !s.virtualKeyboard });
      applyTheme();
    });
    if (refs.modeEn) refs.modeEn.addEventListener('click', function () { KeyFlow.Core.setMode('en'); });
    if (refs.modeZh) refs.modeZh.addEventListener('click', function () { KeyFlow.Core.setMode('zh'); });
    if (refs.fingerHints) refs.fingerHints.addEventListener('change', function () {
      KeyFlow.Engine.saveSettings({ showFingerHints: refs.fingerHints.checked });
      document.body.classList.toggle('hide-finger-hints', !refs.fingerHints.checked);
    });
    document.body.classList.toggle('hide-finger-hints', !KeyFlow.Engine.settings().showFingerHints);

    bindClick('btnStart', function () { KeyFlow.Core.startOrResume(); });
    bindClick('btnPause', function () { KeyFlow.Core.togglePause(); });
    bindClick('btnRestart', function () { KeyFlow.Core.restartCurrent(); });
    bindClick('btnFinish', function () { KeyFlow.Engine.finish('manual'); });
    bindClick('btnClear', function () {
      confirmDialog({
        title: '清空全部数据', confirmLabel: '全部清空',
        message: '这会删除设置、英文成绩、中文成绩、徽章与等级、课程与故事进度、弱点与错题本等全部本地数据，且不可恢复。确定继续吗？',
        onConfirm: function () {
          KeyFlow.Storage.clearAll();
          applyTheme();
          KeyFlow.Core.setMode('en', true);
          renderAllPanels();
          toast('全部本地数据已清空');
        }
      });
    });
    qa('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.getAttribute('data-tab')); });
    });
    if (refs.textView) {
      refs.textView.addEventListener('click', function () {
        if (KeyFlow.Engine.session.mode === 'zh') KeyFlow.Engine.focusChineseInput();
      });
    }

    // 引擎事件 -> 界面反馈
    KeyFlow.bus.on('session:load', function (session) {
      if (refs.practiceTitle) setText(refs.practiceTitle, session.title || '练习');
      if (refs.practiceSub) setText(refs.practiceSub, session.sub || '');
      buildText(session);
      paintText(session);
      renderMetrics(session);
      if (KeyFlow.Storage.isAvailable() === false && refs.storageWarning) refs.storageWarning.hidden = false;
    });
    KeyFlow.bus.on('session:status', function (payload) {
      setStatusUi(payload.status, KeyFlow.Engine.session);
    });
    KeyFlow.bus.on('key:correct', function (p) {
      if (KeyFlow.Engine.settings().sound) Sound.key();
      var ch = p.char || ' ';
      var k = ch === ' ' ? 'space' : (ch.length === 1 && /[A-Z]/.test(ch) ? ch.toLowerCase() : ch);
      flashKey(k, 'is-down');
      if (p.char === ' ') flashKey('space', 'is-down');
    });
    KeyFlow.bus.on('key:wrong', function (p) {
      if (KeyFlow.Engine.settings().sound) Sound.error();
      var ch = p.typed || '';
      var k = ch === ' ' ? 'space' : ch;
      flashKey(k, 'is-wrong');
      if (!UI.reducedMotion() && refs.textView) {
        refs.textView.classList.remove('shake');
        void refs.textView.offsetWidth;
        refs.textView.classList.add('shake');
      }
    });
    KeyFlow.bus.on('combo:milestone', function (p) {
      if (KeyFlow.Engine.settings().sound) Sound.milestone(p.count);
      toast('连击 ' + p.count + '！倍率 ×' + p.multiplier, 'good');
      announce('连击达到 ' + p.count);
      UI.pulseCombo();
    });
    KeyFlow.bus.on('session:finish', function (result) {
      if (KeyFlow.Engine.settings().sound) Sound.finish();
    });
    KeyFlow.bus.on('notice', function (p) { toast(p.text, 'warn'); });
    KeyFlow.bus.on('survival:error', function (p) { toast('生存模式错误 ' + p.errors + '/' + p.max, 'warn'); });
    KeyFlow.bus.on('zh:composition', function (p) {
      var el = refs.imeInput;
      if (!el) return;
      el.classList.toggle('is-composing', !!p.composing);
    });

    renderAllPanels();
  }

  UI.init = init;
  UI.toast = toast;
  UI.announce = announce;
  UI.openModal = openModal;
  UI.confirmDialog = confirmDialog;
  UI.applyTheme = applyTheme;
  UI.refreshPracticePanel = refreshPracticePanel;
  UI.renderAllPanels = renderAllPanels;
  UI.renderPanel = renderPanel;
  UI.switchTab = switchTab;
  UI.setModeUi = setModeUi;
  UI.setStatusUi = setStatusUi;
  UI.showResult = showResult;
  UI.showAboutWpm = showAboutWpm;
  UI.buildSuggestion = buildSuggestion;
  UI.doExport = doExport;
  UI.lessonProgress = lessonProgress;
  UI.setZhChapter = function (i) {
    KeyFlow.Chinese.loadParagraph(i, null, null);
    refreshPracticePanel();
    KeyFlow.Core.startZh(i);
  };
  UI.pulseCombo = function () {
    if (!refs.comboBadge || UI.reducedMotion()) return;
    refs.comboBadge.classList.remove('pulse');
    void refs.comboBadge.offsetWidth;
    refs.comboBadge.classList.add('pulse');
  };
  UI.STATUS_TEXT = STATUS_TEXT;


  UI.$ = $;
  UI.esc = esc;
  UI.q = q;
  UI.qa = qa;
  UI.icon = icon;
  UI.Sound = Sound;
  UI.refs = refs;
  UI.buildText = buildText;
  UI.paintText = paintText;
  UI.buildKeyboard = buildKeyboard;
  UI.renderMetrics = renderMetrics;
  UI.highlightKey = highlightKey;
  UI.flashKey = flashKey;
  UI.fingerOf = fingerOf;
  UI.reducedMotion = reducedMotion;
  UI.FINGERS = FINGERS;
  UI.ICONS = ICONS;
  UI.TICK = TICK;
  KeyFlow.UI = UI;
})(window);
