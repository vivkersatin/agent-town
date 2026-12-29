// Agent Town Worker: public read, password-protected write. State in D1 (single JSON row).
import { createState, createTask } from './town-engine.js';

const RESIDENTS = [
  { id: 'xiaomei', name: '小妹', role: 'engineer', label: '總經理', color: '#e74c3c' },
  { id: 'chatgpt', name: 'ChatGPT', role: 'designer', label: '生圖', color: '#10a37f' },
  { id: 'gemini', name: 'Gemini', role: 'writer', label: '分類', color: '#4285f4' },
  { id: 'claude', name: 'Claude', role: 'engineer', label: '寫程式', color: '#d97757' },
  { id: 'deepseek', name: 'DeepSeek', role: 'writer', label: '文案', color: '#4d6bfe' },
  { id: 'qwen', name: 'Qwen', role: 'writer', label: '中文', color: '#7c3aed' },
  { id: 'cloudflare', name: 'Cloudflare', role: 'engineer', label: '快題', color: '#f6821f' },
  { id: 'groq', name: 'Groq', role: 'engineer', label: '快題', color: '#f55036' },
  { id: 'e2', name: 'Oracle E2', role: 'engineer', label: '常駐', color: '#c74634' },
];

async function loadState(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS town_state (id INTEGER PRIMARY KEY, json TEXT, updated_at INTEGER)').run();
  const row = await env.DB.prepare('SELECT json, updated_at FROM town_state WHERE id=1').first();
  if (!row) {
    const s = createState(RESIDENTS);
    await saveState(env, s);
    return decorate(s);
  }
  let s = JSON.parse(row.json);
  // 真執行模式：不再模擬 tick，進度由小妹派真苦力後寫回。
  return decorate(s);
}
function decorate(s) {
  for (const r of s.residents) {
    const meta = RESIDENTS.find((x) => x.id === r.id);
    if (meta) { r.color = meta.color; r.label = meta.label; }
  }
  return s;
}
async function saveState(env, s) {
  await env.DB.prepare('INSERT INTO town_state (id,json,updated_at) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at')
    .bind(JSON.stringify(s), Date.now()).run();
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' } });
}
async function authed(req, env) {
  if (env.ADMIN_PASSWORD && req.headers.get('x-admin-password') === env.ADMIN_PASSWORD) return true;
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(auth.slice(7)));
    if (!r.ok) return false;
    const info = await r.json();
    if (env.GOOGLE_CLIENT_ID && info.aud !== env.GOOGLE_CLIENT_ID) return false;
    if (info.email_verified !== 'true' && info.email_verified !== true) return false;
    const allow = (env.ALLOWED_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    return allow.includes(String(info.email || '').toLowerCase());
  } catch { return false; }
}

