// src/resident-status.test.js
// 居民狀態判定的測試

import assert from 'node:assert/strict';
import { classifyResident, summarizeTown } from './resident-status.js';

// 固定的測試時間，不依賴真實現在時間
const NOW = Date.parse('2026-01-15T12:00:00.000Z');
const OPTIONS = { now: NOW, stuckMinutes: 30 };

const resident = (id) => ({
  id,
  name: `居民${id}`,
  role: 'worker',
  status: 'idle',
  xp: 0,
});

const task = (id, assignee, extra = {}) => ({
  id,
  title: `任務${id}`,
  status: 'claimed',
  assignee,
  progress: 40,
  comments: [],
  ...extra,
});

const logEntry = (target, time) => ({
  who: 'r1',
  action: 'update',
  target,
  time,
  detail: '',
});

const makeState = (residents, tasks = [], log = []) => ({
  residents,
  tasks,
  log,
});

// 案例 1：沒有 claimed 任務時為閒置
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1', { status: 'done' })],
  );
  assert.deepEqual(classifyResident(state.residents[0], state, OPTIONS), {
    residentId: 'r1',
    state: 'idle',
    badge: '○',
    label: '閒著',
    taskId: null,
    taskTitle: null,
    progress: null,
    stuckForMinutes: null,
  });
}

// 案例 2：近期有活動為忙碌
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1')],
    [logEntry('t1', '2026-01-15T11:50:00.000Z')],
  );
  assert.deepEqual(classifyResident(state.residents[0], state, OPTIONS), {
    residentId: 'r1',
    state: 'busy',
    badge: '⚙',
    label: '忙碌中',
    taskId: 't1',
    taskTitle: '任務t1',
    progress: 40,
    stuckForMinutes: null,
  });
}

// 案例 3：逾時為卡住，分鐘數無條件捨去
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1')],
    [logEntry('t1', '2026-01-15T11:14:30.000Z')],
  );
  const result = classifyResident(state.residents[0], state, OPTIONS);
  assert.equal(result.state, 'stuck');
  assert.equal(result.badge, '!');
  assert.equal(result.label, '卡住');
  assert.equal(result.stuckForMinutes, 45);
}

// 案例 4：剛好等於 stuckMinutes 算卡住
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1', { comments: [{ time: '2026-01-15T11:30:00.000Z' }] })],
  );
  const result = classifyResident(state.residents[0], state, OPTIONS);
  assert.equal(result.state, 'stuck');
  assert.equal(result.stuckForMinutes, 30);
}

// 案例 5：沒有任何活動紀錄算忙碌
{
  const state = makeState([resident('r1')], [task('t1', 'r1')]);
  const result = classifyResident(state.residents[0], state, OPTIONS);
  assert.equal(result.state, 'busy');
  assert.equal(result.stuckForMinutes, null);
}

// 案例 6：comments 比 log 新時以 comments 為準
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1', { comments: [{ time: '2026-01-15T11:55:00.000Z' }] })],
    [logEntry('t1', '2026-01-15T09:00:00.000Z')],
  );
  assert.equal(
    classifyResident(state.residents[0], state, OPTIONS).state,
    'busy',
  );
}

// 案例 7：無效時間會被忽略，非數字進度視為 0
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1', { progress: NaN, comments: [{ time: '不是時間' }] })],
  );
  const result = classifyResident(state.residents[0], state, OPTIONS);
  assert.equal(result.state, 'busy');
  assert.equal(result.progress, 0);
}

// 案例 8：多個 claimed 任務取第一項
{
  const state = makeState(
    [resident('r1')],
    [task('t1', 'r1'), task('t2', 'r1')],
  );
  assert.equal(
    classifyResident(state.residents[0], state, OPTIONS).taskId,
    't1',
  );
}

// 供彙整測試使用的混合狀態
const townState = makeState(
  [resident('r1'), resident('r2'), resident('r3'), resident('r4'), resident('r5')],
  [task('t2', 'r2'), task('t3', 'r3'), task('t4', 'r4'), task('t5', 'r5')],
  [
    logEntry('t3', '2026-01-15T10:00:00.000Z'),
    logEntry('t5', '2026-01-15T11:00:00.000Z'),
  ],
);

// 案例 9：計數、排序與摘要文字
{
  const summary = summarizeTown(townState, OPTIONS);
  assert.equal(summary.total, 5);
  assert.equal(summary.busy, 2);
  assert.equal(summary.idle, 1);
  assert.equal(summary.stuck, 2);
  assert.equal(summary.summaryText, '忙 2 / 閒 1 / 卡住 2');
  assert.deepEqual(
    summary.residents.map((item) => item.residentId),
    ['r3', 'r5', 'r2', 'r4', 'r1'],
  );
}

// 案例 10：沒有卡住時摘要不出現卡住字樣
{
  const state = makeState([resident('r1'), resident('r2')], [task('t1', 'r1')]);
  const summary = summarizeTown(state, OPTIONS);
  assert.equal(summary.summaryText, '忙 1 / 閒 1');
  assert.doesNotMatch(summary.summaryText, /卡住/);
}

// 案例 11：不修改輸入
{
  const snapshot = structuredClone(townState);
  classifyResident(townState.residents[2], townState, OPTIONS);
  summarizeTown(townState, OPTIONS);
  assert.deepEqual(townState, snapshot);
}

// 案例 12：null 與缺欄位的防呆
{
  assert.equal(classifyResident(null, townState, OPTIONS).state, 'idle');
  assert.equal(classifyResident(undefined, null, OPTIONS).residentId, null);
  assert.equal(classifyResident(resident('r1'), {}, OPTIONS).state, 'idle');
  assert.deepEqual(summarizeTown(null, OPTIONS), {
    total: 0,
    busy: 0,
    idle: 0,
    stuck: 0,
    summaryText: '忙 0 / 閒 0',
    residents: [],
  });
}

console.log('resident-status tests ok');
