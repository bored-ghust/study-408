// 全部状态都留在浏览器本地，不上传任何东西。
// 形如 { v:1, mark:{ "2-3-1":0|1|2 }, wrong:{ "2-3-1":"位序和下标混了" }, seen:{...} }
const KEY = 'study408.v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { v: 1, mark: {}, wrong: {}, seen: {} };
    const d = JSON.parse(raw);
    return { v: 1, mark: d.mark || {}, wrong: d.wrong || {}, seen: d.seen || {} };
  } catch (e) {
    return { v: 1, mark: {}, wrong: {}, seen: {} };
  }
}

function save(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { console.warn('存不下：', e); }
}

export const store = {
  data: load(),
  get(id) { return this.data.mark[id] ?? 0; },
  set(id, v) { this.data.mark[id] = v; save(this.data); },
  cycle(id) { const n = (this.get(id) + 1) % 3; this.set(id, n); return n; },
  wrongOf(id) { return this.data.wrong[id] || ''; },
  setWrong(id, text) {
    if (text) this.data.wrong[id] = text; else delete this.data.wrong[id];
    save(this.data);
  },
  exportJSON() {
    return JSON.stringify({ exported: new Date().toISOString(), ...this.data }, null, 1);
  },
  importJSON(text) {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object') throw new Error('不是有效的 JSON');
    this.data = { v: 1, mark: d.mark || {}, wrong: d.wrong || {}, seen: d.seen || {} };
    save(this.data);
  },
  reset() { this.data = { v: 1, mark: {}, wrong: {}, seen: {} }; save(this.data); },
};

export const LABEL = ['没底', '含糊', '稳了'];