const PAGE = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Agent 小鎮</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Noto Sans TC",sans-serif;background:#1a2b1e;color:#eee}
header{padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#14231a}
h1{font-size:20px;margin:0}.sub{color:#9db8a4;font-size:13px}
main{display:grid;grid-template-columns:1fr 340px;gap:12px;padding:12px;max-width:1400px;margin:auto}
@media(max-width:820px){main{grid-template-columns:1fr}}
#map{position:relative;height:min(62vh,560px);min-height:380px;border-radius:16px;overflow:hidden;background:linear-gradient(#7ec850 0 70%,#5da33e 70%);border:2px solid #2e4a35}
.road{position:absolute;background:#d9c9a3}.house{position:absolute;border-radius:8px;padding:4px 8px;font-size:12px;color:#222;background:#fff8}
.res{position:absolute;transform:translate(-50%,-100%);text-align:center;cursor:pointer;transition:left 2.4s linear,top 2.4s linear;min-width:44px;min-height:44px}
.dot{width:30px;height:30px;border-radius:50%;margin:auto;border:3px solid #fff;box-shadow:0 2px 6px #0006;display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff;text-shadow:0 1px 2px #000}
.bob{animation:bob .5s infinite alternate}@keyframes bob{from{transform:translateY(0)}to{transform:translateY(-3px)}}
.nm{font-size:11px;background:#000a;border-radius:8px;padding:1px 6px;white-space:nowrap}
.bubble{font-size:11px;background:#fff;color:#222;border-radius:10px;padding:2px 7px;max-width:130px;margin:0 auto 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.panel{background:#223528;border-radius:16px;padding:14px}.panel h2{font-size:16px;margin:0 0 10px}
input,button{font-size:15px;padding:10px;border-radius:10px;border:1px solid #3c5a45;background:#16241a;color:#eee;min-height:44px}
button{background:#2e7d46;cursor:pointer;border:0}
.row{display:flex;gap:8px}.row input{flex:1;min-width:0}
.task{background:#2b4232;border-radius:12px;padding:10px;margin:8px 0;cursor:pointer}.task:hover{outline:2px solid #7ec850}
.bar{height:8px;background:#16241a;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:#7ec850}
.log{font-size:13px;max-height:300px;overflow:auto}.log div{padding:5px 0;border-bottom:1px solid #ffffff14}
.tag{font-size:11px;background:#ffffff22;border-radius:6px;padding:1px 6px}
footer{padding:12px 16px;color:#9db8a4;font-size:12px;text-align:center}
</style></head><body>
<header><h1>🏘️ Agent 小鎮</h1><span class="sub">苦力居民認領任務中 · 公開看，派任務要 Google 登入核准</span>
<span style="flex:1"></span><span id="gbtn"></span><span id="whoami" class="sub"></span></header>
<main>
<section><div id="map"></div><div class="panel" style="margin-top:12px"><h2>居民</h2><div id="residents"></div></div></section>
<aside>
<div class="panel"><h2>📋 任務板</h2>
<div class="row"><input id="title" placeholder="新任務，例如：寫一篇文案"><button onclick="addTask()">新增</button></div>
<div class="cf-turnstile" data-sitekey="0x4AAAAAAHEKm_vWlgIxFVpI" style="margin-top:8px"></div><div id="tasks"></div></div>
<div class="panel" style="margin-top:12px"><h2>🧾 活動日誌</h2><div class="log" id="log"></div></div>
<div class="panel" style="margin-top:12px" id="detail"><h2>點一位居民看他在幹嘛</h2></div>
</aside></main>
<footer>架構改編自 a16z-infra/ai-town（MIT）· 真執行：小妹巡邏派真苦力寫回進度 · GitHub vivkersatin/agent-town</footer>
<script>window.GOOGLE_CLIENT_ID='__GOOGLE_CLIENT_ID__'</script><script src="https://accounts.google.com/gsi/client" async defer></script><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
let S=null;const pos={};
const pw=()=>localStorage.getItem('atpw')||'';
window.onload=()=>{if(window.google&&window.GOOGLE_CLIENT_ID){google.accounts.id.initialize({client_id:window.GOOGLE_CLIENT_ID,callback:(resp)=>{localStorage.setItem('gtoken',resp.credential);document.getElementById('whoami').textContent='已登入，可派任務';load()}});google.accounts.id.renderButton(document.getElementById('gbtn'),{theme:'filled_black',text:'signin_with',size:'medium'})}};
if(localStorage.getItem('gtoken'))document.addEventListener('DOMContentLoaded',()=>{const w=document.getElementById('whoami');if(w)w.textContent='已登入，可派任務'});
async function api(path,opt){opt=opt||{};opt.headers={'content-type':'application/json','x-admin-password':pw(),'authorization':'Bearer '+(localStorage.getItem('gtoken')||''),'x-turnstile':(document.querySelector('[name="cf-turnstile-response"]')||{}).value||''};const r=await fetch(path,opt);const d=await r.json();if(!r.ok){alert(d.error||'失敗');throw 0}return d}
async function load(){S=await api('/api/state');render()}
async function addTask(){const t=document.getElementById('title').value.trim();if(!t)return;await api('/api/tasks',{method:'POST',body:JSON.stringify({title:t})});document.getElementById('title').value='';load()}
async function delTask(id){if(!confirm('刪除這件任務？'))return;await api('/api/tasks/'+id,{method:'DELETE'});load()}
function thought(r){const t=S.tasks.find(x=>x.assignee===r.id&&x.status==='claimed');if(t)return '做：'+t.title;if(r.status==='resting')return '休息一下';return '等任務…'}
function render(){
 const map=document.getElementById('map');
 map.innerHTML='<div class="road" style="left:0;right:0;top:52%;height:34px"></div><div class="road" style="top:0;bottom:0;left:46%;width:34px"></div>'
 +[['文案館',6,10],['程式坊',74,10],['生圖館',6,78],['公告欄',74,78],['休息角',42,6]].map(h=>'<div class="house" style="left:'+h[1]+'%;top:'+h[2]+'%">'+h[0]+'</div>').join('');
 S.residents.forEach((r,i)=>{if(!pos[r.id])pos[r.id]=[15+(i%3)*30,25+Math.floor(i/3)*25];
  const el=document.createElement('div');el.className='res';el.style.left=pos[r.id][0]+'%';el.style.top=pos[r.id][1]+'%';
  el.innerHTML='<div class="bubble">'+thought(r)+'</div><div class="dot '+(r.status==='busy'?'bob':'')+'" style="background:'+(r.color||'#888')+'">'+r.name[0]+'</div><div class="nm">'+r.name+' · '+(r.label||r.role)+'</div>';
  el.onclick=()=>detail(r);map.appendChild(el);
  pos[r.id]=[12+Math.random()*76,18+Math.random()*68];
  requestAnimationFrame(()=>{el.style.left=pos[r.id][0]+'%';el.style.top=pos[r.id][1]+'%'});
 });
 document.getElementById('residents').innerHTML=S.residents.map(r=>'<span class="tag" style="margin:2px;display:inline-block">'+r.name+' '+r.status+' · '+r.xp+' XP</span>').join('');
 const cutoff=Date.now()-864e5;const lt=t=>Math.max(0,...(t.comments||[]).map(c=>Date.parse(c.time)||0));
 const vis=S.tasks.filter(t=>t.status!=='done'&&t.status!=='returned'||lt(t)>=cutoff);
 const doneVis=vis.filter(t=>t.status==='done'||t.status==='returned').sort((a,b)=>lt(b)-lt(a)).slice(0,10);
 const keep=new Set(vis.filter(t=>t.status!=='done'&&t.status!=='returned').concat(doneVis).map(t=>t.id));
 const showTasks=S.tasks.filter(t=>keep.has(t.id));
 document.getElementById('tasks').innerHTML=showTasks.length?showTasks.slice().reverse().map(t=>{
  const who=S.residents.find(r=>r.id===t.assignee);
  return '<div class="task" onclick="taskDetail(\\''+t.id+'\\')"><b>'+t.title+'</b> <span class="tag">'+t.status+'</span>'+(who?' <span class="tag">'+who.name+'</span>':'')
  +'<div class="bar" style="margin:8px 0"><i style="width:'+t.progress+'%"></i></div>'
  +(t.resultImage?'<img src="'+t.resultImage+'" style="width:100%;border-radius:10px;margin:6px 0"><a href="'+t.resultImage+'" download="'+t.id+'.jpg" onclick="event.stopPropagation()" style="display:inline-block;background:#2e7d46;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none;margin:4px 0">下載成果圖</a>':'')
  +(t.comments||[]).map(c=>'<div style="font-size:13px;color:#cfe3d4">'+c.who+'：'+c.text+'</div>').join('')
  +'<button onclick="event.stopPropagation();delTask(\\''+t.id+'\\')" style="background:#8a3434;padding:6px 12px;min-height:36px">刪除</button></div>'}).join(''):'<p style="color:#9db8a4">最近 24 小時沒有任務。</p>';
 document.getElementById('log').innerHTML=S.log.slice().reverse().slice(0,60).map(l=>'<div><span class="tag">'+l.action+'</span> '+l.who+' → '+l.target+' '+(l.detail||'')+'<br><small style="color:#9db8a4">'+new Date(l.time).toLocaleString('zh-TW')+'</small></div>').join('');
}
function taskDetail(id){const t=S.tasks.find(x=>x.id===id);if(!t)return;const who=S.residents.find(r=>r.id===t.assignee);
 document.getElementById('detail').innerHTML='<h2>'+t.title+'</h2><p>狀態：'+t.status+' · 進度 '+t.progress+'%'+(who?' · 負責：'+who.name:'')+'</p>'
 +'<div class="bar" style="margin:8px 0"><i style="width:'+t.progress+'%"></i></div>'
 +(t.resultImage?'<img src="'+t.resultImage+'" style="width:100%;border-radius:10px;margin:6px 0"><a href="'+t.resultImage+'" download="'+t.id+'.jpg" style="display:inline-block;background:#2e7d46;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">下載成果圖</a>':'')
 +((t.comments||[]).length?t.comments.map(c=>'<div style="font-size:15px;padding:8px;background:#16241a;border-radius:10px;margin:6px 0"><b>'+c.who+'</b>：'+c.text+'<br><small style="color:#9db8a4">'+new Date(c.time).toLocaleString('zh-TW')+'</small></div>').join(''):'<p style="color:#9db8a4">還沒有留言，等巡邏派工。</p>');
 document.getElementById('detail').scrollIntoView({behavior:'smooth',block:'nearest'})}
function detail(r){const mine=S.log.filter(l=>l.who===r.id).slice(-8).reverse();
 document.getElementById('detail').innerHTML='<h2>'+r.name+'（'+(r.label||r.role)+'）</h2><p>狀態：'+r.status+' · '+r.xp+' XP<br>想法：'+thought(r)+'</p>'
 +mine.map(l=>'<div style="font-size:13px;padding:4px 0;border-bottom:1px solid #ffffff14">'+l.action+' '+l.target+' '+(l.detail||'')+'</div>').join('')}
load();setInterval(load,15000);
</script></body></html>`;


const PANEL = `<div id="taskpanel" style="position:fixed;left:12px;bottom:12px;z-index:9999;background:rgba(20,24,32,.92);color:#fff;border-radius:14px;padding:12px;max-width:min(92vw,360px);font-family:system-ui">
<div style="font-weight:700;margin-bottom:8px">📋 派任務給苦力</div>
<div id="gbtn"></div><div id="whoami" style="font-size:12px;opacity:.8;margin:4px 0"></div>
<div style="display:flex;gap:6px"><input id="title" placeholder="新任務，例如：寫一篇文案" style="flex:1;padding:9px;border-radius:8px;border:0"><button onclick="addTask()" style="padding:9px 14px;border-radius:8px;border:0;background:#e74c3c;color:#fff;font-weight:700">新增</button></div>
<div class="cf-turnstile" data-sitekey="__SITEKEY__" style="margin-top:8px"></div>
<div id="taskmsg" style="font-size:12px;margin-top:6px"></div></div>
<script>window.GOOGLE_CLIENT_ID='__GOOGLE_CLIENT_ID__'</script>
<script src="https://accounts.google.com/gsi/client" async defer></script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
window.onload=()=>{if(window.google&&window.GOOGLE_CLIENT_ID){google.accounts.id.initialize({client_id:window.GOOGLE_CLIENT_ID,callback:r=>{localStorage.setItem('gtoken',r.credential);document.getElementById('whoami').textContent='已登入，可派任務'}});google.accounts.id.renderButton(document.getElementById('gbtn'),{theme:'filled_black',text:'signin_with',size:'medium'})}};
async function addTask(){const t=document.getElementById('title').value.trim();if(!t)return;const r=await fetch('/api/tasks',{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+(localStorage.getItem('gtoken')||''),'x-turnstile':(document.querySelector('[name="cf-turnstile-response"]')||{}).value||''},body:JSON.stringify({title:t})});const d=await r.json().catch(()=>({}));document.getElementById('taskmsg').textContent=r.ok?'已派！苦力巡邏會接手':'失敗：'+(d.error||r.status)+'（驗證已刷新，再按一次新增）';if(r.ok)document.getElementById('title').value='';if(window.turnstile)turnstile.reset()}
</script>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/') { const h = await fetch('https://agent-town-3d.vivkersatin.workers.dev/').then(r => r.text()).catch(() => PAGE); const body = h.replace('</body>', PANEL.replace('__SITEKEY__', '0x4AAAAAAHEKm_vWlgIxFVpI').replace('__GOOGLE_CLIENT_ID__', env.GOOGLE_CLIENT_ID || '') + '</body>'); return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
      if (url.pathname === '/classic') return new Response(PAGE.replace('__GOOGLE_CLIENT_ID__', env.GOOGLE_CLIENT_ID || ''), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url.pathname === '/api/state' && req.method === 'GET') return json(await loadState(env));
      if (url.pathname === '/api/tasks' && req.method === 'POST') {
        if (!(await authed(req, env))) return json({ error: '寫入需要管理密碼' }, 401);
        if (env.TURNSTILE_SECRET && req.headers.get('x-admin-password') !== env.ADMIN_PASSWORD) {
          const tv = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: req.headers.get('x-turnstile') || '' }) }).then(r => r.json()).catch(() => ({ success: false }));
          if (!tv.success) return json({ error: '請先完成人機驗證' }, 403);
        }
        const { title } = await req.json();
        let s = await loadState(env);
        s = createTask(s, title);
        await saveState(env, s);
        return json(decorate(s));
      }
      const m = url.pathname.match(/^\/api\/tasks\/(.+)$/);
      if (m && req.method === 'PATCH') {
        if (!(await authed(req, env))) return json({ error: '寫入需要管理密碼' }, 401);
        const body = await req.json();
        const s = await loadState(env);
        const t = s.tasks.find((x) => x.id === m[1]);
        if (!t) return json({ error: '找不到任務' }, 404);
        if (body.assignee !== undefined) {
          t.assignee = body.assignee;
          const r = s.residents.find((x) => x.id === body.assignee);
          if (r) r.status = 'busy';
        }
        if (body.status) t.status = body.status;
        if (Number.isFinite(body.progress)) t.progress = Math.max(0, Math.min(100, body.progress));
        if (body.resultImage !== undefined) t.resultImage = body.resultImage;
        if (body.comment) t.comments.push({ who: body.who || t.assignee || 'xiaomei', text: body.comment, time: new Date().toISOString() });
        if (t.status === 'done') {
          t.progress = 100;
          const r = s.residents.find((x) => x.id === t.assignee);
          if (r) { r.status = 'resting'; r.xp += 10; }
        }
        if (t.status === 'returned' || t.status === 'open') {
          const r = s.residents.find((x) => x.id === t.assignee);
          if (r) r.status = 'idle';
          if (t.status === 'open') t.assignee = null;
        }
        s.log.push({ who: body.who || t.assignee || 'xiaomei', action: body.action || 'update', target: t.id, time: new Date().toISOString(), detail: body.comment || t.status });
        await saveState(env, s);
        return json(decorate(s));
      }

      if (m && req.method === 'DELETE') {
        if (!(await authed(req, env))) return json({ error: '寫入需要管理密碼' }, 401);
        const s = await loadState(env);
        const t = s.tasks.find((x) => x.id === m[1]);
        if (t && t.assignee) {
          const r = s.residents.find((x) => x.id === t.assignee);
          if (r) r.status = 'idle';
        }
        s.tasks = s.tasks.filter((x) => x.id !== m[1]);
        s.log.push({ who: 'owner', action: 'delete', target: m[1], time: new Date().toISOString(), detail: t ? t.title : '' });
        await saveState(env, s);
        return json(decorate(s));
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500);
    }
  },
};
