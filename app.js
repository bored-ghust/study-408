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
  return `<div class="leaf" id="p-${p.id}">
    <span class="txt">${markText(p.text, q)}${wrongNote(p.id)}</span>
    <span class="acts">
      ${stateBtn(p.id)}
      <button class="icon" data-wrong="${p.id}" title="记一句错在哪">✎</button>
    </span>
  </div>`;
}

export function bindLeafClicks(root, onChange) {
  root.addEventListener('click', (e) => {
    const st = e.target.closest('.st');
    if (st) {
      const id = st.dataset.id;
      const v = store.cycle(id);
      st.className = 'st s' + v;
      st.textContent = LABEL[v];
      onChange && onChange(id, v);
      return;
    }
    const wr = e.target.closest('[data-wrong]');
    if (wr) {
      const id = wr.dataset.wrong;
      const cur = store.wrongOf(id);
      const t = prompt('这条错在哪？（留空就清掉）', cur);
      if (t === null) return;
      store.setWrong(id, t.trim());
      onChange && onChange(id, store.get(id));
    }
  });
}

export function chapterTree(c, q) {
  let html = `<details open class="lv1"><summary>${esc(c.title)}</summary>`;
  for (const s of c.sections) {
    const pts = s.points.filter((p) => !q || p.text.toLowerCase().includes(q.toLowerCase()));
    if (!pts.length) continue;
    html += `<details open class="lv2"><summary>${esc(s.title)}</summary>`;
    for (const p of pts) html += leafHTML(p, q);
    html += `</details>`;
  }
  return html + `</details>`;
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
