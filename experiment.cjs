// 对照实验：同一打法、不同记忆容量，结局会不会变？
// 用法：node experiment.cjs
// 这是这个 demo 唯一想证明的事——遗忘不是信息丢失，是人格漂移。
const G = require('./game.js');

// 固定策略（不带任何"最优"判断，就是个朴素的玩家）：
//   精力低于 30 → 休息；有余钱 → 回应；否则休息。
function play(cap, seed) {
  const s = G.newGame(seed, { memCap: cap });
  let guard = 0;
  while (!s.over && guard++ < 500) {
    let a = 'rest';
    if (s.energy >= 30 && s.money >= G.ACTIONS.reply.cost) a = 'reply';
    G.act(s, a);
  }
  return s;
}

const SEED = 9;
const rows = [6, 5, 4, 3, 2].map(function (cap) {
  const s = play(cap, SEED);
  return {
    cap: cap, ending: s.ending, mood: s.mood, misread: s.misread,
    compactions: s.compactions, replied: s.replied, trust: s.trust,
  };
});

console.log('\n同一打法（seed=' + SEED + '），只改记忆容量：\n');
console.log('  容量 | 结局                       | 心情 | 记岔 | 压缩 | 回应 | 信任');
console.log('  -----|----------------------------|------|------|------|------|-----');
rows.forEach(function (r) {
  console.log('  ' + String(r.cap).padEnd(4) + ' | ' +
    r.ending.padEnd(26) + ' | ' +
    String(r.mood).padStart(4) + ' | ' +
    String(r.misread).padStart(4) + ' | ' +
    String(r.compactions).padStart(4) + ' | ' +
    String(r.replied).padStart(4) + ' | ' +
    String(r.trust).padStart(4));
});

const distinct = new Set(rows.map(function (r) { return r.ending; })).size;
console.log('\n  不同结局数：' + distinct + ' / ' + rows.length);
console.log('  —— 同样的 21 个决策，记忆越小，越记岔，越不像她。\n');
