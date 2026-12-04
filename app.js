import { store, LABEL } from './store.js';

export async function loadData() {
  const r = await fetch('data.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('拿不到 data.json（' + r.status + '）');
  return r.json();
}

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
  let total = 0, solid = 0, shaky = 0;
  for (const s of c.sections) {
    for (const p of s.points) {
      total++;
      const st = store.get(p.id);
      if (st === 2) solid++;
      else if (st === 1) shaky++;
    }
  }
  return { total, solid, shaky };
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

export function leafHTML(p, q) {
  const inner = `<span class="txt">${markText(p.text, q)}${wrongNote(p.id)}</span>
    <span class="acts">
      ${stateBtn(p.id)}
      <button class="icon" data-wrong="${p.id}" title="记一句错在哪">✎</button>
    </span>`;
  if (!p.detail) return `<div class="leaf" id="p-${p.id}">${inner}</div>`;
  return `<details class="leaf leaf-d" id="p-${p.id}"><summary>${inner}</summary><div class="leaf-ex">${esc(p.detail)}</div></details>`;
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

const STAR_TXT = { '★': '必背', '☆': '理解', '○': '了解' };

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

function secHTML(s, q) {
  const pts = s.points.filter((p) => !q || p.text.toLowerCase().includes(q.toLowerCase()) || (p.detail || '').toLowerCase().includes(q.toLowerCase()));
  const star = s.star ? `<span class="star s-${s.star}">${s.star} ${STAR_TXT[s.star] || ''}</span>` : '';
  const note = s.note ? `<span class="sec-note">${esc(s.note)}</span>` : '';
  const body = (s.blocks || []).map(blockHTML).join('');
  const sup = body ? `<details class="explain sup"><summary>本节补充 · 表格与易错点</summary>${body}</details>` : '';
  const cnt = pts.length ? `<span class="sec-cnt">${pts.length} 条</span>` : '';
  if (q && !pts.length && !body.toLowerCase().includes(q.toLowerCase())) return '';
  const list = pts.length ? pts.map((p) => leafHTML(p, q)).join('') : '';
  return `<div class="sec">
    <div class="sec-head"><span class="sec-t">${esc(s.title)}</span>${star}${note}${cnt}</div>
    ${list}
    ${sup}
  </div>`;
}

export function chapterTree(c, q) {
  let html = `<details open class="lv1"><summary>${esc(c.title)}</summary>`;
  if (c.intro) html += `<p class="ch-intro">${esc(c.intro)}</p>`;
  for (const s of c.sections) {
    const inner = secHTML(s, q);
    if (!inner) continue;
    html += `<details open class="lv2"><summary>${esc(s.title)}${s.star ? ' <span class="star s-' + s.star + '">' + s.star + '</span>' : ''}</summary>${inner}</details>`;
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
    <button id="rstBtn">清空进度</button>
    <span class="tip">换设备时导出这份 JSON 带走；不导出也只在当前浏览器里。</span>
  </div>`;
}

export function bindExportImport(root, refresh) {
  root.addEventListener('click', (e) => {
    if (e.target.id === 'expBtn') {
      const blob = new Blob([store.exportJSON()], { type: 'application/json' });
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
          store.importJSON(await f.text());
          alert('导入好了');
          refresh && refresh();
        } catch (err) { alert('导入失败：' + err.message); }
      };
      inp.click();
    }
    if (e.target.id === 'rstBtn') {
      if (confirm('清空所有进度和错句？清完没法撤。')) { store.reset(); refresh && refresh(); }
    }
  });
}
