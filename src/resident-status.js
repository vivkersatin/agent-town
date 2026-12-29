// Claude 2026-12-29 交件（每日派工），小妹實跑測試驗收。
// src/resident-status.js
// 居民狀態判定：純函數，不修改輸入，無外部依賴

const MS_PER_MINUTE = 60_000;

// 排序權重：卡住最前，其次忙碌，最後閒置
const STATE_ORDER = { stuck: 0, busy: 1, idle: 2 };

// 非陣列一律視為空陣列
const toArray = (value) => (Array.isArray(value) ? value : []);

// 閒置狀態的回傳形狀
const idleResult = (residentId) => ({
  residentId,
  state: 'idle',
  badge: '○',
  label: '閒著',
  taskId: null,
  taskTitle: null,
  progress: null,
  stuckForMinutes: null,
});

// 取得任務最後活動時間（毫秒）；沒有任何有效時間則回傳 null
function lastActivityTime(task, log) {
  const commentTimes = toArray(task.comments).map((comment) => comment?.time);

  // 任務沒有 id 時不比對 log，避免誤配到沒有 target 的紀錄
  const logTimes =
    task.id == null
      ? []
      : toArray(log)
          .filter((entry) => entry?.target === task.id)
          .map((entry) => entry.time);

  return [...commentTimes, ...logTimes].reduce((latest, time) => {
    const ms = typeof time === 'string' ? Date.parse(time) : NaN;
    if (!Number.isFinite(ms)) return latest;
    return latest === null || ms > latest ? ms : latest;
  }, null);
}

// 判定單一居民目前的狀態
export function classifyResident(
  resident,
  state,
  { now = Date.now(), stuckMinutes = 30 } = {},
) {
  const residentId = resident?.id ?? null;
  if (residentId === null) return idleResult(null);

  // 多個進行中任務時取第一項
  const task = toArray(state?.tasks).find(
    (item) => item?.assignee === residentId && item.status === 'claimed',
  );
  if (!task) return idleResult(residentId);

  const lastActivity = lastActivityTime(task, state?.log);

  // 剛好等於門檻也算卡住；沒有活動紀錄則視為忙碌
  const isStuck =
    lastActivity !== null &&
    now - lastActivity >= stuckMinutes * MS_PER_MINUTE;

  return {
    residentId,
    state: isStuck ? 'stuck' : 'busy',
    badge: isStuck ? '!' : '⚙',
    label: isStuck ? '卡住' : '忙碌中',
    taskId: task.id ?? null,
    taskTitle: task.title ?? null,
    progress: Number.isFinite(task.progress) ? task.progress : 0,
    stuckForMinutes: isStuck
      ? Math.floor((now - lastActivity) / MS_PER_MINUTE)
      : null,
  };
}

// 彙整整個小鎮的居民狀態
export function summarizeTown(
  state,
  { now = Date.now(), stuckMinutes = 30 } = {},
) {
  // 所有居民使用同一個 now，確保判定基準一致
  const residents = toArray(state?.residents)
    .map((resident) => classifyResident(resident, state, { now, stuckMinutes }))
    // Array.prototype.sort 為穩定排序，同組保持原順序
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);

  const count = (name) =>
    residents.filter((item) => item.state === name).length;
  const busy = count('busy');
  const idle = count('idle');
  const stuck = count('stuck');
  const stuckText = stuck > 0 ? ` / 卡住 ${stuck}` : '';

  return {
    total: residents.length,
    busy,
    idle,
    stuck,
    summaryText: `忙 ${busy} / 閒 ${idle}${stuckText}`,
    residents,
  };
}
