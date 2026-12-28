import assert from 'node:assert/strict';
import { buildTownSnapshot, formatActivity } from './activity-feed.js';

const at = (minute) => `2026-01-01T00:${String(minute).padStart(2, '0')}:00.000Z`;

// 深度凍結：任何對 state 的寫入都會在 ES module 中拋出錯誤
function deepFreeze(value) {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

const state = deepFreeze({
  residents: [
    { id: 'r1', name: 'Qwen', role: 'writer', status: 'idle', xp: 90 },
    { id: 'r2', name: 'Claude', role: 'engineer', status: 'busy', xp: 50 },
    { id: 'r3', name: 'Gemini', role: 'designer', status: 'busy', xp: 70 },
    { id: 'r4', name: 'Mika', role: '園丁', status: 'idle', xp: 10 },
  ],
  tasks: [
    { id: 't1', title: '修登入頁', status: 'claimed', assignee: 'r2', progress: 60, comments: [] },
    { id: 't2', title: '畫圖示', status: 'claimed', assignee: 'r3', progress: 20, comments: [] },
    { id: 't3', title: '寫公告', status: 'open', assignee: null, progress: 0, comments: [] },
    { id: 't4', title: '改首頁', status: 'returned', assignee: null, progress: 40, returnedBy: 'r1' },
    { id: 't5', title: '舊任務', status: 'done', assignee: 'r1', progress: 100, comments: [] },
  ],
  log: [
    { who: 'r2', action: 'claim', target: 't1', time: at(2) },
    { who: 'r1', action: 'complete', target: 't5', time: at(5) },
    { who: 'r2', action: 'progress', target: 't1', time: at(3), detail: 60 },
  ],
  seq: 3,
});

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const snap = buildTownSnapshot(state);

test('counts 與 busy/idle 分組', () => {
  assert.deepEqual(snap.counts, {
    residents: 4, busy: 2, idle: 2, openTasks: 1, claimedTasks: 2, doneTasks: 1, returnedTasks: 1,
  });
  assert.deepEqual(snap.idleResidents.map((r) => r.id), ['r1', 'r4']);
});

test('居民排序：busy 在前，再依 xp', () => {
  assert.deepEqual(snap.residents.map((r) => r.id), ['r3', 'r2', 'r1', 'r4']);
});

test('headline 與 currentTask', () => {
  assert.equal(snap.residents[0].headline, 'Gemini 正在做設計：畫圖示（20%）');
  assert.equal(snap.residents[1].headline, 'Claude 正在寫程式：修登入頁（60%）');
  assert.equal(snap.residents[2].headline, 'Qwen 閒著，等派工');
  assert.equal(snap.residents[2].currentTask, null);
});

test('未知 role 原樣顯示；busy 但無任務', () => {
  const s = {
    residents: [
      { id: 'a', name: 'Mika', role: '園丁', status: 'busy', xp: 0 },
      { id: 'b', name: 'Bo', role: 'engineer', status: 'busy', xp: 0 },
    ],
    tasks: [{ id: 't', title: '澆花', status: 'claimed', assignee: 'a', progress: 5 }],
  };
  const [a, b] = buildTownSnapshot(s).residents;
  assert.equal(a.headline, 'Mika 正在園丁：澆花（5%）');
  assert.equal(b.headline, 'Bo 忙碌中');
});

test('doingNow', () => {
  assert.deepEqual(snap.doingNow.map((d) => [d.residentName, d.taskId, d.progress]),
    [['Gemini', 't2', 20], ['Claude', 't1', 60]]);
});

test('waitingTasks 含 open 與 returned', () => {
  assert.deepEqual(snap.waitingTasks.map((t) => [t.id, t.status]),
    [['t3', 'open'], ['t4', 'returned']]);
});

test('recentActivity 由新到舊並受 limit 限制', () => {
  assert.deepEqual(snap.recentActivity.map((a) => a.time), [at(5), at(3), at(2)]);
  assert.equal(buildTownSnapshot(state, { recentLimit: 2 }).recentActivity.length, 2);
  assert.deepEqual(buildTownSnapshot(state, { recentLimit: 0 }).recentActivity, []);
});

test('formatActivity 各 action', () => {
  const format = (action, detail) => formatActivity({ who: 'r2', action, target: 't1', detail }, state);
  assert.equal(format('create'), 'Claude 建立了任務「修登入頁」');
  assert.equal(format('claim'), 'Claude 認領了任務「修登入頁」');
  assert.equal(format('progress', 60), 'Claude 更新了「修登入頁」的進度：60%');
  assert.equal(format('complete'), 'Claude 完成了任務「修登入頁」');
  assert.equal(format('return', '規格不清'), 'Claude 退回了任務「修登入頁」：規格不清');
  assert.equal(format('tick'), '小鎮時間前進了一步');
  assert.equal(format('dance'), 'Claude 執行了「dance」動作（對象：修登入頁）');
});

test('查不到 id 或資料缺漏時不丟例外', () => {
  assert.equal(formatActivity({ who: 'x9', action: 'claim', target: 't9' }, state), 'x9 認領了任務「t9」');
  assert.equal(formatActivity(undefined, undefined), '系統 執行了「未知」動作');
});

test('state 不被修改，回傳值與 state 脫鉤', () => {
  const copy = structuredClone(state);
  const before = JSON.stringify(copy);
  const result = buildTownSnapshot(copy);
  result.residents[0].name = '改名';
  result.waitingTasks[0].title = '改標題';
  assert.equal(JSON.stringify(copy), before);
});

test('空 state', () => {
  for (const empty of [{ residents: [], tasks: [], log: [], seq: 0 }, {}, undefined]) {
    const result = buildTownSnapshot(empty);
    assert.ok(Object.values(result.counts).every((n) => n === 0));
    assert.deepEqual(result.residents, []);
    assert.deepEqual(result.recentActivity, []);
  }
});

for (const [name, fn] of cases) {
  try {
    fn();
  } catch (error) {
    console.error(`失敗：${name}`);
    throw error;
  }
}
console.log(`全部通過：${cases.length} 個案例`);
