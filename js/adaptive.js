/* KeyFlow · adaptive.js
 * 职责：5 级自适应难度；升降级规则明确、可被用户看懂（不做黑箱）。
 * 规则（与界面文案一致）：
 *   升级：连续 2 局「准确率 ≥ 97% 且 WPM ≥ 当前等级目标」
 *   降级：任意一局准确率 < 90%
 *   其余情况保持不变
 * 每个等级定义目标 WPM、建议文本长度与字符集范围。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};
  var S = null; // 延迟取 KeyFlow.Storage

  var LEVELS = [
    { level: 1, name: 'L1 · 起步', targetWpm: 15, textLength: 90, charset: '基准键位 asdf jkl; 与空格' },
    { level: 2, name: 'L2 · 基础', targetWpm: 22, textLength: 120, charset: '基准键位 + 上排字母' },
    { level: 3, name: 'L3 · 全键盘', targetWpm: 30, textLength: 200, charset: '26 个字母（含大小写）' },
    { level: 4, name: 'L4 · 数字标点', targetWpm: 38, textLength: 300, charset: '字母 + 数字 + 常用标点' },
    { level: 5, name: 'L5 · 高速长文', targetWpm: 45, textLength: 420, charset: '完整字符集：字母、数字、标点、空格' }
  ];

  var DEFAULT = { level: 1, streakGood: 0, lastReason: '初始等级：从 L1 起步。', updatedAt: null };

  function ensure() { if (!S) S = KeyFlow.Storage; return S; }

  function get() {
    var st = ensure().read(ensure().KEYS.adaptive, DEFAULT);
    if (!st || typeof st.level !== 'number' || st.level < 1 || st.level > 5) return ensure().clone(DEFAULT);
    if (typeof st.streakGood !== 'number') st.streakGood = 0;
    return st;
  }

  function levelInfo(level) {
    var lv = Math.min(5, Math.max(1, level || get().level));
    return LEVELS[lv - 1];
  }

  /**
   * 用一局结果更新等级。返回 { from, to, changed, reason, streakGood }
   */
  function record(result) {
    var st = get();
    var from = st.level;
    var acc = result.accuracy || 0;
    var wpm = result.wpm || 0;
    var info = LEVELS[from - 1];
    var reason;
    if (acc < 90) {
      st.level = Math.max(1, from - 1);
      st.streakGood = 0;
      reason = '本局准确率 ' + acc.toFixed(1) + '%（< 90%），难度下调到 ' + LEVELS[st.level - 1].name + '。';
    } else if (acc >= 97 && wpm >= info.targetWpm) {
      st.streakGood += 1;
      if (st.streakGood >= 2 && from < 5) {
        st.level = from + 1;
        st.streakGood = 0;
        reason = '连续 2 局达到「准确率 ≥ 97% 且 WPM ≥ ' + info.targetWpm + '」，难度上调到 ' + LEVELS[st.level - 1].name + '。';
      } else if (from >= 5) {
        st.streakGood = 0;
        reason = '已是最高等级 L5：本局达标（准确率 ' + acc.toFixed(1) + '%，WPM ' + wpm.toFixed(0) + '）。';
      } else {
        reason = '达标 1 局（' + st.streakGood + '/2）：准确率 ≥ 97% 且 WPM ≥ ' + info.targetWpm + '，再达标 1 局即可升级。';
      }
    } else {
      st.streakGood = 0;
      reason = '保持 ' + info.name + '：目标 WPM ≥ ' + info.targetWpm + '、准确率 ≥ 97%（连续 2 局）才升级。本局 ' +
        wpm.toFixed(0) + ' WPM / ' + acc.toFixed(1) + '%。';
    }
    st.lastReason = reason;
    st.updatedAt = new Date().toISOString();
    ensure().write(ensure().KEYS.adaptive, st);
    return { from: from, to: st.level, changed: st.level !== from, reason: reason, streakGood: st.streakGood };
  }

  function reset() { ensure().write(ensure().KEYS.adaptive, ensure().clone(DEFAULT)); }

  KeyFlow.Adaptive = {
    LEVELS: LEVELS,
    get: get,
    levelInfo: levelInfo,
    record: record,
    reset: reset,
    describe: function () {
      var st = get();
      return '当前难度 ' + levelInfo(st.level).name + ' · 目标 WPM ' + levelInfo(st.level).targetWpm +
        ' · 建议文本长度 ' + levelInfo(st.level).textLength + ' 字符 · 字符集：' + levelInfo(st.level).charset;
    }
  };
})(window);
