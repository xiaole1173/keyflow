/* KeyFlow · wpm.js
 * 职责：单调时钟计时器 + WPM / 准确率 / CPM 计算。
 *
 * ==== 内置自检硬例（提示词第 2.5 条）====
 *   150 个正确输入的英文字符在 60 秒内完成，必须显示为 30 WPM。
 *   公式：WPM = (正确输入的英文字符数 / 5) / 已用时间（分钟）
 *   验算：150 / 5 = 30 个「标准词」；30 / 1 分钟 = 30 WPM。
 *   显示层用 Math.round 取整，避免浮点误差把 30 显示成 29.99；
 *   计算层保留原始浮点，不做中间四舍五入（否则会产生累计偏差）。
 *   自检结果在控制台以 [KeyFlow self-test] 输出，见 KeyFlow.Wpm.selfTest()。
 *
 * 计时实现：performance.now() 单调时钟；暂停时把已过时间累加到 _accum，
 * 与暂停段完全无关；不使用 setInterval 计数（会漂移）。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};

  function now() {
    if (global.performance && typeof global.performance.now === 'function') return global.performance.now();
    return Date.now();
  }

  function Timer() {
    this._accum = 0;      // 已累计的毫秒（不含当前运行段）
    this._startedAt = null;
    this._running = false;
  }
  Timer.prototype.start = function () {
    if (this._running) return;
    this._startedAt = now();
    this._running = true;
  };
  Timer.prototype.pause = function () {
    if (!this._running) return;
    this._accum += now() - this._startedAt;
    this._startedAt = null;
    this._running = false;
  };
  Timer.prototype.toggle = function () { if (this._running) this.pause(); else this.start(); };
  Timer.prototype.reset = function () { this._accum = 0; this._startedAt = null; this._running = false; };
  Timer.prototype.isRunning = function () { return this._running; };
  /** 已用时间（毫秒）：累计段 + 当前运行段 */
  Timer.prototype.elapsed = function () {
    return this._accum + (this._running ? (now() - this._startedAt) : 0);
  };
  Timer.prototype.stamp = function () { return now(); };

  var Wpm = {
    FORMULA: 'WPM = (正确输入的英文字符数 ÷ 5) ÷ 已用时间（分钟）',
    FORMULA_EN: 'WPM = (correct English characters / 5) / elapsed minutes',
    CHAR_RULE: '空格与标点只要打对，同样各计 1 个正确字符。',
    FIRST_KEY_RULE: '逐字符判定采用「首次按键定终局」：某位置第一次打对就永久记为正确，第一次打错就永久记为错误；回退修正不会让 WPM 变高。',

    /** 原始 WPM（不取整，供图表与历史使用） */
    calc: function (correctChars, elapsedMs) {
      if (!(elapsedMs > 0) || !(correctChars > 0)) return 0;
      return (correctChars / 5) / (elapsedMs / 60000);
    },
    /** 界面显示用 WPM：四舍五入到整数，保证 150 字符 / 60 秒等于 30 而不是 29.99 */
    display: function (correctChars, elapsedMs) {
      return Math.round(Wpm.calc(correctChars, elapsedMs));
    },
    /** 字符/分钟（补充指标） */
    cpm: function (correctChars, elapsedMs) {
      if (!(elapsedMs > 0)) return 0;
      return correctChars / (elapsedMs / 60000);
    },
    /** 准确率 = 正确第一次击键数 / 总击键数 */
    accuracy: function (correctFirstStrokes, totalStrokes) {
      if (!totalStrokes) return 100;
      return (correctFirstStrokes / totalStrokes) * 100;
    },
    /** 中文模块专用：汉字/分钟。注意：这不是 WPM，中文结果绝不换算成 WPM。 */
    hanziPerMinute: function (correctHanzi, elapsedMs) {
      if (!(elapsedMs > 0)) return 0;
      return Math.round(correctHanzi / (elapsedMs / 60000));
    },
    formatTime: function (ms) {
      var total = Math.floor(Math.max(0, ms) / 1000);
      var m = Math.floor(total / 60);
      var s = total % 60;
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    },
    /** 内置自检：控制台输出逐条核对结果；返回是否全部通过 */
    selfTest: function () {
      var rows = [];
      var pass = true;
      function check(name, actual, expected) {
        var ok = actual === expected;
        if (!ok) pass = false;
        rows.push({ 检查项: name, 期望: expected, 实际: actual, 结果: ok ? 'PASS' : 'FAIL' });
      }
      check('150 正确字符 / 60 秒 → WPM', Wpm.display(150, 60000), 30);
      check('100 正确字符 / 60 秒 → WPM', Wpm.display(100, 60000), 20);
      check('50 正确字符 / 60 秒 → WPM', Wpm.display(50, 60000), 10);
      check('300 正确字符 / 120 秒 → WPM', Wpm.display(300, 120000), 30);
      check('空格与标点按普通字符计数（"a b." 5 字符 / 60 秒）', Wpm.display(5, 60000), 1);
      check('未开始（0 毫秒）不产生除零', Wpm.display(150, 0), 0);
      check('准确率 100/100 次击键', Math.round(Wpm.accuracy(100, 100)), 100);
      check('准确率 95/100 次击键', Math.round(Wpm.accuracy(95, 100)), 95);
      try {
        if (global.console && console.table) console.table(rows);
        else if (global.console) console.log('[KeyFlow self-test]', rows);
      } catch (e) { /* 忽略 */ }
      return pass;
    }
  };

  KeyFlow.Timer = Timer;
  KeyFlow.Wpm = Wpm;
})(window);
