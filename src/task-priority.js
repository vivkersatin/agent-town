// Claude 網頁版 2026-12-31 交件（每日雙派工②），小妹實跑測試驗收。
// src/task-priority.js
// 任務優先分數與可見清單：純函數，不修改輸入，無外部依賴。
const STATUS_BASE = new Map([
  ['doing', 3000],
  ['blocked', 2000],
  ['todo', 1000],
  ['done', 0],
]);
const UNKNOWN_BASE = -1000;          // 未知狀態排在 done 之後
const PRIORITY_STEP = 100;
const MAX_WAIT_BONUS = 50;           // 小於 PRIORITY_STEP，不會蓋過 priority
const WAIT_CAP_MS = 72 * 60 * 60 * 1000;
const RECENT_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000; // 容許的未來時間誤差
const DEFAULT_LIMIT = 10;

const isTask = (task) => task !== null && typeof task === 'object';
const isPinned = (task) => task.status === 'doing' || task.status === 'blocked';


export function scoreTask(task, nowMs) {
  if (!isTask(task)) return UNKNOWN_BASE;

  const base = STATUS_BASE.get(task.status) ?? UNKNOWN_BASE;
  const priority = [0, 1, 2].includes(task.priority) ? task.priority : 0;

  let waitBonus = 0;
  if (Number.isFinite(nowMs) && Number.isFinite(task.createdAt)) {
    const age = Math.max(0, nowMs - task.createdAt);
    waitBonus = (Math.min(age, WAIT_CAP_MS) / WAIT_CAP_MS) * MAX_WAIT_BONUS;
  }

  return base + priority * PRIORITY_STEP + waitBonus;
}


export function sortTasks(tasks, nowMs) {
  if (!Array.isArray(tasks)) return [];
  return [...tasks].sort((a, b) => scoreTask(b, nowMs) - scoreTask(a, nowMs));
}

function isVisible(task, nowMs) {
  if (!isTask(task)) return false;
  if (isPinned(task)) return true;
  if (!Number.isFinite(nowMs) || !Number.isFinite(task.createdAt)) return false;

  const age = nowMs - task.createdAt;
  return age >= -CLOCK_SKEW_MS && age <= RECENT_MS;
}

export function visibleTasks(tasks, nowMs, limit = DEFAULT_LIMIT) {
  if (!Array.isArray(tasks)) return [];

  const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : DEFAULT_LIMIT;
  return sortTasks(tasks.filter((task) => isVisible(task, nowMs)), nowMs).slice(0, max);
}
