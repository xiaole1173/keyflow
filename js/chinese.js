/* KeyFlow · chinese.js
 * 职责：中文练习模块（完全独立于英文 WPM 体系）。
 *
 * 合规红线（提示词第七节）：
 *   - 中文练习的唯一指标是「汉字/分钟」与「准确率」；本模块的界面文字、图表、
 *     导出图片、README 中都不出现 WPM / words per minute。
 *   - 中文成绩写入 keyflow.v1.zh.history，与英文 keyflow.v1.en.history 分库。
 *   - 中文弱点统计写入 keyflow.v1.zh.weakness，与英文弱点库分开。
 *
 * 计数口径（与英文不同，必须如实实现）：
 *   汉字/分钟 = 正确输入并确认的汉字数 ÷ 已用分钟
 *   准确率    = 正确汉字数 ÷ 已确认的汉字总数
 *   输入跟踪用 compositionstart / compositionupdate / compositionend，
 *   在 compositionend 时拿最终上屏文本与目标文本比对，而不是逐 keydown 判断。
 *
 * 素材：window.KeyFlow.NOVEL（由 js/novel-data.js 内联提供，零网络请求）。
 *   结构：{ meta, chapters:[ { index, title, chunks:[ { index, paragraphs:[ { p, segments } ] } ] } ] }
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};
  var S = null;
  function store() { if (!S) S = KeyFlow.Storage; return S; }

  var ZH_WEAK_KEY = 'zh.weakness';   // -> keyflow.v1.zh.weakness

  var DEFAULT_STORY = {
    unlocked: 1,            // 已解锁到第几章（1 起）
    completedParas: {},     // { "章节序号": 已完成段数 }
    perChapter: {},         // { "章节序号": { hanzi, bestHpm, accuracy, elapsedMs } }
    best: null              // { hanziPerMin, accuracy, chapterTitle, date }
  };

  var state = {
    ready: false,
    chapterIndex: 0,     // 0 起的章节下标
    chunkIndex: 0,
    paraIndex: 0,        // 段落在全书中的下标（用于进度显示）
    paraInChunk: 0,
    composing: false,
    composingText: '',
    skipNextInput: null,
    skipNextInputAt: 0,      // 设置 skipNextInput 的时刻；只有紧随其后的那次 input 才作废
    // 最近一次 IME 合成活动的时间戳（ms）。用于兜住「compositionstart 迟到」
    // 或输入法只发 input(isComposing) 的窗口期，避免拼音字母被当成上屏文本判分。
    lastComposingAt: 0,
    composingGraceMs: 600,
    // 当前练习目标
    para: null,
    text: '',
    chars: [],
    states: [],
    cursor: 0,
    lines: [],
    stats: { confirmed: 0, correctHanzi: 0, wrong: 0, backspaces: 0, corrections: 0 },
    startedAt: null
  };

  function data() { return global.KeyFlow && KeyFlow.NOVEL ? KeyFlow.NOVEL : null; }
  function chapters() { var d = data(); return d && d.chapters ? d.chapters : []; }
  function chapterAt(i) { var c = chapters(); return c[i] || null; }

  function story() {
    var st = store().read(store().KEYS.storyProgress, DEFAULT_STORY);
    if (!st || typeof st !== 'object') st = store().clone(DEFAULT_STORY);
    if (typeof st.unlocked !== 'number') st.unlocked = 1;
    if (!st.completedParas) st.completedParas = {};
    if (!st.perChapter) st.perChapter = {};
    return st;
  }
  function saveStory(st) { store().write(store().KEYS.storyProgress, st); }

  function isChapterUnlocked(i, st) {
    st = st || story();
    return i < st.unlocked;
  }

  /** 展开某一章为「按段落」的练习序列（含所属 chunk 下标） */
  function flatten(chapterIndex) {
    var ch = chapterAt(chapterIndex);
    if (!ch) return [];
    var out = [];
    for (var ci = 0; ci < ch.chunks.length; ci++) {
      var chunk = ch.chunks[ci];
      for (var pi = 0; pi < chunk.paragraphs.length; pi++) {
        out.push({ chunkIndex: ci, chunkNumber: chunk.index, paraIndex: pi, para: chunk.paragraphs[pi] });
      }
    }
    return out;
  }

  function totalParas(chapterIndex) { return flatten(chapterIndex).length; }

  function completedCount(chapterIndex, st) {
    st = st || story();
    return st.completedParas[String(chapterIndex)] || 0;
  }

  /** 中文弱点统计（与英文分库） */
  function weakness() {
    var w = store().read(ZH_WEAK_KEY, { chars: {}, total: 0 });
    if (!w || typeof w !== 'object') w = { chars: {}, total: 0 };
    if (!w.chars) w.chars = {};
    return w;
  }
  function recordWeakness(target, correct) {
    var w = weakness();
    var key = target;
    if (!w.chars[key]) w.chars[key] = { ok: 0, bad: 0 };
    if (correct) w.chars[key].ok += 1; else w.chars[key].bad += 1;
    w.total += 1;
    store().write(ZH_WEAK_KEY, w);
  }
  function weaknessTop(n) {
    var w = weakness();
    var rows = [];
    for (var k in w.chars) {
      if (!Object.prototype.hasOwnProperty.call(w.chars, k)) continue;
      var rec = w.chars[k];
      var total = rec.ok + rec.bad;
      if (total < 1) continue;
      rows.push({ char: k, ok: rec.ok, bad: rec.bad, total: total, rate: (rec.ok / total) * 100 });
    }
    rows.sort(function (a, b) { return a.rate - b.rate; });
    return rows.slice(0, n || 8);
  }

  function resetWeakness() { store().remove(ZH_WEAK_KEY); }

  /** 由段落对象构建练习目标（用 segments 作显示行，整段 p 作判定文本） */
  function buildTarget(para) {
    var text = para.p || '';
    var chars = text.split('');
    var lines = [];
    var idx = 0;
    var segs = para.segments && para.segments.length ? para.segments : [text];
    for (var i = 0; i < segs.length; i++) {
      lines.push({ text: segs[i], startIndex: idx });
      idx += segs[i].length;
    }
    // 若 segments 拼接与原文长度不一致，退化为整段一行，保证判定与显示索引一致
    if (idx !== chars.length) lines = [{ text: text, startIndex: 0 }];
    return { text: text, chars: chars, lines: lines, states: new Array(chars.length) };
  }

  function fillStates(n, val) {
    var a = new Array(n);
    for (var i = 0; i < n; i++) a[i] = val || 'pending';
    return a;
  }

  /** 载入某章某段；不传参数则载入该章第一个未完成段 */
  function loadParagraph(chapterIndex, chunkIndex, paraIndex) {
    var list = flatten(chapterIndex);
    if (!list.length) return null;
    var pick = null, i;
    if (chunkIndex !== undefined && chunkIndex !== null && paraIndex !== undefined && paraIndex !== null) {
      for (i = 0; i < list.length; i++) {
        if (list[i].chunkIndex === chunkIndex && list[i].paraIndex === paraIndex) { pick = list[i]; break; }
      }
    }
    if (!pick) {
      for (i = 0; i < list.length; i++) {
        if (!isParagraphDone(chapterIndex, list[i])) { pick = list[i]; break; }
      }
      if (!pick) pick = list[0];
    }
    var target = buildTarget(pick.para);
    state.chapterIndex = chapterIndex;
    state.chunkIndex = pick.chunkIndex;
    state.paraIndex = pick.paraIndex;
    state.paraInChunk = pick.chunkNumber;
    state.para = pick.para;
    state.text = target.text;
    state.chars = target.chars;
    state.states = fillStates(target.chars.length);
    state.lines = target.lines;
    state.cursor = 0;
    state.composing = false;
    state.composingText = '';
    state.skipNextInput = null;
    state.stats = { confirmed: 0, correctHanzi: 0, wrong: 0, backspaces: 0, corrections: 0 };
    state.startedAt = null;
    return { text: state.text, lines: state.lines, chars: state.chars, states: state.states, cursor: 0 };
  }

  function isParagraphDone(chapterIndex, item) {
    var ch = chapterAt(chapterIndex);
    if (!ch) return false;
    var before = 0, totalBefore = 0;
    for (var ci = 0; ci < ch.chunks.length; ci++) {
      for (var pi = 0; pi < ch.chunks[ci].paragraphs.length; pi++) {
        if (ci === item.chunkIndex && pi === item.paraIndex) {
          var done = completedCount(chapterIndex);
          return totalBefore < done;
        }
        totalBefore++;
      }
    }
    return false;
  }

  function isCJK(ch) {
    if (!ch) return false;
    var code = ch.charCodeAt(0);
    return (code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3400 && code <= 0x4DBF);
  }

  function now() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
  }

  /** 记录一次 IME 合成活动（compositionstart / compositionupdate / compositionend / isComposing 的 input） */
  function noteComposingActivity() {
    state.lastComposingAt = now();
  }

  /** 是否处于「刚发生过合成活动」的宽限窗口内 */
  function recentComposingActivity() {
    if (!state.lastComposingAt) return false;
    return (now() - state.lastComposingAt) <= state.composingGraceMs;
  }

  /**
   * 取用并清除「compositionend 之后紧随的那一次重复 input」标记。
   * 带时间窗：若输入法在 compositionend 后并不补发 input，标记不得残留到下一次
   * 真实输入，否则会把用户下一次输入整段吞掉。
   */
  function consumeSkipNextInput() {
    if (state.skipNextInput === null) return false;
    var fresh = (now() - state.skipNextInputAt) <= state.composingGraceMs;
    state.skipNextInput = null;
    state.skipNextInputAt = 0;
    return fresh;
  }

  /**
   * 处理 IME 上屏文本：逐字符与目标文本比对。
   * 与英文的关键差异：不做「首次按键定终局」的击键判定，而是以上屏文本为准；
   * 错误同样记录弱点库，但中文指标只统计汉字。
   */
  function handleText(text) {
    if (!text) return { correct: 0, wrong: 0, finished: false };
    var correct = 0, wrong = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (state.cursor >= state.chars.length) break;
      var targetChar = state.chars[state.cursor];
      if (ch === targetChar) {
        state.states[state.cursor] = 'correct';
        state.stats.correctHanzi += isCJK(targetChar) ? 1 : 0;
        correct++;
        state.cursor++;
      } else {
        state.states[state.cursor] = 'wrong';
        state.stats.wrong += 1;
        wrong++;
        state.cursor++;
      }
      state.stats.confirmed += 1;
      recordWeakness(targetChar, ch === targetChar);
    }
    var finished = state.cursor >= state.chars.length;
    return { correct: correct, wrong: wrong, finished: finished };
  }

  function backspace() {
    if (state.cursor <= 0) return;
    state.cursor -= 1;
    state.stats.backspaces += 1;
    // 回退不改变已确认的判定结果；若该位置原本打错而这次重新打对，记为「修正」
    if (state.states[state.cursor] === 'wrong') state.pendingCorrection = state.cursor;
  }

  function accuracy() {
    var total = state.stats.correctHanzi + state.stats.wrong;
    if (!total) return 100;
    return (state.stats.correctHanzi / total) * 100;
  }

  /** 中文结论：汉字/分钟 + 准确率（绝不换算为 WPM） */
  function metrics(elapsedMs) {
    return {
      mode: 'zh',
      hanziPerMinute: KeyFlow.Wpm.hanziPerMinute(state.stats.correctHanzi, elapsedMs),
      accuracy: accuracy(),
      correctHanzi: state.stats.correctHanzi,
      wrong: state.stats.wrong,
      confirmed: state.stats.confirmed,
      backspaces: state.stats.backspaces,
      elapsedMs: elapsedMs || 0,
      cursor: state.cursor,
      total: state.chars.length
    };
  }

  /** 完成一段：写进度、解锁下一章、写中文成绩历史 */
  function completeParagraph(result) {
    var st = story();
    var key = String(state.chapterIndex);
    var ch = chapterAt(state.chapterIndex);
    st.completedParas[key] = (st.completedParas[key] || 0) + 1;
    var pc = st.perChapter[key] || { hanzi: 0, bestHpm: 0, accuracy: 100, elapsedMs: 0 };
    pc.hanzi += result.correctHanzi;
    pc.elapsedMs += result.elapsedMs;
    if (result.hanziPerMinute > pc.bestHpm) pc.bestHpm = result.hanziPerMinute;
    pc.accuracy = result.accuracy;
    st.perChapter[key] = pc;

    var done = st.completedParas[key];
    var total = ch ? totalParas(state.chapterIndex) : 0;
    var chapterFinished = done >= total;
    if (chapterFinished && st.unlocked < state.chapterIndex + 2) {
      st.unlocked = Math.min(chapters().length, state.chapterIndex + 2);
    }
    if (!st.best || result.hanziPerMinute > st.best.hanziPerMinute) {
      st.best = {
        hanziPerMinute: result.hanziPerMinute,
        accuracy: result.accuracy,
        chapterTitle: ch ? ch.title : '',
        date: new Date().toISOString()
      };
    }
    saveStory(st);

    // 中文成绩历史（独立于英文）
    var hist = store().read(store().KEYS.zhHistory, []);
    if (!Array.isArray(hist)) hist = [];
    hist.push({
      date: new Date().toISOString(),
      chapter: ch ? ch.title : '',
      chapterIndex: state.chapterIndex,
      hanziPerMinute: result.hanziPerMinute,
      accuracy: Math.round(result.accuracy * 10) / 10,
      correctHanzi: result.correctHanzi,
      wrong: result.wrong,
      elapsedMs: result.elapsedMs
    });
    if (hist.length > 200) hist = hist.slice(hist.length - 200);
    store().write(store().KEYS.zhHistory, hist);

    return { chapterFinished: chapterFinished, done: done, total: total };
  }

  function history() {
    var h = store().read(store().KEYS.zhHistory, []);
    return Array.isArray(h) ? h : [];
  }

  function resetProgress() {
    store().write(store().KEYS.storyProgress, store().clone(DEFAULT_STORY));
  }

  KeyFlow.Chinese = {
    state: state,
    chapters: chapters,
    chapterAt: chapterAt,
    flatten: flatten,
    totalParas: totalParas,
    completedCount: completedCount,
    story: story,
    saveStory: saveStory,
    isChapterUnlocked: isChapterUnlocked,
    loadParagraph: loadParagraph,
    buildTarget: buildTarget,
    handleText: handleText,
    noteComposingActivity: noteComposingActivity,
    now: now,
    recentComposingActivity: recentComposingActivity,
    consumeSkipNextInput: consumeSkipNextInput,
    backspace: backspace,
    metrics: metrics,
    accuracy: accuracy,
    completeParagraph: completeParagraph,
    history: history,
    weakness: weakness,
    weaknessTop: weaknessTop,
    resetWeakness: resetWeakness,
    resetProgress: resetProgress,
    isCJK: isCJK,
    DEFAULT_STORY: DEFAULT_STORY,
    WEAK_KEY: ZH_WEAK_KEY
  };
})(window);
