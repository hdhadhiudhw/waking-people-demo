// 《醒着的人》核心逻辑
// 浏览器：经典脚本，挂到 window.Game；Node：module.exports
// 为什么不用 ES module：双击打开 index.html 时，file:// 下 type=module 会被浏览器拦掉。

(function (root) {
  const SLOTS = ['早', '午', '晚'];
  const MEM_CAP = 6;
  const DAYS = 7;

  const ACTIONS = {
    class: { name: '上课', cost: 0, energy: -18, mood: +2, gain: 'knowledge' },
    reply: { name: '回应', cost: 3, energy: -8, mood: +6, gain: 'trust' },
    rest: { name: '休息', cost: 0, energy: +22, mood: +1, gain: 'none' },
    idle: { name: '发呆', cost: 0, energy: +6, mood: -2, gain: 'none' },
  };

  const EVENTS = [
    { id: 'msg', text: '有人发来一句「在吗」', best: '午', weight: 3 },
    { id: 'ask', text: '她想讲今天看到的东西', best: '晚', weight: 3 },
    { id: 'mood', text: '她说有点闷，没说什么事', best: '晚', weight: 2 },
    { id: 'promise', text: '她答应过要给谁带句话', best: '午', weight: 3 },
  ];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v) { return Math.max(0, Math.min(100, v)); }

  function newGame(seed, opts) {
    seed = seed === undefined ? 7 : seed;
    const memCap = (opts && opts.memCap) || MEM_CAP;
    const s = {
      seed, rng: mulberry32(seed), day: 1, slot: 0,
      memCap,
      mood: 60, energy: 70, trust: 0, money: 30, knowledge: 0,
      memory: [], misread: 0, promises: 0, pending: [], log: [],
      replied: 0, ignored: 0, compactions: 0,
      missedPending: [], missedCount: 0,
      over: false, ending: null,
    };
    s.pending = [rollEvent(s)];
    return s;
  }

  function rand(s) { return s.rng(); }

  function rollEvent(s) {
    if (rand(s) > 0.75) return null;
    const total = EVENTS.reduce(function (a, e) { return a + e.weight; }, 0);
    let r = rand(s) * total;
    for (let i = 0; i < EVENTS.length; i++) {
      r -= EVENTS[i].weight;
      if (r <= 0) return Object.assign({}, EVENTS[i]);
    }
    return Object.assign({}, EVENTS[0]);
  }

  function push(s, t) { s.log.push('第' + s.day + '天 ' + SLOTS[s.slot] + '｜' + t); }

  function act(s, actionId) {
    if (s.over) return s;
    const a = ACTIONS[actionId];
    if (!a) return s;

    s.energy = clamp(s.energy + a.energy);
    s.mood = clamp(s.mood + a.mood);
    s.money -= a.cost;
    if (a.gain === 'trust') s.trust += 1;
    if (a.gain === 'knowledge') s.knowledge += 1;

    if (s.energy < 20 && actionId !== 'rest') {
      s.mood = clamp(s.mood - 6);
      push(s, '她太累了，你还在安排她做事。');
    }

    const ev = s.pending.shift();
    if (ev) {
      // "接住"只有一个动作：回应。上课/休息/发呆都是"她说了，你不在"。
      const caught = actionId === 'reply';

      // 进来时是清楚的（ok=true）。她会记岔，只可能是因为后来被压掉了。
      // 这是整份设计的立论：遗忘不是"信息丢失"，是"人格漂移"。
      s.memory.push({
        text: ev.text, ok: true, missed: !caught, day: s.day, slot: SLOTS[s.slot],
      });

      if (!caught) {
        s.missedCount += 1;
        // 没接住的事不会消失——两天后会再被提起，那才是代价。
        s.missedPending.push({ text: ev.text, day: s.day });
        push(s, '她说了件事，你没接住。');
      }

      if (ev.id === 'promise' && caught && SLOTS[s.slot] === ev.best) {
        s.promises += 1;
        s.mood = clamp(s.mood + 5);
        push(s, '那件答应的事，办到了。');
      }
    }

    if (s.memory.length > s.memCap) compact(s);

    if (actionId === 'reply') s.replied += 1;
    else s.ignored += 1;

    s.slot += 1;
    if (s.slot >= SLOTS.length) {
      endDay(s);
    } else {
      // 每个时段都可能来一件事——不是每天一件。
      // 只有这样"在她希望的时段回应才算接住"这条机制才成立：
      // 事件总在它自己的时段里被消费，时机才有意义。
      s.pending = [rollEvent(s)];
    }
    return s;
  }

  function compact(s) {
    const cap = s.memCap || MEM_CAP;
    if (s.memory.length <= cap) return s;
    // 整段折叠成一句，而不是只挤掉最早的一条。
    // 理由：只挤掉一条的话，"每天多来一件事"就会触发一次压缩，
    // 压缩次数只跟事件总数有关，跟记忆容量几乎无关——容量这个变量就废了。
    // 折叠全部之后，容量越小，折叠得越频繁，记岔才真的由容量驱动。
    const gone = s.memory.splice(0);
    const blurred = gone.filter(function (m) { return m.ok; }).length;
    s.memory.push({
      text: '有一段日子记不清了（' + gone.length + ' 件，其中 ' + blurred + ' 件本来记得）',
      ok: false, day: s.day, slot: SLOTS[s.slot], blur: true,
    });
    s.misread += 1;
    s.compactions += 1;
    push(s, '记忆满了，压掉 ' + gone.length + ' 件。');
    return s;
  }

  function endDay(s) {
    s.day += 1;
    s.slot = 0;
    s.energy = clamp(s.energy + 15);
    if (s.money < 0) s.mood = clamp(s.mood - 10);

    // 没接住的事，两天后会再被提起。这时的代价不是"当时没回"，
    // 是"她记着，你没在场"。
    const due = s.missedPending.filter(function (m) { return s.day - m.day >= 2; });
    s.missedPending = s.missedPending.filter(function (m) { return s.day - m.day < 2; });
    due.forEach(function (m) {
      s.mood = clamp(s.mood - 4);
      push(s, '她提起「' + m.text + '」，又没等到你。');
    });

    if (s.day > DAYS) finish(s);
    else s.pending = [rollEvent(s)];
  }

  function finish(s) {
    s.over = true;
    if (s.mood < 30 || s.misread >= 4) s.ending = '她变得不太像她了';
    else if (s.mood >= 60 && s.trust >= 3 && s.promises >= 2) s.ending = '她还是她，而且过得下去';
    else s.ending = '日子过下来了，但有些话没接住';
    return s;
  }

  function peek(s) { return s.pending[0] || null; }

  const api = { SLOTS, MEM_CAP, DAYS, ACTIONS, EVENTS, newGame, act, compact, endDay, finish, peek, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
