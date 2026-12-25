/* KeyFlow · gamify.js
 * 职责：连击（Combo）、经验值 / 等级、徽章、生存模式纪录、连续练习天数。
 * 说明：生存模式成绩单独存放在 keyflow.v1.survival.records，不计入常规统计。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};
  var S = null;
  function store() { if (!S) S = KeyFlow.Storage; return S; }

  var COMBO_MILESTONES = [10, 25, 50, 100];

  var DEFAULT_PROFILE = {
    xp: 0,
    level: 1,
    badges: [],          // 已获得徽章 id
    days: [],            // 练习过的日期 YYYY-MM-DD
    totals: { sessions: 0, correctChars: 0, bestWpm: 0, bestCombo: 0, enSessions: 0, zhSessions: 0 },
    themeUnlocked: 1
  };

  var XP_TABLE = [0, 120, 300, 600, 1000, 1600, 2400, 3500, 5000, 7000];
  var SKINS = ['经典深色', '青蓝', '紫夜', '暖砂', '森林'];

  function profile() {
    var p = store().read(store().KEYS.gamify, DEFAULT_PROFILE);
    if (!p || typeof p !== 'object') p = store().clone(DEFAULT_PROFILE);
    if (!p.totals) p.totals = store().clone(DEFAULT_PROFILE.totals);
    if (!Array.isArray(p.badges)) p.badges = [];
    if (!Array.isArray(p.days)) p.days = [];
    if (typeof p.xp !== 'number') p.xp = 0;
    return p;
  }

  function save(p) {
    p.level = levelFromXp(p.xp);
    p.themeUnlocked = Math.min(SKINS.length, 1 + Math.floor(p.level / 3));
    store().write(store().KEYS.gamify, p);
    return p;
  }

  function levelFromXp(xp) {
    var lv = 1;
    for (var i = 0; i < XP_TABLE.length; i++) if (xp >= XP_TABLE[i]) lv = i + 1;
    return lv;
  }

  function xpToNext(xp) {
    var lv = levelFromXp(xp);
    if (lv >= XP_TABLE.length) return { current: xp, next: xp, remain: 0, progress: 1 };
    var base = XP_TABLE[lv - 1];
    var next = XP_TABLE[lv];
    return { current: xp, next: next, remain: next - xp, progress: (xp - base) / (next - base) };
  }

  /** 一局结束的结算经验值：由 WPM、准确率、连击峰值、完成字符数共同决定 */
  function calcXp(r) {
    var wpm = r.wpm || 0;
    var acc = r.accuracy || 0;
    var combo = r.comboPeak || 0;
    var chars = r.correctChars || 0;
    var base = wpm * 2 + acc * 0.6 + combo * 0.4 + chars * 0.05;
    if (r.survival) base *= 1.2;
    return Math.max(0, Math.round(base));
  }

  function todayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function streakDays(days) {
    if (!days || !days.length) return 0;
    var set = {};
    for (var i = 0; i < days.length; i++) set[days[i]] = true;
    var count = 0;
    var cur = new Date();
    // 从今天（或昨天）往回数连续天数：只要昨天断了就按今天新起算
    if (!set[todayKey(cur)]) {
      cur.setDate(cur.getDate() - 1);
      if (!set[todayKey(cur)]) return 0;
    }
    while (set[todayKey(cur)]) {
      count++;
      cur.setDate(cur.getDate() - 1);
    }
    return count;
  }

  /** 徽章定义：至少 10 个。check(ctx) 返回 true 表示达成。 */
  var BADGES = [
    { id: 'first_session', name: '第一步', desc: '完成任意一局练习', icon: 'flag', check: function (c) { return c.totals.sessions >= 1; } },
    { id: 'acc_100', name: '完美一局', desc: '单局准确率 100%', icon: 'target', check: function (c) { return c.result.accuracy >= 100 && c.result.correctChars > 20; } },
    { id: 'wpm_30', name: '三十而立', desc: '单局 WPM ≥ 30', icon: 'bolt', check: function (c) { return c.result.mode === 'en' && c.result.wpm >= 30; } },
    { id: 'wpm_40', name: '四十不惑', desc: '单局 WPM ≥ 40', icon: 'bolt', check: function (c) { return c.result.mode === 'en' && c.result.wpm >= 40; } },
    { id: 'wpm_50', name: '五十知天命', desc: '单局 WPM ≥ 50', icon: 'rocket', check: function (c) { return c.result.mode === 'en' && c.result.wpm >= 50; } },
    { id: 'wpm_60', name: '六十耳顺', desc: '单局 WPM ≥ 60', icon: 'crown', check: function (c) { return c.result.mode === 'en' && c.result.wpm >= 60; } },
    { id: 'combo_100', name: '百连击', desc: '连击达到 100', icon: 'chain', check: function (c) { return c.result.comboPeak >= 100; } },
    { id: 'all_lessons', name: '课程通关', desc: '完成全部 12 课', icon: 'book', check: function (c) { return c.lessonsDone >= 12; } },
    { id: 'streak_3', name: '三日之约', desc: '连续 3 天练习', icon: 'calendar', check: function (c) { return c.streak >= 3; } },
    { id: 'survival_3min', name: '生存三分钟', desc: '生存模式坚持 3 分钟', icon: 'shield', check: function (c) { return !!c.result.survival && c.result.elapsedMs >= 180000; } },
    { id: 'bilingual', name: '双语练习者', desc: '英文与中文各完成一局', icon: 'globe', check: function (c) { return c.totals.enSessions >= 1 && c.totals.zhSessions >= 1; } },
    { id: 'no_backspace', name: '一次成型', desc: '零回退完成一局（≥ 100 字符）', icon: 'check', check: function (c) { return c.result.backspaces === 0 && c.result.correctChars >= 100; } },
    { id: 'speed_demon', name: '节奏大师', desc: '节奏训练达成率 ≥ 90%', icon: 'metronome', check: function (c) { return c.rhythmRate !== null && c.rhythmRate >= 90; } }
  ];

  /**
   * 用一局结果结算：经验值、等级、徽章、累计统计。
   * @param {Object} result 局结果（含 mode / wpm / accuracy / comboPeak / correctChars / backspaces / elapsedMs / survival）
   * @param {Object} extra  额外上下文（lessonsDone / streak / rhythmRate）
   */
  function settle(result, extra) {
    extra = extra || {};
    var p = profile();
    var gained = calcXp(result);
    p.xp += gained;
    p.totals.sessions += 1;
    p.totals.correctChars += result.correctChars || 0;
    if (result.mode === 'zh') p.totals.zhSessions += 1; else p.totals.enSessions += 1;
    if ((result.wpm || 0) > p.totals.bestWpm) p.totals.bestWpm = result.wpm || 0;
    if ((result.comboPeak || 0) > p.totals.bestCombo) p.totals.bestCombo = result.comboPeak || 0;
    var t = todayKey();
    if (p.days.indexOf(t) === -1) p.days.push(t);

    var ctx = {
      result: result,
      totals: p.totals,
      lessonsDone: extra.lessonsDone || 0,
      streak: streakDays(p.days),
      rhythmRate: extra.rhythmRate === undefined ? null : extra.rhythmRate
    };
    var unlocked = [];
    for (var i = 0; i < BADGES.length; i++) {
      var b = BADGES[i];
      if (p.badges.indexOf(b.id) !== -1) continue;
      var ok = false;
      try { ok = !!b.check(ctx); } catch (e) { ok = false; }
      if (ok) { p.badges.push(b.id); unlocked.push(b); }
    }
    var levelBefore = p.level;
    save(p);
    return {
      xpGained: gained,
      xpTotal: p.xp,
      level: p.level,
      levelUp: p.level > levelBefore,
      badges: unlocked,
      streak: ctx.streak,
      skinUnlocked: p.themeUnlocked
    };
  }

  // ---------- 连击追踪 ----------
  function Combo() {
    this.count = 0;
    this.peak = 0;
    this.milestones = [];
  }
  Combo.prototype.hit = function () {
    this.count += 1;
    if (this.count > this.peak) this.peak = this.count;
    var reached = null;
    if (COMBO_MILESTONES.indexOf(this.count) !== -1) {
      reached = this.count;
      this.milestones.push(this.count);
    }
    return reached;
  };
  Combo.prototype.miss = function () { this.count = 0; };
  Combo.prototype.reset = function () { this.count = 0; this.peak = 0; this.milestones = []; };
  Combo.prototype.multiplier = function () {
    if (this.count >= 100) return 4;
    if (this.count >= 50) return 3;
    if (this.count >= 25) return 2;
    if (this.count >= 10) return 1.5;
    return 1;
  };

  // ---------- 生存模式 ----------
  var DEFAULT_SURVIVAL = { best: null, records: [] };

  function survivalData() {
    var d = store().read(store().KEYS.survival, DEFAULT_SURVIVAL);
    if (!d || typeof d !== 'object') d = store().clone(DEFAULT_SURVIVAL);
    if (!Array.isArray(d.records)) d.records = [];
    return d;
  }

  function survivalParams(elapsedMs) {
    // 每 15 秒提速一档：决定允许的最大错误数与目标速度提示
    var tier = Math.floor(elapsedMs / 15000) + 1;
    return { tier: tier, maxErrors: 3, speedLabel: '第 ' + tier + ' 档（每 15 秒提速一档）' };
  }

  function survivalFinish(record) {
    var d = survivalData();
    d.records.push(record);
    if (!d.best || record.elapsedMs > d.best.elapsedMs) d.best = record;
    store().write(store().KEYS.survival, d);
    return { isBest: d.best === record, best: d.best };
  }

  function badgeById(id) {
    for (var i = 0; i < BADGES.length; i++) if (BADGES[i].id === id) return BADGES[i];
    return null;
  }

  KeyFlow.Gamify = {
    BADGES: BADGES,
    COMBO_MILESTONES: COMBO_MILESTONES,
    XP_TABLE: XP_TABLE,
    SKINS: SKINS,
    Combo: Combo,
    profile: profile,
    save: save,
    settle: settle,
    calcXp: calcXp,
    levelFromXp: levelFromXp,
    xpToNext: xpToNext,
    streakDays: streakDays,
    todayKey: todayKey,
    badgeById: badgeById,
    survivalData: survivalData,
    survivalParams: survivalParams,
    survivalFinish: survivalFinish,
    reset: function () { store().write(store().KEYS.gamify, store().clone(DEFAULT_PROFILE)); }
  };
})(window);
