// 全部状态都留在浏览器本地，不上传任何东西。
// 形如 { v:1, mark:{ "2-3-1":0|1|2 }, wrong:{ "2-3-1":"位序和下标混了" }, seen:{...} }
const KEY = 'study408.v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { v: 1, mark: {}, wrong: {}, seen: {}, review: {}, retry: {} };
    const d = JSON.parse(raw);
    return { v: 1, mark: d.mark || {}, wrong: d.wrong || {}, seen: d.seen || {}, review: d.review || {}, retry: d.retry || {} };
  } catch (e) {
    return { v: 1, mark: {}, wrong: {}, seen: {}, review: {}, retry: {} };
  }
}

function save(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { alert('浏览器无法保存进度，请先导出备份。'); }
}

export const store = {
  data: load(),
  get(id) { return this.data.mark[id] ?? -1; },
  set(id, v) { const prev = this.data.review[id];
    const streak = v === 2 ? Math.min(4, (prev?.streak || 0) + 1) : 0;
    const minutes = v === 0 ? 10 : v === 1 ? 1440 : [0,3,7,15,30][streak]*1440;
    this.data.review[id] = { streak, due: Date.now()+minutes*60000 };
    this.data.mark[id] = v;
    save(this.data);
  },
  grade(id, right) {
    const retry = this.data.retry;
    if (!right) retry[id] = 0;
    else if (id in retry && ++retry[id] >= 3) delete retry[id];
    save(this.data); },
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
    if (!d || d.v !== 1 || !d.mark || [d.mark,d.review,d.retry,d.wrong].some(x=>x!==undefined && (!x || typeof x!=='object' || Array.isArray(x))) || Object.values(d.mark).some(x=>![0,1,2].includes(x)) || Object.values(d.review||{}).some(x=>!Number.isFinite(x?.due)||![0,1,2,3,4].includes(x.streak)) || Object.values(d.retry||{}).some(x=>![0,1,2].includes(x))) throw new Error('进度文件格式有误');
    this.data = { v: 1, mark: d.mark || {}, wrong: d.wrong || {}, seen: d.seen || {}, review: d.review || {}, retry: d.retry || {} };
    save(this.data);
  },
  reset() { this.data = { v: 1, mark: {}, wrong: {}, seen: {}, review: {}, retry: {} }; save(this.data); },
};

export const LABEL = ['没底', '含糊', '稳了'];

LABEL[-1] = '未学习';
