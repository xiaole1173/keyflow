/* KeyFlow · lessons.js
 * 职责：英文课程与题源 —— 键位渐进 12 课、高频词与词组、整句与长文、节奏训练题源、
 *       弱点针对性练习生成、错题本重练。
 *
 * 素材来源说明（版权合规）：
 *   - 本文件内所有英文句子、段落、词表均为本项目现场原创，或使用不受版权保护的
 *     通用英语常用词（word frequency 层面的公共知识）。
 *   - 未使用任何受版权保护的现代作品原文、新闻、歌词、试卷题目或教材原文。
 *   - 随机题源使用固定种子的可复现伪随机数，保证同一课每次生成的文本可控、可复现。
 */
(function (global) {
  'use strict';
  var KeyFlow = global.KeyFlow = global.KeyFlow || {};

  // ---------- 可复现伪随机（mulberry32）----------
  function Rng(seed) { this.s = (seed >>> 0) || 1; }
  Rng.prototype.next = function () {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    var t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Rng.prototype.int = function (n) { return Math.floor(this.next() * n); };
  Rng.prototype.pick = function (arr) { return arr[this.int(arr.length)]; };
  Rng.prototype.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = this.int(i + 1);
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  };

  function repeat(unit, times, sep) {
    var out = [];
    for (var i = 0; i < times; i++) out.push(unit);
    return out.join(sep === undefined ? ' ' : sep);
  }
  function joinChars(chars, rng, groups, perGroup) {
    // 生成「手势组」练习串：每组 perGroup 个字符，组间用空格分隔
    var out = [];
    for (var g = 0; g < groups; g++) {
      var s = '';
      for (var i = 0; i < perGroup; i++) s += rng.pick(chars);
      out.push(s);
    }
    return out.join(' ');
  }

  // ---------- 高频词表（共 200 词，按长度分组）----------
  var WORD_GROUPS = [
    {
      name: '2–3 字母短词（40）',
      words: ['the', 'and', 'for', 'you', 'are', 'but', 'not', 'all', 'can', 'her',
        'was', 'one', 'our', 'out', 'him', 'his', 'how', 'who', 'did', 'its',
        'let', 'put', 'say', 'she', 'too', 'use', 'way', 'any', 'ask', 'big',
        'dog', 'end', 'far', 'few', 'get', 'got', 'key', 'law', 'man', 'new']
    },
    {
      name: '4 字母常用词（50）',
      words: ['that', 'with', 'have', 'this', 'from', 'they', 'will', 'been', 'what', 'when',
        'make', 'like', 'time', 'just', 'know', 'take', 'year', 'good', 'some', 'come',
        'only', 'look', 'back', 'give', 'most', 'well', 'also', 'work', 'life', 'hand',
        'part', 'play', 'move', 'need', 'must', 'name', 'help', 'line', 'turn', 'mean',
        'keep', 'show', 'hear', 'feel', 'talk', 'tell', 'call', 'want', 'find', 'here']
    },
    {
      name: '5–6 字母常用词（60）',
      words: ['about', 'other', 'after', 'first', 'would', 'there', 'their', 'which', 'these', 'where',
        'thing', 'world', 'house', 'place', 'right', 'small', 'large', 'point', 'group', 'study',
        'learn', 'light', 'night', 'water', 'music', 'paper', 'money', 'story', 'power', 'board',
        'class', 'watch', 'start', 'teach', 'write', 'speak', 'often', 'never', 'every', 'still',
        'begin', 'bring', 'carry', 'check', 'clear', 'close', 'count', 'cover', 'cross', 'early',
        'earth', 'enjoy', 'enter', 'event', 'field', 'final', 'focus', 'front', 'green', 'happy']
    },
    {
      name: '长词与功能词（50）',
      words: ['because', 'before', 'whether', 'during', 'without', 'through', 'against', 'already', 'another', 'anything',
        'everyone', 'something', 'together', 'yourself', 'however', 'thought', 'certain', 'example', 'forward', 'general',
        'history', 'improve', 'include', 'instead', 'machine', 'measure', 'mention', 'natural', 'neither', 'nothing',
        'observe', 'obvious', 'perfect', 'perhaps', 'picture', 'problem', 'process', 'produce', 'provide', 'purpose',
        'quality', 'quickly', 'realize', 'receive', 'require', 'science', 'serious', 'service', 'several', 'student']
    }
  ];

  var ALL_WORDS = (function () {
    var out = [];
    for (var i = 0; i < WORD_GROUPS.length; i++) out = out.concat(WORD_GROUPS[i].words);
    return out;
  })();

  // ---------- 整句与长文（原创英文，长度分 120 / 250 / 500 字符档）----------
  var SENTENCE_TIERS = [
    {
      id: 's120', label: '短句（约 120 字符）', target: 120, texts: [
        'Keep your wrists light and your eyes one step ahead; let every finger do its own small job. Then let the rhythm rise.',
        'Speed is a habit that grows from clean, steady strokes; aim for rhythm before you aim for pace.'
      ]
    },
    {
      id: 's250', label: '中段（约 250 字符）', target: 250, texts: [
        'A good typing habit starts with posture: sit tall, relax your shoulders, and rest your fingers on the home row. Accuracy comes first; speed follows the hands that do not fight the keyboard. Breathe evenly and keep a pace you can hold.',
        'When you make a mistake, note the key and move on. The clock rewards the characters you get right on the first try, so a calm, even rhythm beats a fast, uneven burst every time. Accuracy first, and speed will follow within a few weeks.'
      ]
    },
    {
      id: 's500', label: '长文（约 500 字符）', target: 500, texts: [
        'Typing well is less about raw speed and more about trust: trust that your fingers know where the keys are, trust that your eyes can stay a step ahead of your hands, and trust that a small pause costs far less than a careless error. Start slowly enough that every stroke lands where you intend it to land. When the words begin to flow without effort, add a little pace and watch the numbers rise. Practice in short, focused rounds of two or three minutes rather than long, tired sessions.'
      ]
    }
  ];

  // ---------- 原生长文段落（含完整标点与空格，供段落训练）----------
  var PARAGRAPHS = [
    'The rain had stopped by the time the train pulled in, and the platform smelled of wet stone and warm metal. She counted the carriages out of habit, then walked toward the exit where a single lamp buzzed above the gate.',
    'Every workshop keeps a drawer of failed parts: gears that were cut a little too thin, springs that lost their temper, housings that never quite fit. The drawer is not a graveyard, the old master used to say; it is a dictionary of everything we have already tried.',
    'On the wall above the bench hung a chart no one had updated in years. The ink had faded to the colour of weak tea, but the numbers were still legible, and every apprentice stopped to read them on the first morning, as if the paper itself could teach patience.'
  ];

  // ---------- 12 课键位渐进课程 ----------
  var HOME = ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'];
  var TOP = ['q', 'w', 'e', 'r', 'u', 'i', 'o', 'p'];
  var BOTTOM = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];
  var HOME_WORDS = ['as', 'add', 'fall', 'ask', 'sad', 'lass', 'dad', 'flask', 'salad', 'fads', 'jade', 'lads', 'alas', 'all', 'salsa', 'alfalfa'];
  var TOP_WORDS = ['quit', 'power', 'type', 'wire', 'tower', 'quiet', 'report', 'pretty', 'output', 'upper', 'trip', 'pour', 'quiet', 'rower', 'recipe', 'poetry'];
  var BOTTOM_WORDS = ['cabin', 'zoom', 'man', 'can', 'ban', 'van', 'cab', 'mix', 'box', 'maze', 'vine', 'comb', 'civic', 'banana', 'vacuum', 'bounce'];
  var BIGRAMS = ['th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es', 'or', 'te', 'of', 'ed'];
  var TRIGRAMS = ['the', 'and', 'ing', 'ion', 'ent', 'tion', 'her', 'tha', 'nth', 'ere', 'ate', 'ver'];

  var LESSONS = [
    {
      id: 'L01', title: '基准键位 asdf jkl;', keys: 'a s d f j k l ;',
      learn: '左手四指放在 a s d f，右手四指放在 j k l ;，两个拇指管空格。',
      why: '基准键位是全部指法的起点；手指回到这里就能盲打，不用低头看键盘。',
      build: function (rng) {
        return joinChars(HOME, rng, 4, 4) + ' ' + repeat('asdf jkl;', 3) + ' ' + joinChars(HOME, rng, 4, 6);
      }
    },
    {
      id: 'L02', title: '基准键位组合词', keys: 'a s d f j k l ;',
      learn: '只用基准键位拼真实单词，练「同手指连续敲击」与空格。',
      why: '把孤立字母连成词，才能把基准键位从动作变成本能。',
      build: function (rng) { return rng.shuffle(HOME_WORDS).slice(0, 14).join(' '); }
    },
    {
      id: 'L03', title: '上排 qwer uiop', keys: 'q w e r u i o p',
      learn: '左手小指到食指负责 q w e r，右手食指到小指负责 u i o p，敲完立刻回基准位。',
      why: '上排是英文里出现频率最高的区域，靠手指伸展而不是抬手腕去够。',
      build: function (rng) {
        return joinChars(TOP, rng, 4, 4) + ' ' + joinChars(TOP.concat(HOME), rng, 3, 6) + ' ' + joinChars(TOP, rng, 3, 5);
      }
    },
    {
      id: 'L04', title: '上排词与混排', keys: 'q w e r t y u i o p + 基准键位',
      learn: '用上排与基准排混排真实单词，注意 t 与 y 由食指负责。',
      why: 't 和 y 是上排最容易「越指」的两个键，混排能暴露抢指问题。',
      build: function (rng) { return rng.shuffle(TOP_WORDS).slice(0, 12).join(' '); }
    },
    {
      id: 'L05', title: '下排 zxcv bnm', keys: 'z x c v b n m',
      learn: '左手 z x c v、右手 b n m，下排靠指根下沉，手腕不要塌。',
      why: '下排最容易整只手移位；练的是「伸下去还能摸回基准位」。',
      build: function (rng) {
        return joinChars(BOTTOM, rng, 4, 4) + ' ' + joinChars(BOTTOM.concat(HOME), rng, 3, 6) + ' ' + joinChars(BOTTOM, rng, 3, 5);
      }
    },
    {
      id: 'L06', title: '下排词与三段混排', keys: '下排 + 基准排 + 上排',
      learn: '下排单词与三排混排，练手指在三个高度之间稳定切换。',
      why: '真实英文是三排混排的；限定单排的练习无法迁移到实际打字。',
      build: function (rng) {
        return rng.shuffle(BOTTOM_WORDS).slice(0, 10).join(' ') + ' ' + joinChars(ALL_WORDS.filter(function (w) { return w.length <= 4; }), rng, 4, 5);
      }
    },
    {
      id: 'L07', title: '高频双字母组合', keys: 't h e i n r a',
      learn: '专练 th he in er an re 这些高频双字母，追求两个字母之间的无缝衔接。',
      why: '英文中出现最多的不是字母而是组合；把组合打顺，整句速度立刻上一个台阶。',
      build: function (rng) {
        var out = [];
        for (var i = 0; i < 18; i++) out.push(rng.pick(BIGRAMS) + rng.pick(BIGRAMS));
        return out.join(' ');
      }
    },
    {
      id: 'L08', title: '高频三字母与词尾', keys: 'the and ing ion ent tion',
      learn: '专练 the / and / ing / ion / ent / tion 等词尾组合。',
      why: '词尾决定了许多单词的收尾速度，练顺词尾能减少句尾掉速。',
      build: function (rng) {
        var out = [];
        for (var i = 0; i < 14; i++) out.push(rng.pick(TRIGRAMS) + rng.pick(TRIGRAMS));
        return out.join(' ');
      }
    },
    {
      id: 'L09', title: '大小写与 Shift 指法', keys: 'Shift + 字母',
      learn: '小指按住对侧 Shift，另一只手打字母；句首大写、专有名词大写。',
      why: 'Shift 是最容易破坏指法的键；用错手按 Shift 会让整只手移位。',
      build: function () {
        return 'Ada and Ben left Rome in May. I met Dr. Ford near the Nile on a Friday. ' +
          'Our team won the Cup in June. She wrote to Mr. Reed about the Trip.';
      }
    },
    {
      id: 'L10', title: '数字与常用符号', keys: '1-0 . , ; : ? ! - / @ # ( )',
      learn: '数字排用指尖向上够，标点按各自手指分工；符号不需要换手，但需要准。',
      why: '数字与符号在真实文本里不会缺席，练过才不会一遇到就掉速。',
      build: function () {
        return 'Order 12, 34 and 56; ship 7 or 8. Call (555) 010-2030 or 44-77-91. ' +
          'Price: $19.75 @ 3/4 speed #2. Wait! Ready? Yes: go.';
      }
    },
    {
      id: 'L11', title: '标点与空格节奏', keys: '空格与标点',
      learn: '空格与标点都是「字符」，打对同样计入正确字符；练习句读之间的稳定节奏。',
      why: '本 App 的 WPM 把空格与标点算作正确字符，所以它们值得被专门训练。',
      build: function () {
        return 'First, read; then, type. Slow is smooth, and smooth is fast. ' +
          'Keep pace - not panic - and the score will follow, line after line.';
      }
    },
    {
      id: 'L12', title: '综合整句', keys: '完整字符集',
      learn: '用含完整标点的长句综合检验：手指、Shift、数字、标点一起上。',
      why: '课程的终点是真实文本；综合句检验前 11 课能否协同工作。',
      build: function () {
        return 'On Monday, Ms. Hale typed 42 reports and 7 letters before noon; ' +
          'then she paused, stretched her hands, and began again with a steadier rhythm.';
      }
    }
  ];

  function getLesson(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i];
    return LESSONS[0];
  }

  function lessonIndex(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return i;
    return 0;
  }

  function buildLesson(id, seed) {
    var lesson = getLesson(id);
    var rng = new Rng(seed || 20261009);
    return { id: lesson.id, title: lesson.title, learn: lesson.learn, why: lesson.why, keys: lesson.keys, text: lesson.build(rng) };
  }

  /** 高频词训练：按长度分组，逐词高亮由 UI 负责 */
  function buildWords(groupIndex, count, seed) {
    var gi = Math.max(0, Math.min(WORD_GROUPS.length - 1, groupIndex || 0));
    var rng = new Rng(seed || 7717);
    var words = rng.shuffle(WORD_GROUPS[gi].words);
    var n = count || 24;
    var out = [];
    for (var i = 0; i < n; i++) out.push(words[i % words.length]);
    return { group: WORD_GROUPS[gi].name, text: out.join(' ') };
  }

  /** 整句 / 长文训练：tierIndex 0/1/2 对应 120 / 250 / 500 字符档 */
  function buildSentence(tierIndex, seed) {
    var ti = Math.max(0, Math.min(SENTENCE_TIERS.length - 1, tierIndex || 0));
    var rng = new Rng(seed || 4242);
    var tier = SENTENCE_TIERS[ti];
    return { tier: tier.label, text: rng.pick(tier.texts) };
  }

  function buildParagraph(seed) {
    var rng = new Rng(seed || 9091);
    return { text: rng.pick(PARAGRAPHS) };
  }

  /** 节奏训练题源：用难度对应的短词串，方便跟着节拍逐词敲 */
  function buildRhythm(seed) {
    var rng = new Rng(seed || 3131);
    var pool = ALL_WORDS.filter(function (w) { return w.length >= 3 && w.length <= 5; });
    var out = [];
    for (var i = 0; i < 30; i++) out.push(rng.pick(pool));
    return { text: out.join(' ') };
  }

  /**
   * 弱点针对性练习：只包含指定弱点键与易错字母对。
   * @param {Array<string>} keys 弱点键（小写字符）
   * @param {Array<string>} pairs 弱点字母对
   */
  function buildWeaknessDrill(keys, pairs, seed) {
    var rng = new Rng(seed || 5150);
    var keyList = (keys && keys.length) ? keys.slice(0, 6) : ['a', 's', 'd', 'f'];
    var pairList = (pairs && pairs.length) ? pairs.slice(0, 4) : ['th', 'he'];
    var words = ALL_WORDS.filter(function (w) {
      var hitKey = false, hitPair = false, i;
      for (i = 0; i < keyList.length; i++) if (w.indexOf(keyList[i]) !== -1) hitKey = true;
      for (i = 0; i < pairList.length; i++) if (w.indexOf(pairList[i]) !== -1) hitPair = true;
      return hitKey || hitPair;
    });
    if (words.length < 8) words = ALL_WORDS.slice(0, 40);
    var out = [];
    for (var i = 0; i < 20; i++) out.push(rng.pick(words));
    // 再补一段纯组合练习，保证弱点键的重复次数足够
    var drill = [];
    for (var g = 0; g < 6; g++) {
      var s = '';
      for (var j = 0; j < 5; j++) s += rng.pick(keyList);
      drill.push(s);
    }
    return {
      text: drill.join(' ') + ' ' + out.join(' '),
      description: '针对练习：弱点键 ' + keyList.join(' ') + '；易错组合 ' + pairList.join(' ')
    };
  }

  /** 错题本重练：把打错的单词拼成练习串 */
  function buildMistakeDrill(words, seed) {
    var rng = new Rng(seed || 6161);
    var list = (words && words.length) ? words.slice() : [];
    if (!list.length) list = ALL_WORDS.slice(0, 30);
    var out = [];
    for (var i = 0; i < 24; i++) out.push(rng.pick(list));
    return { text: out.join(' ') };
  }

  /** 按自适应等级挑一条合适的默认练习生成器 */
  function buildForLevel(level, seed) {
    var lv = Math.min(5, Math.max(1, level || 1));
    if (lv === 1) return { kind: 'lesson', lessonId: 'L01', seed: seed };
    if (lv === 2) return { kind: 'words', groupIndex: 0, seed: seed };
    if (lv === 3) return { kind: 'sentence', tierIndex: 0, seed: seed };
    if (lv === 4) return { kind: 'sentence', tierIndex: 1, seed: seed };
    return { kind: 'sentence', tierIndex: 2, seed: seed };
  }

  KeyFlow.Lessons = {
    Rng: Rng,
    HOME: HOME, TOP: TOP, BOTTOM: BOTTOM,
    WORD_GROUPS: WORD_GROUPS,
    ALL_WORDS: ALL_WORDS,
    SENTENCE_TIERS: SENTENCE_TIERS,
    PARAGRAPHS: PARAGRAPHS,
    list: LESSONS,
    getLesson: getLesson,
    lessonIndex: lessonIndex,
    buildLesson: buildLesson,
    buildWords: buildWords,
    buildSentence: buildSentence,
    buildParagraph: buildParagraph,
    buildRhythm: buildRhythm,
    buildWeaknessDrill: buildWeaknessDrill,
    buildMistakeDrill: buildMistakeDrill,
    buildForLevel: buildForLevel,
    wordCount: ALL_WORDS.length
  };
})(window);
