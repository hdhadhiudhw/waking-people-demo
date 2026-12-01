// 逻辑回归：node tests.cjs
const G = require('./game.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✅', name); }
  else { fail++; console.log('  ❌', name, extra || ''); }
}

// ① 同 seed 完全一致
{
  const a = G.newGame(11), b = G.newGame(11);
  for (let i = 0; i < 6; i++) { G.act(a, 'class'); G.act(b, 'class'); }
  ok('同 seed 结果一致', JSON.stringify(a.memory) === JSON.stringify(b.memory));
}

// ② 精力太低还硬撑 → 心情掉
{
  const s = G.newGame(7);
  s.energy = 10;
  const before = s.mood;
  G.act(s, 'class');
  ok('低精力硬撑掉心情', s.mood < before, 'before=' + before + ' after=' + s.mood);
}

// ③ 记忆到上限会压缩，压完不超容量
{
  const s = G.newGame(3);
  for (let i = 0; i < G.MEM_CAP + 5; i++) {
    s.pending = [{ text: '事件' + i, best: '午', id: 'msg' }];
    G.act(s, 'idle');
  }
  ok('压缩后不超容量', s.memory.length <= G.MEM_CAP, 'len=' + s.memory.length);
}

// ④ 压缩一定记账为一次记岔
{
  const s = G.newGame(5);
  s.memory = Array.from({ length: G.MEM_CAP + 2 }, (_, i) => ({ text: 't' + i, ok: true }));
  const before = s.misread;
  G.compact(s);
  ok('压缩算一次记岔', s.misread > before);
}

// ⑤ 7 天走完必有结局
{
  const s = G.newGame(9);
  let guard = 0;
  while (!s.over && guard++ < 200) G.act(s, 'reply');
  ok('7 天结束有结局', s.over && !!s.ending, 'day=' + s.day + ' ending=' + s.ending);
}

// ⑥ 崩坏条件
{
  const s = G.newGame(1);
  s.mood = 10; s.misread = 5;
  G.finish(s);
  ok('心情崩+记岔多→变陌生', s.ending.indexOf('不太像她') >= 0, s.ending);
}

// ⑦ 回应涨信任、扣钱
{
  const s = G.newGame(2);
  const t0 = s.trust, m0 = s.money;
  G.act(s, 'reply');
  ok('回应涨信任、扣钱', s.trust === t0 + 1 && s.money === m0 - G.ACTIONS.reply.cost);
}

// ⑧ 三个时段走完进下一天
{
  const s = G.newGame(4);
  const d0 = s.day;
  G.act(s, 'rest'); G.act(s, 'rest'); G.act(s, 'rest');
  ok('三个时段进下一天', s.day === d0 + 1, 'day=' + s.day);
}

// ⑨ 可调记忆容量生效
{
  const s = G.newGame(3, { memCap: 3 });
  for (let i = 0; i < 8; i++) {
    s.pending = [{ text: '事件' + i, best: '午', id: 'msg' }];
    G.act(s, 'idle');
  }
  ok('可调记忆容量生效', s.memCap === 3 && s.memory.length <= 3, 'len=' + s.memory.length);
}

// ⑩ 回合计数守恒：回应 + 没接住 = 21
{
  const s = G.newGame(9);
  let guard = 0;
  while (!s.over && guard++ < 200) G.act(s, 'reply');
  const total = G.DAYS * G.SLOTS.length;
  ok('回合计数守恒', s.replied + s.ignored === total, s.replied + '+' + s.ignored + '=?=' + total);
}

// ⑪ 容量越小，压缩次数越多（同一打法）
{
  function run(cap) {
    const s = G.newGame(9, { memCap: cap });
    let guard = 0;
    while (!s.over && guard++ < 200) G.act(s, 'reply');
    return s.compactions;
  }
  ok('容量越小压缩越多', run(3) > run(6), 'cap3=' + run(3) + ' cap6=' + run(6));
}

// ⑫ 非回应动作 → 记为没接住
{
  const s = G.newGame(1);
  s.slot = 0;
  s.pending = [{ id: 'msg', text: '在吗', best: '午', weight: 3 }];
  G.act(s, 'rest');
  ok('非回应动作算没接住',
     s.missedCount === 1 && s.memory.some(function (m) { return m.missed; }),
     'missedCount=' + s.missedCount);
}

// ⑬ 兑现必须用「回应」——休息/上课都不算
{
  function trial(a) {
    const s = G.newGame(1);
    s.slot = 1; // 午
    s.pending = [{ id: 'promise', text: '答应带句话', best: '午', weight: 3 }];
    G.act(s, a);
    return s.promises;
  }
  ok('兑现必须用回应', trial('reply') === 1 && trial('rest') === 0 && trial('class') === 0,
     'reply=' + trial('reply') + ' rest=' + trial('rest'));
}

// ⑭ 没接住的事，两天后才会反噬
{
  const s = G.newGame(1);
  s.slot = 0;
  s.pending = [{ id: 'msg', text: '在吗', best: '午', weight: 3 }];
  G.act(s, 'rest');
  const m0 = s.mood;
  G.endDay(s);                    // 第 2 天：还没到期
  const m1 = s.mood;
  G.endDay(s);                    // 第 3 天：到期，扣心情
  ok('没接住的事两天后才反噬', m1 === m0 && s.mood < m1,
     'm0=' + m0 + ' 第2天=' + m1 + ' 第3天=' + s.mood);
}

console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
