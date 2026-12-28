// 小鎮動態摘要：全部為純函數，不修改傳入的 state，可在 Cloudflare Worker 與 Node 執行。
// Claude 2026-12-28 交件（每日派工），小妹實跑測試驗收。

const ROLE_LABELS = new Map([
  ['engineer', '寫程式'],
  ['designer', '做設計'],
  ['writer', '寫文案'],
]);

const list = (value) => (Array.isArray(value) ? value : []);
const hasValue = (value) => value !== undefined && value !== null && value !== '';
const num = (value) => (Number.isFinite(value) ? value : 0);
const timeValue = (time) => Date.parse(time) || 0; // 無效時間視為最舊

function residentName(state, id) {
  return list(state?.residents).find((r) => r.id === id)?.name ?? String(id);
}

function taskTitle(state, id) {
  return list(state?.tasks).find((t) => t.id === id)?.title ?? String(id);
}

function headlineFor(resident, task) {
  const name = resident.name ?? String(resident.id);
  if (task) {
    const role = ROLE_LABELS.get(resident.role) ?? resident.role ?? '處理任務';
    return `${name} 正在${role}：${task.title}（${task.progress}%）`;
  }
  return resident.status === 'busy' ? `${name} 忙碌中` : `${name} 閒著，等派工`;
}

/** 把一筆 log 轉成繁中句子；查不到名稱或標題時改用 id。 */
export function formatActivity(entry, state) {
  const { who, action, target, detail } = entry ?? {};
  const actor = hasValue(who) ? residentName(state, who) : '系統';
  const task = hasValue(target) ? `「${taskTitle(state, target)}」` : '一項任務';
  // 只顯示字串或數字，避免出現 [object Object]
  const note = ['string', 'number'].includes(typeof detail) && hasValue(detail) ? String(detail) : '';
  const suffix = note ? `：${note}` : '';
  switch (action) {
    case 'create': return `${actor} 建立了任務${task}${suffix}`;
    case 'claim': return `${actor} 認領了任務${task}${suffix}`;
    case 'progress': {
      const percent = typeof detail === 'number' ? `：${detail}%` : suffix;
      return `${actor} 更新了${task}的進度${percent}`;
    }
    case 'complete': return `${actor} 完成了任務${task}${suffix}`;
    case 'return': return `${actor} 退回了任務${task}${suffix}`;
    case 'tick': return `小鎮時間前進了一步${suffix}`;
    default: {
      const object = hasValue(target) ? `（對象：${taskTitle(state, target)}）` : '';
      return `${actor} 執行了「${action ?? '未知'}」動作${object}${suffix}`;
    }
  }
}

/** 產生小鎮目前狀態的快照；回傳的物件皆為新建，修改它不會影響 state。 */
export function buildTownSnapshot(state, { recentLimit = 10 } = {}) {
  const tasks = list(state?.tasks);
  const claimed = tasks.filter((t) => t.status === 'claimed');

  // busy 在前，其次 xp 高者在前（複製後才排序，不動原陣列）
  const sorted = list(state?.residents)
    .slice()
    .sort((a, b) => Number(b.status === 'busy') - Number(a.status === 'busy') || num(b.xp) - num(a.xp));

  const doingNow = [];
  const residents = sorted.map((r) => {
    const own = claimed.filter((t) => t.assignee === r.id);
    for (const t of own) {
      doingNow.push({
        residentId: r.id, residentName: r.name, taskId: t.id, taskTitle: t.title, progress: num(t.progress),
      });
    }
    // 同時認領多項時，currentTask 取清單中的第一項
    const currentTask = own.length
      ? { id: own[0].id, title: own[0].title, progress: num(own[0].progress) }
      : null;
    const { id, name, role, status, xp } = r;
    return { id, name, role, status, xp, currentTask, headline: headlineFor(r, currentTask) };
  });

  const countTasks = (status) => tasks.filter((t) => t.status === status).length;
  const idle = sorted.filter((r) => r.status === 'idle');

  // 由新到舊；時間相同時，後寫入的 log 在前
  const recentActivity = list(state?.log)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => timeValue(b.entry.time) - timeValue(a.entry.time) || b.index - a.index)
    .slice(0, Math.max(0, recentLimit))
    .map(({ entry }) => ({ time: entry.time, text: formatActivity(entry, state) }));

  return {
    counts: {
      residents: sorted.length,
      busy: sorted.filter((r) => r.status === 'busy').length,
      idle: idle.length,
      openTasks: countTasks('open'),
      claimedTasks: claimed.length,
      doneTasks: countTasks('done'),
      returnedTasks: countTasks('returned'),
    },
    residents,
    doingNow,
    idleResidents: idle.map(({ id, name, role }) => ({ id, name, role })),
    // 等待派工：尚未認領與被退回的任務
    waitingTasks: tasks
      .filter((t) => t.status === 'open' || t.status === 'returned')
      .map(({ id, title, status }) => ({ id, title, status })),
    recentActivity,
  };
}
