/* KeyFlow · export.js
 * 职责：用 Canvas 2D 现场绘制成绩单 PNG（不依赖 html2canvas 等任何库）。
 *
 * 合规要点：英文成绩单显示 WPM 与公式；中文成绩单只显示「汉字/分钟」与「准确率」，
 *          同一张图内绝不出现 WPM / words per minute 字样。
 * file:// 兼容：优先用 canvas.toDataURL('image/png') + a[download]；
 *          若浏览器策略拦截下载，则退回「页面内预览图」让用户右键另存为。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};

  var W = 900, H = 640, SCALE = 2;

  var COLORS = {
    bg: '#0f1420',
    bg2: '#161d2e',
    border: '#2a3550',
    text: '#e8edf7',
    muted: '#93a1bd',
    accent: '#4dabf7',
    ok: '#51cf66',
    bad: '#ff6b6b'
  };

  function makeCanvas() {
    var c = document.createElement('canvas');
    c.width = W * SCALE;
    c.height = H * SCALE;
    return c;
  }

  function roundRect(ctx, x, y, w, h, r) {
    // ctx.roundRect 属较新 API，先做存在性回退
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function baseSheet(title, subtitle) {
    var c = makeCanvas();
    var ctx = c.getContext('2d');
    ctx.scale(SCALE, SCALE);
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, COLORS.bg);
    g.addColorStop(1, COLORS.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    roundRect(ctx, 16, 16, W - 32, H - 32, 18);
    ctx.stroke();

    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(48, 54, 6, 30);
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 26px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText('KeyFlow 键流', 66, 78);
    ctx.font = '400 14px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(title, 66, 102);

    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 13px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(subtitle, W - 48, 78);
    ctx.fillText(new Date().toLocaleString(), W - 48, 98);
    ctx.textAlign = 'left';

    ctx.strokeStyle = COLORS.border;
    ctx.beginPath();
    ctx.moveTo(48, 124);
    ctx.lineTo(W - 48, 124);
    ctx.stroke();
    return { canvas: c, ctx: ctx };
  }

  function bigMetric(ctx, x, y, value, label, color) {
    ctx.fillStyle = color || COLORS.accent;
    ctx.font = '700 64px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(String(value), x, y);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 15px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(label, x, y + 26);
  }

  function kvRow(ctx, x, y, label, value, color) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 15px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = color || COLORS.text;
    ctx.font = '600 16px "ui-monospace", Consolas, monospace';
    ctx.fillText(String(value), x + 210, y);
  }

  function footnote(ctx, lines) {
    var y = H - 118;
    ctx.strokeStyle = COLORS.border;
    ctx.beginPath();
    ctx.moveTo(48, y - 26);
    ctx.lineTo(W - 48, y - 26);
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 13px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], 48, y + i * 22);
  }

  /** 英文成绩单：含 WPM 与公式说明 */
  function drawEnglish(result, extra) {
    extra = extra || {};
    var sheet = baseSheet('English 打字成绩单', '模式：' + (result.title || '英文练习'));
    var ctx = sheet.ctx;

    bigMetric(ctx, 48, 212, result.wpm, 'WPM（Words Per Minute）');
    bigMetric(ctx, 330, 212, result.accuracy.toFixed(1) + '%', '准确率', COLORS.ok);
    bigMetric(ctx, 600, 212, KeyFlow.Wpm.formatTime(result.elapsedMs), '已用时间', COLORS.text);

    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 14px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText('WPM = (正确输入的英文字符数 ÷ 5) ÷ 已用时间（分钟）；空格与标点只要打对，同样各计 1 个正确字符。', 48, 292);
    ctx.fillText('逐字符判定为「首次按键定终局」：回退修正不会提高 WPM。', 48, 314);

    var y = 372;
    kvRow(ctx, 48, y, '正确字符数 / 总字符数', result.correctChars + ' / ' + result.totalChars);
    kvRow(ctx, 48, y + 32, '错误字符数', result.wrongChars, COLORS.bad);
    kvRow(ctx, 348, y, '错误击键数 / 回退次数', result.errorStrokes + ' / ' + result.backspaces);
    kvRow(ctx, 348, y + 32, '连击峰值', result.comboPeak);
    kvRow(ctx, 48, y + 64, '字符/分钟（CPM）', result.cpm);
    kvRow(ctx, 348, y + 64, '个人最好 WPM', extra.bestWpm === undefined || extra.bestWpm === null ? '—' : extra.bestWpm);

    var foot = [
      '成绩单由 KeyFlow 本地生成（Canvas 2D 现场绘制），无任何网络请求。',
      '本次是否破个人纪录：' + (extra.isBest ? '是' : '否') + '　·　经验值获得：+' + (extra.xpGained || 0) +
        '　·　当前等级：Lv.' + (extra.level || 1)
    ];
    if (result.rhythmRate !== null && result.rhythmRate !== undefined) {
      foot.push('节奏达成率（击键落在节拍 ±120ms 内）：' + result.rhythmRate.toFixed(1) + '%');
    }
    footnote(ctx, foot);
    return sheet.canvas;
  }

  /** 中文成绩单：只出现「汉字/分钟」与「准确率」，不出现任何 WPM 字样 */
  function drawChinese(result, extra) {
    extra = extra || {};
    var sheet = baseSheet('中文练习成绩单', '模式：' + (result.title || '中文练习'));
    var ctx = sheet.ctx;

    bigMetric(ctx, 48, 212, result.hanziPerMinute, '汉字/分钟', COLORS.accent);
    bigMetric(ctx, 330, 212, result.accuracy.toFixed(1) + '%', '准确率', COLORS.ok);
    bigMetric(ctx, 600, 212, KeyFlow.Wpm.formatTime(result.elapsedMs), '已用时间', COLORS.text);

    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 14px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText('中文练习不计入 English WPM。中文速度以「汉字/分钟」显示。', 48, 292);
    ctx.fillText('汉字/分钟 = 正确输入并确认的汉字数 ÷ 已用分钟；准确率 = 正确汉字数 ÷ 已确认汉字总数。', 48, 314);

    var y = 372;
    kvRow(ctx, 48, y, '正确汉字数', result.correctHanzi);
    kvRow(ctx, 48, y + 32, '错误字符数', result.wrong, COLORS.bad);
    kvRow(ctx, 348, y, '已确认字符总数', result.confirmed);
    kvRow(ctx, 348, y + 32, '回退次数', result.backspaces);
    kvRow(ctx, 48, y + 64, '本章进度', (extra.progress || '—'));
    kvRow(ctx, 348, y + 64, '个人最好汉字/分钟', extra.bestHpm === undefined || extra.bestHpm === null ? '—' : extra.bestHpm);

    footnote(ctx, [
      '成绩单由 KeyFlow 本地生成（Canvas 2D 现场绘制），无任何网络请求。',
      '中文与英文成绩分开存储、分开导出；本图不含英文指标。',
      '经验值获得：+' + (extra.xpGained || 0) + '　·　当前等级：Lv.' + (extra.level || 1)
    ]);
    return sheet.canvas;
  }

  function draw(result, extra) {
    if (result.mode === 'zh') return drawChinese(result, extra);
    return drawEnglish(result, extra);
  }

  /**
   * 导出：优先直接下载 PNG。file:// 下若被策略拦截，退回页面内预览（右键另存为）。
   * @returns {Object} { ok, mode: 'download' | 'preview', message }
   */
  function download(result, extra) {
    var canvas;
    try {
      canvas = draw(result, extra);
    } catch (e) {
      return { ok: false, mode: 'none', message: '绘制成绩单失败：' + e.message };
    }
    var url;
    try { url = canvas.toDataURL('image/png'); } catch (e2) { url = null; }
    if (!url) return { ok: false, mode: 'none', message: '当前浏览器不支持导出图片。', canvas: canvas };

    var name = 'keyflow-' + (result.mode === 'zh' ? 'chinese' : 'english') + '-' +
      new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png';
    try {
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return { ok: true, mode: 'download', message: '成绩单已导出：' + name, canvas: canvas };
    } catch (e3) {
      return {
        ok: true, mode: 'preview', canvas: canvas,
        message: '浏览器拦截了直接下载（file:// 下常见）。已在下方显示图片，请右键「图片另存为」。'
      };
    }
  }

  KeyFlow.Export = { draw: draw, drawEnglish: drawEnglish, drawChinese: drawChinese, download: download, W: W, H: H };
})(window);
