// town-engine.js — AI agent 小鎮核心，給 Cloudflare Worker 使用（Claude 2026-12-27 交件，小妹驗收）。
// 純函數、無外部依賴：每個操作都不修改傳入的 state，而是回傳新 state。
export const XP_PER_TASK = 10;
export const TICK_PROGRESS = 25;
const SPECIALTIES = {
  engineer: ['bug', '程式', '修復', 'api', '部署', 'debug'],
  designer: ['設計', 'ui', '畫面', '圖示', '排版'],
  writer: ['文章', '文案', '文件', '翻譯', '寫作'],
};
const clone = (state) => structuredClone(state);
const stamp = (now) => new Date(now ?? Date.now()).toISOString();
function addLog(state, who, action, target, time, detail = '') {
  state.log.push({ who, action, target, time, detail });
}
function findTask(state, taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) throw new Error(`找不到任務：${taskId}`);
  return task;
}
function findResident(state, residentId) {
  const resident = state.residents.find((r) => r.id === residentId);
  if (!resident) throw new Error(`找不到居民：${residentId}`);
  return resident;
}
export function requiredRole(title) {
  const text = title.toLowerCase();
  for (const [role, keywords] of Object.entries(SPECIALTIES)) {
    if (keywords.some((k) => text.includes(k))) return role;
  }
  return null;
}
export function createState(residents = []) {
  return {
    residents: residents.map((r) => ({ id: r.id, name: r.name, role: r.role, status: r.status ?? 'idle', xp: r.xp ?? 0 })),
    tasks: [],
    log: [],
    seq: 0,
  };
}
export function createTask(state, title, now) {
  if (!title?.trim()) throw new Error('任務標題不可空白');
  const next = clone(state);
  const id = `t${++next.seq}`;
  next.tasks.push({ id, title: title.trim(), status: 'open', assignee: null, progress: 0, comments: [], returnedBy: null });
  addLog(next, 'system', 'create', id, stamp(now), title.trim());
  return next;
}
export function claimTask(state, taskId, residentId, now) {
  const next = clone(state);
  const task = findTask(next, taskId);
  const resident = findResident(next, residentId);
  if (task.status !== 'open' && task.status !== 'returned') throw new Error(`任務 ${taskId} 目前是 ${task.status}，不能認領`);
  if (resident.status !== 'idle') throw new Error(`居民 ${residentId} 目前是 ${resident.status}，不能認領`);
  const need = requiredRole(task.title);
  if (need && resident.role !== need) throw new Error(`任務 ${taskId} 需要 ${need}，${residentId} 是 ${resident.role}`);
  task.status = 'claimed';
  task.assignee = residentId;
  resident.status = 'busy';
  addLog(next, residentId, 'claim', taskId, stamp(now));
  return next;
}
export function updateProgress(state, taskId, pct, comment, now) {
  const next = clone(state);
  const task = findTask(next, taskId);
  if (task.status !== 'claimed') throw new Error(`任務 ${taskId} 未被認領`);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new Error(`進度必須是 0–100，收到 ${pct}`);
  const time = stamp(now);
  task.progress = pct;
  if (comment) task.comments.push({ who: task.assignee, text: comment, time });
  addLog(next, task.assignee, 'progress', taskId, time, `${pct}%`);
  return next;
}
export function completeTask(state, taskId, now) {
  const next = clone(state);
  const task = findTask(next, taskId);
  if (task.status !== 'claimed') throw new Error(`任務 ${taskId} 未被認領，不能完成`);
  const resident = findResident(next, task.assignee);
  task.status = 'done';
  task.progress = 100;
  resident.xp += XP_PER_TASK;
  resident.status = 'resting';
  addLog(next, resident.id, 'complete', taskId, stamp(now), `+${XP_PER_TASK} XP`);
  return next;
}
export function returnTask(state, taskId, reason, now) {
  const next = clone(state);
  const task = findTask(next, taskId);
  if (task.status !== 'claimed') throw new Error(`任務 ${taskId} 未被認領，不能退回`);
  const resident = findResident(next, task.assignee);
  const time = stamp(now);
  task.status = 'returned';
  task.returnedBy = resident.id;
  task.assignee = null;
  task.progress = 0;
  if (reason) task.comments.push({ who: resident.id, text: `退回：${reason}`, time });
  resident.status = 'idle';
  addLog(next, resident.id, 'return', taskId, time, reason ?? '');
  return next;
}
export function tick(state, now) {
  let next = clone(state);
  const time = stamp(now);
  for (const r of next.residents) {
    if (r.status === 'resting') {
      r.status = 'idle';
      addLog(next, r.id, 'rested', r.id, time);
    }
  }
  for (const task of next.tasks.filter((t) => t.status === 'claimed')) {
    const pct = Math.min(100, task.progress + TICK_PROGRESS);
    next = updateProgress(next, task.id, pct, undefined, time);
    if (pct === 100) next = completeTask(next, task.id, time);
  }
  for (const r of next.residents.filter((x) => x.status === 'idle')) {
    const task = next.tasks.find((t) =>
      (t.status === 'open' || t.status === 'returned') &&
      t.returnedBy !== r.id &&
      (!requiredRole(t.title) || requiredRole(t.title) === r.role));
    if (task) next = claimTask(next, task.id, r.id, time);
  }
  return next;
}
export function queryLog(state, { residentId, action } = {}) {
  return state.log.filter((entry) => (!residentId || entry.who === residentId) && (!action || entry.action === action));
}
export function runTests() {
  const now = '2026-01-01T00:00:00.000Z';
  let s = createState([
    { id: 'r1', name: '阿明', role: 'engineer' },
    { id: 'r2', name: '小美', role: 'designer' },
  ]);
  s = createTask(s, '修復登入 bug', now);
  let rejected = false;
  try { claimTask(s, 't1', 'r2', now); } catch { rejected = true; }
  s = claimTask(s, 't1', 'r1', now);
  console.assert(rejected && s.tasks[0].status === 'claimed' && s.tasks[0].assignee === 'r1', '測試1：專長檢查與認領');
  s = updateProgress(s, 't1', 50, '已定位問題', now);
  console.assert(s.tasks[0].progress === 50 && s.tasks[0].comments.length === 1, '測試2：進度與留言');
  s = completeTask(s, 't1', now);
  console.assert(s.residents[0].xp === XP_PER_TASK && s.residents[0].status === 'resting', '測試3：完成給 XP');
  s = tick(s, now);
  console.assert(s.residents[0].status === 'idle', '測試3b：休息後回復');
  s = createTask(s, '設計新圖示', now);
  s = tick(s, now);
  console.assert(s.tasks[1].assignee === 'r2' && s.tasks[1].progress === 0, '測試4：tick 自動認領');
  s = tick(tick(tick(tick(s, now), now), now), now);
  console.assert(s.tasks[1].status === 'done' && s.residents[1].xp === XP_PER_TASK, '測試4b：tick 推進到完成');
  s = createTask(s, '整理倉庫', now);
  s = claimTask(s, 't3', 'r1', now);
  s = returnTask(s, 't3', '沒空', now);
  const returns = queryLog(s, { residentId: 'r1', action: 'return' });
  console.assert(s.tasks[2].status === 'returned' && s.tasks[2].progress === 0 && returns.length === 1 && returns[0].target === 't3', '測試5：退回與 queryLog');
  console.log('town-engine 測試完成（若上方沒有 Assertion failed 即全數通過）');
  return s;
}
