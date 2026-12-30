// Claude 2026-12-30 交件（每日派工），小妹實跑測試驗收。
// Agent 小鎮：任務看板的可見性規則（純函數、無外部依賴）

const HOUR_MS = 60 * 60 * 1000;
const FINISHED_STATUSES = new Set(['done', 'returned']);

// 將時間值轉成毫秒數；無法辨識時回傳 NaN
function toMillis(value) {
  if (typeof value === 'string') return Date.parse(value);
  if (typeof value === 'number') return value;
  return NaN;
}

/**
 * 取得任務最後活動時間（毫秒）。
 * 來源為任務留言時間，以及 log 中 target 等於任務 id 的紀錄時間。
 * 沒有任何有效時間時回傳 null。
 */
export function lastTaskActivity(task, log = []) {
  if (!task) return null;

  let latest = null;
  const consider = (value) => {
    const ms = toMillis(value);
    if (Number.isFinite(ms) && (latest === null || ms > latest)) latest = ms;
  };

  if (Array.isArray(task.comments)) {
    for (const comment of task.comments) consider(comment?.time);
  }

  // 沒有 id 的任務不比對 log，避免與沒有 target 的紀錄誤配
  if (task.id != null && Array.isArray(log)) {
    for (const entry of log) {
      if (entry?.target === task.id) consider(entry.time);
    }
  }

  return latest;
}

/**
 * 挑出看板上要顯示的任務：
 * 未完成任務全部保留原順序；其後接上時間窗內的已完成任務（新到舊、有數量上限）。
 * 不會修改輸入的陣列與任務物件。
 */
export function selectVisibleTasks(
  tasks,
  { now = Date.now(), windowHours = 24, maxFinished = 10, log = [] } = {},
) {
  if (!Array.isArray(tasks)) return [];

  const cutoff = now - windowHours * HOUR_MS;
  const seenIds = new Set();
  const unfinished = [];
  const finished = [];

  for (const task of tasks) {
    // 忽略陣列中的空值或非物件項目
    if (!task || typeof task !== 'object') continue;

    // 重複 id 只看第一次出現者；沒有 id 的任務不去重
    if (task.id != null) {
      if (seenIds.has(task.id)) continue;
      seenIds.add(task.id);
    }

    if (!FINISHED_STATUSES.has(task.status)) {
      unfinished.push(task);
      continue;
    }

    const time = lastTaskActivity(task, log);
    if (time !== null && time >= cutoff) finished.push({ task, time });
  }

  const recentFinished = finished
    .sort((a, b) => b.time - a.time)
    .slice(0, Math.max(0, maxFinished))
    .map((item) => item.task);

  return [...unfinished, ...recentFinished];
}
