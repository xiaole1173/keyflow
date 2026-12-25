/* KeyFlow · storage.js
 * 职责：localStorage 的安全读写、版本容错、分库前缀、数据清空。
 * 设计要点：
 *  - 所有 key 统一前缀 keyflow.v1.，每条记录形如 { v: 1, data: ... }，带 schema 版本号。
 *  - 读写全部 try/catch 包裹：隐私模式 / 禁用存储时降级到内存副本，并置 Storage.available = false，
 *    由 UI 提示「本次成绩不会被保存」，绝不让整页崩溃。
 *  - 英文成绩、中文成绩、生存模式纪录使用不同 key 前缀（en. / zh. / survival.），天然分库，互不污染。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};

  var PREFIX = 'keyflow.v1.';
  var SCHEMA_VERSION = 1;
  var memory = {};
  var available = true;

  function probe() {
    try {
      var k = PREFIX + '__probe';
      global.localStorage.setItem(k, '1');
      global.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }
  available = probe();

  // 各数据域的 key（不含前缀）
  var KEYS = {
    settings: 'settings',
    enHistory: 'en.history',
    zhHistory: 'zh.history',
    survival: 'survival.records',
    weaknesses: 'weakness.stats',
    gamify: 'gamify.profile',
    lessonProgress: 'progress.lessons',
    storyProgress: 'progress.story',
    customTexts: 'custom.texts',
    adaptive: 'adaptive.level',
    misc: 'misc'
  };

  function rawGet(name) {
    if (available) {
      try { return global.localStorage.getItem(PREFIX + name); } catch (e) { available = false; }
    }
    return Object.prototype.hasOwnProperty.call(memory, name) ? memory[name] : null;
  }

  function rawSet(name, str) {
    if (available) {
      try { global.localStorage.setItem(PREFIX + name, str); return true; } catch (e) { available = false; }
    }
    memory[name] = str;
    return false;
  }

  function rawRemove(name) {
    if (available) {
      try { global.localStorage.removeItem(PREFIX + name); } catch (e) { available = false; }
    }
    delete memory[name];
  }

  /**
   * 读取一条记录；损坏 / 旧版本 / 缺失时安全回退到默认值（深拷贝，避免调用方改到默认对象）。
   */
  function read(name, fallback) {
    var def = fallback === undefined ? null : fallback;
    var raw = rawGet(name);
    if (raw === null || raw === undefined) return clone(def);
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return clone(def); }
    if (!parsed || typeof parsed !== 'object' || !('v' in parsed) || !('data' in parsed)) return clone(def);
    if (parsed.v > SCHEMA_VERSION) return clone(def); // 来自更新版本的数据，保守回退
    return parsed.data === undefined ? clone(def) : parsed.data;
  }

  /** 写入一条记录（自动包 version 信封），失败返回 false 而不是抛错。 */
  function write(name, data) {
    var payload;
    try { payload = JSON.stringify({ v: SCHEMA_VERSION, data: data }); } catch (e) { return false; }
    var ok = rawSet(name, payload);
    return ok;
  }

  function remove(name) { rawRemove(name); }

  /** 更新式写入：读出 -> 交给 updater 修改 -> 写回。 */
  function update(name, fallback, updater) {
    var cur = read(name, fallback);
    var next = updater(cur);
    write(name, next === undefined ? cur : next);
    return next === undefined ? cur : next;
  }

  function clearAll() {
    var names = Object.keys(KEYS).map(function (k) { return KEYS[k]; });
    names.push('__probe');
    var i;
    for (i = 0; i < names.length; i++) rawRemove(names[i]);
    memory = {};
    // 兜底：清掉前缀下所有残留 key
    if (available) {
      try {
        var doomed = [];
        for (var j = 0; j < global.localStorage.length; j++) {
          var key = global.localStorage.key(j);
          if (key && key.indexOf(PREFIX) === 0) doomed.push(key);
        }
        for (var m = 0; m < doomed.length; m++) global.localStorage.removeItem(doomed[m]);
      } catch (e) { /* 忽略：清空失败不影响运行 */ }
    }
  }

  function clone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    try { return JSON.parse(JSON.stringify(obj)); } catch (e) { return obj; }
  }

  KeyFlow.Storage = {
    PREFIX: PREFIX,
    SCHEMA_VERSION: SCHEMA_VERSION,
    KEYS: KEYS,
    read: read,
    write: write,
    update: update,
    remove: remove,
    clearAll: clearAll,
    clone: clone,
    isAvailable: function () { return available; }
  };
})(window);
