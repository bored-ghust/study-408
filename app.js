import { store as root, LABEL } from './store.js';
import { loadManifest, loadSubject } from './subjects.js';

export const manifest = await loadManifest();
export const active = manifest.subjects.filter(x=>x.status!=='planned').sort((a,b)=>a.order-b.order);
const requested = new URLSearchParams(location.search).get('subject');
export const current = active.find(x=>x.code===requested) || active.find(x=>x.code==='ds') || active[0];
export const store = root.forSubject(current.code);
let pending;
export function course() {
  return pending ??= loadSubject(current.code,manifest);
}
export async function loadData(){return (await course()).data}
export function scopedURL(path) {
  const url=new URL(path, location.href);
  url.searchParams.set('subject',current.code);
  return url.href;
}
document.addEventListener('click',event=>{
  const a=event.target.closest('a[href]');
  if(a && a.origin===location.origin && a.pathname.endsWith('.html') && !a.searchParams.has('subject')) a.href=scopedURL(a.href);
},true);
window.addEventListener('pageshow',event=>{if(event.persisted) location.reload()});
export function allPoints(data) {
  const out = [];
  for (const c of data.chapters) {
    for (const s of c.sections) {
      for (const p of s.points) out.push({ ...p, ch: c, sec: s });
    }
  }
  return out;
}

export function chapterStats(c) {
  let total = 0, solid = 0, shaky = 0, fresh = 0;
  for (const s of c.sections) {
    for (const p of s.points) {
      total++;
      const st = store.get(p.id);
      if (st === -1) fresh++;
      else if (st === 2) solid++;
      else if (st === 1) shaky++;
    }
  }
  return { total, solid, shaky, fresh };
}

export function esc(s) {
  return String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
}

export function markText(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}

function stateBtn(id) {
  const st = store.get(id);
  return `<button class="st s${st}" data-id="${id}" title="点一下切：没底 → 含糊 → 稳了">${LABEL[st]}</button>`;
}

function wrongNote(id) {
  const w = store.wrongOf(id);
  return w ? `<span class="note">错在：${esc(w)}</span>` : '';
}

const STAR_TXT = { '★': '必背', '☆': '理解', '○': '了解' };

function relatedLinks(p) {
  return (p.related || []).filter(r=>active.some(x=>x.code===r.subject)).map(r=>{
    const dest='chapter.html?subject='+encodeURIComponent(r.subject)+'&id='+encodeURIComponent(r.chapter)+'#p-'+encodeURIComponent(r.point);
    return `<p><a href="${esc(dest)}">关联学习 · ${esc(r.label)} ↗</a></p>`;
  }).join('');
}
export function leafHTML(p, q) {
  const inner = `<span class="txt">${markText(p.text, q)}${wrongNote(p.id)}</span>
    <span class="acts">
      ${stateBtn(p.id)}
      <button class="icon" data-wrong="${p.id}" title="记一句错在哪">✎</button>
    </span>`;
  if (!p.detail) return `<div class="leaf" id="p-${p.id}">${inner}</div>`;
  return `<details class="leaf leaf-d" id="p-${p.id}"><summary>${inner}</summary><div class="leaf-ex">${esc(p.detail)}${relatedLinks(p)}</div></details>`;
}

export function bindLeafClicks(root, onChange) {
  root.addEventListener('click', (e) => {
    const st = e.target.closest('.st');
    if (st) {
      e.preventDefault();
      const id = st.dataset.id;
      const v = store.cycle(id);
      st.className = 'st s' + v;
      st.textContent = LABEL[v];
      onChange && onChange(id, v);
      return;
    }
    const wr = e.target.closest('[data-wrong]');
    if (wr) {
      e.preventDefault();
      const id = wr.dataset.wrong;
      const cur = store.wrongOf(id);
      const t = prompt('这条错在哪？（留空就清掉）', cur);
      if (t === null) return;
      store.setWrong(id, t.trim());
      onChange && onChange(id, store.get(id));
    }
  });
}

