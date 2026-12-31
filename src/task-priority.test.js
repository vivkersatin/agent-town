// Claude 網頁版 2026-12-31 交件（每日雙派工②），小妹實跑測試驗收。
import assert from 'node:assert/strict';
import { scoreTask, sortTasks, visibleTasks } from './task-priority.js';

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;
const task = (id, status, extra = {}) => ({ id, status, createdAt: NOW - HOUR, ...extra });
const ids = (list) => list.map((t) => t.id);
const score = (status, extra) => scoreTask(task('x', status, extra), NOW);

// 狀態級距：即使低狀態的 priority 最高、等待最久，也不得超過高狀態
const old = { priority: 2, createdAt: 0 };
const fresh = { priority: 0, createdAt: NOW };
assert.ok(score('doing', fresh) > score('blocked', old));
assert.ok(score('blocked', fresh) > score('todo', old));
assert.ok(score('todo', fresh) > score('done', old));


// priority 優先於等待時間
assert.ok(score('todo', { priority: 1, createdAt: NOW }) > score('todo', { priority: 0, createdAt: 0 }));

// 等待加分遞增且有上限
assert.ok(score('todo', { createdAt: NOW - 2 * HOUR }) > score('todo'));
assert.equal(score('todo', { createdAt: NOW - 100 * HOUR }), score('todo', { createdAt: 0 }));

// 缺欄位與非法值不 throw
assert.doesNotThrow(() => [null, undefined, 1, 'a', {}].forEach((t) => scoreTask(t, NOW)));
assert.ok(Number.isFinite(scoreTask({ status: 'toString', priority: NaN, createdAt: 'bad' }, NaN)));
assert.equal(score('todo', { priority: 99 }), score('todo', { priority: 0 }));

// 排序、不修改原陣列、非陣列輸入
const input = [task('done', 'done'), task('doing', 'doing'), task('todo', 'todo')];
assert.deepEqual(ids(sortTasks(input, NOW)), ['doing', 'todo', 'done']);
assert.deepEqual(ids(input), ['done', 'doing', 'todo']);

assert.deepEqual(sortTasks(null, NOW), []);
assert.deepEqual(visibleTasks({}, NOW), []);

// 24 小時規則
const mixed = [
  task('recent', 'todo', { createdAt: NOW - 24 * HOUR }),
  task('expired', 'todo', { createdAt: NOW - 24 * HOUR - 1 }),
  task('future', 'todo', { createdAt: NOW + HOUR }),
  { id: 'untimed', status: 'done' },
  { id: 'doing', status: 'doing' },
  task('blocked', 'blocked', { createdAt: 0 }),
  null,
];
assert.deepEqual(ids(visibleTasks(mixed, NOW)), ['doing', 'blocked', 'recent']);

// 數量上限

const many = Array.from({ length: 15 }, (_, i) => task(i, 'todo'));
assert.equal(visibleTasks(many, NOW).length, 10);
assert.equal(visibleTasks(many, NOW, 3).length, 3);
assert.equal(visibleTasks(many, NOW, 0).length, 0);

console.log('task-priority ok');
