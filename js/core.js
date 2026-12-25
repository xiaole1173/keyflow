/* KeyFlow · core.js
 * 职责：全局状态、初始化、模式路由（English / 中文）、单一 requestAnimationFrame 循环、
 *       会话装载与结算（成绩历史 / 自适应 / 经验值徽章 / 课程与故事进度）、全局快捷键。
 *
 * 中英隔离：两种模式各自装载、各自结算、各自存储；中文结果永远不进入英文 WPM 统计。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};
  var Core = {};

  var rafId = null;
  var dirty = true;
  var lastMetricsAt = 0;
  var lastBeatAt = 0;
  var beatIndex = 0;
  var booted = false;

  function S() { return KeyFlow.Storage; }
  function E() { return KeyFlow.Engine; }
  function U() { return KeyFlow.UI; }
  function L() { return KeyFlow.Lessons; }

  function settings() {
    var s = E().settings();
    return s;
  }

  // ---------- 装载英文练习 ----------
  function specToSession(spec) {
    var seed = spec.seed || Math.floor(Math.random() * 1e9);
    var type = spec.type || 'lesson';
    if (type === 'lesson') {
      var l = L().buildLesson(spec.lessonId || 'L01', seed);
      return {
        mode: 'en', type: 'lesson', title: '课程 ' + l.id + ' · ' + l.title,
        sub: '学什么：' + l.learn,
        meta: { lessonId: l.id, keys: l.keys, learn: l.learn, why: l.why },
        text: l.text
      };
    }
    if (type === 'words') {
      var w = L().buildWords(spec.groupIndex || 0, 24, seed);
      return { mode: 'en', type: 'words', title: '高频词与词组 · ' + w.group, sub: '按词表分组练习：' + w.group, meta: {}, text: w.text };
    }
    if (type === 'sentence') {
      var s2 = L().buildSentence(spec.tierIndex || 0, seed);
      return { mode: 'en', type: 'sentence', title: '整句与长文 · ' + s2.tier, sub: '整句练习（含完整标点与空格）', meta: {}, text: s2.text };
    }
    if (type === 'paragraph') {
      var p = L().buildParagraph(seed);
      return { mode: 'en', type: 'paragraph', title: '长文段落', sub: '原生长段落（含完整标点）', meta: {}, text: p.text };
    }
    if (type === 'rhythm') {
      var r = L().buildRhythm(seed);
      return {
        mode: 'en', type: 'rhythm', title: '节奏训练 · ' + (spec.bpm || 80) + ' BPM',
        sub: '跟着节拍敲击：先求准，再求快；击键落在节拍 ±120ms 内记为达成',
        meta: {}, text: r.text, rhythm: { enabled: true, bpm: spec.bpm || 80 }
      };
    }
    if (type === 'weakness') {
      var d = L().buildWeaknessDrill(spec.keys, spec.pairs, seed);
      return { mode: 'en', type: 'weakness', title: '弱点针对练习', sub: d.description, meta: {}, text: d.text };
    }
    if (type === 'mistake') {
      var m = L().buildMistakeDrill(spec.words, seed);
      return { mode: 'en', type: 'mistake', title: '错题本重练', sub: '只练打错过的单词', meta: {}, text: m.text };
    }
    if (type === 'custom') {
      var text = (spec.text || '').replace(/\s+/g, ' ').trim();
      if (!text) { U().toast('没有可用的自定义文本'); return null; }
      var texts = S().read(S().KEYS.customTexts, []);
      if (!Array.isArray(texts)) texts = [];
      if (texts.indexOf(text) === -1) {
        texts.push(text);
        if (texts.length > 20) texts = texts.slice(texts.length - 20);
        S().write(S().KEYS.customTexts, texts);
      }
      return { mode: 'en', type: 'custom', title: '自定义文本', sub: '共 ' + text.length + ' 个字符（已保存在本地）', meta: {}, text: text };
    }
    if (type === 'survival') {
      return {
        mode: 'en', type: 'survival', title: '生存模式', sub: '累计 3 次错误即结束；每 15 秒提速一档',
        meta: {}, text: buildSurvivalText(), survival: { enabled: true }
      };
    }
    return null;
  }

  /** 生存模式长文本：一次性生成足够长的题源，避免中途拼接造成索引错乱 */
  function buildSurvivalText() {
    var pool = L().ALL_WORDS;
    var RngCtor = L().Rng;   // 注意：new L().Rng(x) 会被解析成 (new L()).Rng(x)，必须先把构造函数取出来
    var rng = new RngCtor(Math.floor(Math.random() * 1e9));
    var out = [];
    var len = 0;
    while (len < 2600) {
      var w = rng.pick(pool);
      out.push(w);
      len += w.length + 1;
    }
    return out.join(' ');
  }

  function startSpec(spec) {
    var session = specToSession(spec);
    if (!session) return;
    var payload = {
      mode: session.mode, type: session.type, title: session.title, sub: session.sub, meta: session.meta,
      text: session.text, rhythm: session.rhythm, survival: session.survival
    };
    E().load(payload);
    E().start();
    Core.focusPractice();
    dirty = true;
  }

  function startAuto() {
    var lv = KeyFlow.Adaptive.get().level;
    var next = L().buildForLevel(lv);
    if (next.kind === 'lesson') startSpec({ type: 'lesson', lessonId: next.lessonId });
    else if (next.kind === 'words') startSpec({ type: 'words', groupIndex: next.groupIndex });
    else startSpec({ type: 'sentence', tierIndex: next.tierIndex });
    U().toast('已按当前难度（' + KeyFlow.Adaptive.levelInfo(lv).name + '）生成练习');
  }

  function startSurvival() {
    startSpec({ type: 'survival' });
    U().toast('生存模式：累计 3 次错误即结束，每 15 秒提速一档');
  }

  // ---------- 装载中文练习 ----------
  function startZh(chapterIndex) {
    var chapters = KeyFlow.Chinese.chapters();
    if (!chapters.length) { U().toast('未找到中文素材（js/novel-data.js）'); return; }
    var idx = Math.max(0, Math.min(chapters.length - 1, chapterIndex === undefined ? KeyFlow.Chinese.state.chapterIndex : chapterIndex));
    if (!KeyFlow.Chinese.isChapterUnlocked(idx)) { U().toast('该章尚未解锁：先完成上一章'); return; }
    var t = KeyFlow.Chinese.loadParagraph(idx, null, null);
    if (!t) { U().toast('这一章没有可练习的段落'); return; }
    var st = KeyFlow.Chinese.story();
    var done = KeyFlow.Chinese.completedCount(idx, st);
    var total = KeyFlow.Chinese.totalParas(idx);
    E().load({
      mode: 'zh', type: 'chinese', title: chapters[idx].title,
      sub: '第 ' + (idx + 1) + ' 章 · 进度 ' + done + ' / ' + total + ' 段 · 本段 ' + t.text.length + ' 字',
      text: t.text, lines: t.lines
    });
    E().syncChinese();
    dirty = true;
    Core.focusPractice();
    U().refreshPracticePanel();
  }

  function nextZhParagraph() {
    var idx = KeyFlow.Chinese.state.chapterIndex;
    var t = KeyFlow.Chinese.loadParagraph(idx, null, null);
    if (t) {
      var st = KeyFlow.Chinese.story();
      var done = KeyFlow.Chinese.completedCount(idx, st);
      var total = KeyFlow.Chinese.totalParas(idx);
      var chapters = KeyFlow.Chinese.chapters();
      E().load({
        mode: 'zh', type: 'chinese', title: chapters[idx] ? chapters[idx].title : '',
        sub: '第 ' + (idx + 1) + ' 章 · 进度 ' + done + ' / ' + total + ' 段 · 本段 ' + t.text.length + ' 字',
        text: t.text, lines: t.lines
      });
      E().syncChinese();
      dirty = true;
      Core.focusPractice();
      E().start();
    }
  }

  function focusPractice() {
    var s = E().session;
    if (s.mode === 'zh') {
      E().focusChineseInput();
    } else if (U().refs && U().refs.textView) {
      try { U().refs.textView.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    }
  }

  // ---------- 模式路由 ----------
  function setMode(mode, silent) {
    var s = E().session;
    if (mode !== 'zh') mode = 'en';
    if (s.status === 'running') E().pause('mode-switch');
    s.mode = mode;
    var st = settings();
    st.mode = mode;
    S().write(S().KEYS.settings, st);
    U().setModeUi(mode);
    if (mode === 'zh') {
      startZh(KeyFlow.Chinese.state.chapterIndex || 0);
    } else {
      var lv = KeyFlow.Adaptive.get().level;
      var next = L().buildForLevel(lv);
      if (next.kind === 'lesson') startSpec({ type: 'lesson', lessonId: next.lessonId });
      else if (next.kind === 'words') startSpec({ type: 'words', groupIndex: next.groupIndex });
      else startSpec({ type: 'sentence', tierIndex: next.tierIndex });
    }
    if (!silent) U().toast(mode === 'zh' ? '已切换到中文练习（指标：汉字/分钟）' : '已切换到 English（指标：WPM）');
    U().refreshPracticePanel();
    U().renderAllPanels();
  }

  // ---------- 会话控制 ----------
  function startOrResume() {
    var s = E().session;
    if (s.status === 'finished') { restartCurrent(); return; }
    if (s.status === 'paused') { E().resume(); focusPractice(); return; }
    if (s.status === 'idle') { E().start(); focusPractice(); return; }
  }

  function togglePause() {
    E().togglePause();
    if (E().session.status === 'running') focusPractice();
  }

  function restartCurrent() {
    var s = E().session;
    if (s.mode === 'zh') {
      nextZhParagraph();
      return;
    }
    if (s.type === 'survival') { startSpec({ type: 'survival' }); return; }
    E().restart();
    dirty = true;
    focusPractice();
  }

  // ---------- 课程进度 ----------
  function lessonProgress() {
    var p = S().read(S().KEYS.lessonProgress, { unlocked: 1, lessons: {}, completedCount: 0 });
    if (!p || typeof p !== 'object') p = { unlocked: 1, lessons: {}, completedCount: 0 };
    if (!p.lessons) p.lessons = {};
    if (typeof p.unlocked !== 'number') p.unlocked = 1;
    if (typeof p.completedCount !== 'number') p.completedCount = 0;
    return p;
  }

  function worstKeyOf(keyStats) {
    var worst = null;
    for (var k in keyStats) {
      if (!Object.prototype.hasOwnProperty.call(keyStats, k)) continue;
      var rec = keyStats[k];
      var total = rec.ok + rec.bad;
      if (total < 2 || rec.bad === 0) continue;
      var rate = rec.ok / total;
      if (!worst || rate < worst.rate) worst = { key: k, rate: rate, bad: rec.bad };
    }
    return worst ? worst.key : null;
  }

  function recordLesson(result) {
    if (result.type !== 'lesson' || !result.meta || !result.meta.lessonId) return null;
    var id = result.meta.lessonId;
    var p = lessonProgress();
    var rec = p.lessons[id] || { runs: 0, bestWpm: 0, completed: false, worstKey: null };
    rec.runs += 1;
    if (result.wpm > (rec.bestWpm || 0)) rec.bestWpm = result.wpm;
    rec.lastAccuracy = result.accuracy;
    var wk = worstKeyOf(result.keyStats || {});
    if (wk) rec.worstKey = wk;
    var completion = result.totalChars ? (result.cursor / result.totalChars) : 1;
    var grammar = '';
    var passed = completion >= 0.98 && result.accuracy >= 85;
    if (passed) {
      rec.completed = true;
      var idx = L().lessonIndex(id);
      if (idx + 1 < L().list.length && p.unlocked < idx + 2) {
        p.unlocked = idx + 2;
        grammar = '下一课 ' + L().list[idx + 1].id + '『' + L().list[idx + 1].title + '』已解锁。';
      } else if (idx + 1 >= L().list.length) {
        grammar = '全部 12 课已完成。';
      } else {
        grammar = '下一课此前已解锁。';
      }
    } else {
      grammar = '本局完成度 ' + Math.round(completion * 100) + '%、准确率 ' + result.accuracy.toFixed(1) +
        '%，未达到「完成整段且准确率 ≥ 85%」的解锁条件。';
    }
    p.lessons[id] = rec;
    var count = 0;
    for (var k in p.lessons) if (Object.prototype.hasOwnProperty.call(p.lessons, k) && p.lessons[k].completed) count += 1;
    p.completedCount = count;
    S().write(S().KEYS.lessonProgress, p);
    var keyInfo = wk ? ('本课最常打错的键：' + (wk === ' ' ? '空格' : wk) + '。') : '本课没有明显易错键。';
    // 本课新增键位的正确率：只统计本课 keys 里出现的字母
    var letters = String(L().getLesson(id).keys).match(/[a-zA-Z]/g) || [];
    var kok = 0, kbad = 0;
    for (var li = 0; li < letters.length; li++) {
      var kr = (result.keyStats || {})[letters[li].toLowerCase()];
      if (kr) { kok += kr.ok; kbad += kr.bad; }
    }
    var keyAccText = (kok + kbad) ? ('本课键位正确率 ' + ((kok / (kok + kbad)) * 100).toFixed(0) + '%（' + (kok + kbad) + ' 次采样），') : '';
    return '本课小结：' + keyAccText + '整段准确率 ' + result.accuracy.toFixed(1) + '%，' + keyInfo + ' ' + grammar;
  }

  // ---------- 结算 ----------
  function handleFinish(result) {
    var extra = { badges: [], suggestion: null, record: null, lessonSummary: null, adaptiveReason: null };
    var prof = KeyFlow.Gamify.profile();
    var bestBefore = prof.totals.bestWpm;

    if (result.mode === 'zh') {
      var chapResult = { chapterFinished: false, done: 0, total: 0 };
      if (result.correctHanzi > 0) chapResult = KeyFlow.Chinese.completeParagraph(result);
      var zhSettle = { xpGained: 0, level: prof.level, badges: [] };
      if (result.correctHanzi > 0) {
        zhSettle = KeyFlow.Gamify.settle({
          mode: 'zh', wpm: 0, accuracy: result.accuracy, correctChars: result.correctHanzi,
          comboPeak: 0, backspaces: result.backspaces, elapsedMs: result.elapsedMs, survival: false
        }, { lessonsDone: lessonProgress().completedCount });
      }
      extra.badges = zhSettle.badges;
      extra.xpGained = zhSettle.xpGained;
      extra.level = zhSettle.level;
      extra.suggestion = U().buildSuggestion(result);
      if (chapResult.chapterFinished) extra.record = '本章已完成！下一章已解锁。';
      else extra.record = '本章进度 ' + chapResult.done + ' / ' + chapResult.total + ' 段。';
      U().renderAllPanels();
      U().showResult(result, extra);
      return;
    }

    if (result.correctChars >= 5) {
      // 英文成绩历史（与中文分库）
      var hist = S().read(S().KEYS.enHistory, []);
      if (!Array.isArray(hist)) hist = [];
      hist.push({
        date: new Date().toISOString(), type: result.type, title: result.title,
        wpm: result.wpm, accuracy: result.accuracy, correctChars: result.correctChars,
        totalChars: result.totalChars, wrongChars: result.wrongChars, errorStrokes: result.errorStrokes,
        backspaces: result.backspaces, corrections: result.corrections, comboPeak: result.comboPeak,
        cpm: result.cpm, elapsedMs: result.elapsedMs, survival: !!result.survival
      });
      if (hist.length > 200) hist = hist.slice(hist.length - 200);
      S().write(S().KEYS.enHistory, hist);
    }

    if (result.survival) {
      var svRec = {
        date: new Date().toISOString(), elapsedMs: result.elapsedMs, peakWpm: result.wpm,
        accuracy: result.accuracy, errors: 3, correctChars: result.correctChars
      };
      KeyFlow.Gamify.survivalFinish(svRec);
      var prof2 = KeyFlow.Gamify.profile();
      prof2.totals.sessions += 1;
      var t2 = KeyFlow.Gamify.todayKey();
      if (prof2.days.indexOf(t2) === -1) prof2.days.push(t2);
      KeyFlow.Gamify.save(prof2);
      extra.record = '生存模式：坚持 ' + KeyFlow.Wpm.formatTime(result.elapsedMs) + '，峰值 WPM ' + result.wpm + '。';
      extra.suggestion = '生存模式成绩单独保存，不计入常规统计与自适应难度。想提高，先把普通练习的准确率稳定在 97% 以上。';
      extra.xpGained = Math.round(result.wpm * 1.2);
      U().renderAllPanels();
      U().showResult(result, extra);
      return;
    }

    if (result.correctChars >= 5) {
      extra.lessonSummary = recordLesson(result);
      var adapt = KeyFlow.Adaptive.record({ accuracy: result.accuracy, wpm: result.wpm });
      extra.adaptiveReason = adapt.reason;
      var settle = KeyFlow.Gamify.settle({
        mode: 'en', wpm: result.wpm, accuracy: result.accuracy, correctChars: result.correctChars,
        comboPeak: result.comboPeak, backspaces: result.backspaces, elapsedMs: result.elapsedMs, survival: false
      }, { lessonsDone: lessonProgress().completedCount, rhythmRate: result.rhythmRate });
      extra.badges = settle.badges;
      extra.xpGained = settle.xpGained;
      extra.level = settle.level;
      extra.isBest = result.wpm > bestBefore;
      if (extra.isBest) extra.record = '个人新纪录：' + result.wpm + ' WPM（上一次最好 ' + bestBefore + ' WPM）。';
      extra.suggestion = U().buildSuggestion(result);
    } else {
      extra.suggestion = '本局字符太少，未计入成绩历史。多打几个单词再结束吧。';
    }
    U().renderAllPanels();
    U().showResult(result, extra);
  }

  // ---------- 单一 RAF 循环 ----------
  function loop() {
    rafId = global.requestAnimationFrame(loop);
    var s = E().session;
    if (!s) return;
    if (s.status === 'running' || s.status === 'paused') {
      if (dirty) { U().paintText(s); dirty = false; }
      var now = Date.now();
      if (now - lastMetricsAt > 100 || s.status === 'finished') {
        lastMetricsAt = now;
        U().renderMetrics(s);
      }
      if (s.status === 'running') {
        tickRhythm(s);
        tickSurvival(s);
      }
    }
  }

  /** 节奏训练：按 BPM 现场合成节拍音（Web Audio，无音频文件） */
  function tickRhythm(s) {
    var r = s.rhythm;
    if (!r || !r.enabled || !settings().metronomeSound) return;
    var elapsed = s.timer.elapsed();
    var interval = 60000 / r.bpm;
    if (elapsed - lastBeatAt >= interval) {
      lastBeatAt = elapsed;
      beatIndex += 1;
      U().Sound.beat(beatIndex % 4 === 1);
    }
  }

  /** 生存模式：每 15 秒提速一档，界面与音效同步加压 */
  function tickSurvival(s) {
    var sv = s.survival;
    if (!sv || !sv.enabled) return;
    var elapsed = s.timer.elapsed();
    if (elapsed >= sv.nextTierAt) {
      sv.tier += 1;
      sv.nextTierAt += 15000;
      U().toast('生存模式提速：第 ' + sv.tier + ' 档', 'warn');
      U().announce('生存模式提速到第 ' + sv.tier + ' 档');
    }
  }

  // ---------- 初始化 ----------
  function init() {
    if (booted) return;
    booted = true;
    try {
      KeyFlow.Wpm.selfTest();
      E().init();
      U().init();
      KeyFlow.bus.on('session:tick', function () { dirty = true; });
      KeyFlow.bus.on('session:load', function () { dirty = true; });
      KeyFlow.bus.on('key:backspace', function () { dirty = true; });
      KeyFlow.bus.on('key:corrected', function () { dirty = true; });
      KeyFlow.bus.on('session:finish', function (result) {
        // 结算瞬间再渲染一次：此时 elapsedAtFinish 已确定，指标卡显示的就是最终成绩
        dirty = true;
        try { U().paintText(E().session); U().renderMetrics(E().session); } catch (e) { /* 渲染失败不影响结算 */ }
        handleFinish(result);
      });
      KeyFlow.bus.on('session:restart', function () {
        if (E().session.mode === 'zh') E().syncChinese();
        dirty = true;
        lastBeatAt = 0;
        beatIndex = 0;
      });
      KeyFlow.bus.on('session:status', function (p) {
        if (p.status === 'running') { lastBeatAt = E().session.timer.elapsed(); beatIndex = 0; }
      });

      // 首次进入：按上次的模式与自适应难度装载，但不自动开始计时
      var saved = settings();
      var mode = saved.mode === 'zh' ? 'zh' : 'en';
      setMode(mode, true);
      if (!global.requestAnimationFrame) global.requestAnimationFrame = function (fn) { return global.setTimeout(fn, 16); };
      loop();
      // 渲染安全网：部分环境（后台标签页、无合成器的无头浏览器）会节流甚至不触发 rAF。
      // 这里只做「重绘」，不参与任何计时——时间始终由 performance.now 单调时钟决定，不会漂移。
      global.setInterval(function () {
        try {
          var s = E().session;
          if (!s) return;
          if (s.status === 'running' || s.status === 'paused') {
            dirty = true;
            U().renderMetrics(s);
          }
        } catch (e) { /* 重绘失败不影响练习 */ }
      }, 500);
      U().toast('KeyFlow 已就绪：按任意字符键开始计时');
    } catch (e) {
      if (global.console) console.error('[KeyFlow] 初始化失败', e);
      var banner = document.getElementById('storage-warning');
      if (banner) {
        banner.hidden = false;
        banner.textContent = '初始化出现问题：' + e.message + '（界面仍可尝试使用）';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  Core.init = init;
  Core.setMode = setMode;
  Core.startSpec = startSpec;
  Core.startFromPanel = startSpec;
  Core.startAuto = startAuto;
  Core.startSurvival = startSurvival;
  Core.startZh = startZh;
  Core.nextZhParagraph = nextZhParagraph;
  Core.startOrResume = startOrResume;
  Core.togglePause = togglePause;
  Core.restartCurrent = restartCurrent;
  Core.handleFinish = handleFinish;
  Core.focusPractice = focusPractice;
  Core.buildSurvivalText = buildSurvivalText;
  KeyFlow.Core = Core;
})(window);