export function blockHTML(b) {
  if (b.t === 'p') return `<p class="ex">${esc(b.text)}</p>`;
  if (b.t === 'note') return `<div class="ex-note">${esc(b.text)}</div>`;
  if (b.t === 'ul') return `<ul class="ex-ul">${(b.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (b.t === 'table' && b.head) {
    const th = b.head.map((h) => `<th>${esc(h)}</th>`).join('');
    const tb = (b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
    return `<div class="tbwrap"><table class="ex-tb"><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`;
  }
  return '';
}

function walkthrough(s,q) {
  if (!s.lesson) return '';
  const {title,steps}=s.lesson;
  if(q && ![s.title,title,...steps].join(' ').toLowerCase().includes(q.toLowerCase())) return '';
  return `<details class="explain lesson" id="case-${s.title.split(' ')[0]}" ${q?'open':''}>
    <summary><b>例题精讲</b> ${esc(title)}</summary>
    ${steps.slice(0,3).map((line,i)=>`<div class="step"><b>0${i+1}　${['读题','推演','验算与归纳'][i]}</b><div>${markText(line,q)}</div></div>`).join('')}
    <details class="try"><summary>试一试　${esc(steps[3])}</summary><p>${esc(steps[4])}</p></details></details>`;
}
function secHTML(s, q) {
  const pts = s.points.filter((p) => !q || (p.text+' '+(p.ask||'')).toLowerCase().includes(q.toLowerCase()) || (p.detail || '').toLowerCase().includes(q.toLowerCase()));
  const body = (s.blocks || []).map(blockHTML).join('');
  const sup = body ? `<details class="explain sup"><summary>本节补充 · 表格与易错点</summary>${body}</details>` : '';
  const lesson = walkthrough(s,q);
  if (q && !lesson && !pts.length && !body.toLowerCase().includes(q.toLowerCase())) return '';
  const list = pts.length ? pts.map((p) => leafHTML(p, q)).join('') : '';
  return `${lesson}${list}${sup}`;
}

export function chapterTree(c, q) {
  let html = `<details open class="lv1"><summary>${esc(c.title)}</summary>`;
  if (c.intro) html += `<p class="ch-intro">${esc(c.intro)}</p>`;
  for (const s of c.sections) {
    const inner = secHTML(s, q);
    if (!inner) continue;
    const star = s.star ? `<span class="star s-${s.star}">${s.star} ${(STAR_TXT[s.star] || '')}</span>` : '';
    const note = s.note ? `<span class="sec-note">${esc(s.note)}</span>` : '';
    const cnt = s.points.length ? `<span class="sec-cnt">${s.points.length} 条</span>` : '';
    html += `<details open class="lv2"><summary><span class="sec-t">${esc(s.title)}</span>${star}${note}${cnt}</summary>${inner}</details>`;
  }
  return html + `</details>`;
}

export function expandAllExplain(root, open) {
  root.querySelectorAll('details.explain').forEach((d) => { d.open = open; });
}

export function footer(data) {
  return `复习本 ${data.version} · 内容整理于 ${data.generated} · 数据只存在这台设备的浏览器里
    <span class="pill"><a href="index.html">首页</a></span>
    <span class="pill"><a href="wrong.html">错题本</a></span>`;
}

export function exportImportBar() {
  return `<div class="bar" style="margin:10px 0">
    <button id="expBtn">导出进度</button>
    <button id="impBtn">导入进度</button>
    <button id="rstBtn">清空本科进度</button>
    <span class="tip">换设备时导出这份 JSON 带走；不导出也只在当前浏览器里。</span>
  </div>`;
}

export function bindExportImport(container, refresh) {
  container.addEventListener('click', (e) => {
    if (e.target.id === 'expBtn') {
      const blob = new Blob([root.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'study408-progress-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }
    if (e.target.id === 'impBtn') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        const f = inp.files[0];
        if (!f) return;
        try {
          if (!confirm("导入会覆盖进度。新版备份替换全部学科，旧版仅替换数据结构并保留累计答题统计。")) return;
          const res = root.importJSON(await f.text());
          const n = res?.report?.unmappedCount || 0;
          alert('导入好了' + (n ? '；其中 ' + n + ' 条无法映射的旧记录已保留在 unmapped 里' : ''));
          refresh && refresh();
        } catch (err) { alert('导入失败：' + err.message); }
      };
      inp.click();
    }
    if (e.target.id === 'rstBtn') {
      if (confirm('清空知识点、错句和重练列表（保留累计答题统计）？清完没法撤。')) { store.reset(); refresh && refresh(); }
    }
  });
}
