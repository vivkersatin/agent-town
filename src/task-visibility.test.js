import assert from 'node:assert/strict';
import { lastTaskActivity, selectVisibleTasks } from './task-visibility.js';

const NOW = Date.parse('2026-06-15T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(NOW - hours * HOUR).toISOString();
const task = (id, status, hours) => ({
  id,
  status,
  comments: hours === undefined ? [] : [{ time: ago(hours) }],
});
const ids = (list) => list.map((t) => t.id);
const select = (tasks, options = {}) => selectVisibleTasks(tasks, { now: NOW, ...options });

// 1. 剛好 24 小時的已完成任務要顯示
assert.deepEqual(ids(select([task('a', 'done', 24)])), ['a']);

// 2. 超過 24 小時（即使只多 1 毫秒）要隱藏
{
  const old = {
    id: 'a',
    status: 'done',
    comments: [{ time: new Date(NOW - 24 * HOUR - 1).toISOString() }],
  };
  assert.deepEqual(select([old]), []);
}

// 3. 沒有時間戳的已完成任務要隱藏
assert.deepEqual(select([task('a', 'done'), task('b', 'returned')]), []);

// 4. 未完成任務不論多舊或有無時間戳都顯示，並維持原順序排在前面
assert.deepEqual(
  ids(select([task('d', 'done', 1), task('old', 'doing', 999), task('none', 'todo')])),
  ['old', 'none', 'd'],
);

// 5. log 時間可以讓留言過舊的已完成任務重新顯示
assert.deepEqual(
  ids(select([task('a', 'done', 100)], { log: [{ target: 'a', time: ago(2) }] })),
  ['a'],
);

// 6. lastTaskActivity 取留言與 log 的最大值
assert.equal(
  lastTaskActivity(task('a', 'done', 5), [
    { target: 'a', time: ago(3) },
    { target: 'b', time: ago(1) },
  ]),
  NOW - 3 * HOUR,
);

// 7. 無效時間字串要忽略
{
  const mixed = { id: 'a', comments: [{ time: 'not-a-date' }, { time: ago(4) }, {}, null] };
  assert.equal(lastTaskActivity(mixed), NOW - 4 * HOUR);
  assert.equal(lastTaskActivity({ id: 'b', comments: [{ time: 'bad' }] }), null);
}

// 8. 空任務或 comments 非陣列時不丟錯
assert.equal(lastTaskActivity(null), null);
assert.equal(lastTaskActivity(undefined), null);
assert.equal(lastTaskActivity({ id: 'a', comments: 'oops' }), null);

// 9. 非陣列輸入回傳空陣列
for (const input of [undefined, null, {}, 'tasks', 42]) {
  assert.deepEqual(selectVisibleTasks(input), []);
}

// 10. 不修改輸入陣列與任務物件
{
  const input = [task('b', 'done', 5), task('a', 'done', 1), task('c', 'todo')];
  const snapshot = structuredClone(input);
  for (const item of input) {
    Object.freeze(item.comments);
    Object.freeze(item);
  }
  Object.freeze(input);

  const result = select(input);
  assert.deepEqual(input, snapshot);
  assert.notEqual(result, input);
}

// 11. 已完成任務依新到舊排序，並受 maxFinished 限制
{
  const tasks = [task('c', 'done', 3), task('a', 'returned', 1), task('b', 'done', 2)];
  assert.deepEqual(ids(select(tasks, { maxFinished: 2 })), ['a', 'b']);
}

// 12. 預設最多顯示 10 件已完成任務，未完成任務不占名額
{
  const tasks = Array.from({ length: 12 }, (_, i) => task(`d${i}`, 'done', i));
  const result = select([...tasks, task('open', 'todo')]);
  assert.equal(result.length, 11);
  assert.equal(result[0].id, 'open');
  assert.equal(result.at(-1).id, 'd9');
}

// 13. 重複 id 只保留第一次出現者
{
  const first = task('a', 'todo');
  const result = select([first, task('a', 'done', 1)]);
  assert.equal(result.length, 1);
  assert.equal(result[0], first);
}

// 14. 沒有 id 的任務不做去重
assert.equal(
  select([task(undefined, 'todo'), task(undefined, 'todo'), task(null, 'todo')]).length,
  3,
);

// 15. 支援自訂 windowHours
{
  const tasks = [task('a', 'done', 2), task('b', 'done', 30)];
  assert.deepEqual(ids(select(tasks, { windowHours: 1 })), []);
  assert.deepEqual(ids(select(tasks, { windowHours: 48 })), ['a', 'b']);
}

// 16. 沒有 id 的任務不比對 log
{
  const log = [{ time: ago(1) }, { target: null, time: ago(1) }];
  assert.equal(lastTaskActivity({ status: 'done' }, log), null);
  assert.equal(lastTaskActivity({ id: null, status: 'done' }, log), null);
  assert.deepEqual(select([{ status: 'done' }], { log }), []);
}

console.log('task-visibility tests ok');
