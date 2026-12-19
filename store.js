// 多学科进度存储。所有进度都在浏览器本地，不上传。
//
// v2 结构：{ v: 2, subjects: { ds: { mark, wrong, seen, review, retry, quiz } } }
//   mark/wrong/seen/review 按知识点 id（ds-1-1-1）存
//   retry 按题号（q-ds-001）存
//   quiz 为该科累计答题统计 { got, all, wrong: [知识点 id] }
//
// 兼容：首次打开若没有 study.v2，会把旧 study408.v1 + study408.quiz.v1 迁进来；
// 旧 key 不动只读，之后再打开绝不覆盖已有 study.v2。
import { legacyMaps } from './legacy-map.js';
import {
  blankSubject, blankStore, migrateV1, normalizeSubjectData, normalizeV2, isV1, isPlainObject,
} from './migration.js';

export const STORE_KEY = 'study.v2';
export const LEGACY_KEY = 'study408.v1';
export const LEGACY_QUIZ_KEY = 'study408.quiz.v1';
export const DEFAULT_SUBJECT = 'ds';
export const SUBJECTS = { ds: '数据结构', co: '计算机组成原理', cn: '计算机网络', os: '操作系统', calculus: '高等数学', la: '线性代数', prob: '概率论' };

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch (e) { return null; }
}

function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { if (typeof alert === 'function') alert('浏览器无法保存进度，请先导出备份。'); }
}

let state = null;
let lastMigrationReport = null;

function migrateFromLegacy() {
  const legacy = readJSON(LEGACY_KEY);
  const quiz = readJSON(LEGACY_QUIZ_KEY);
  const map = legacyMaps[DEFAULT_SUBJECT] || { points: {}, questions: {} };
  const { subjectData, report } = migrateV1(legacy, quiz, map, DEFAULT_SUBJECT);
  state = blankStore();
  state.subjects[DEFAULT_SUBJECT] = subjectData;
  state.migrations = { [DEFAULT_SUBJECT]: { ...report, at: new Date().toISOString() } };
  lastMigrationReport = report;
  // 迁移时已经有旧数据（或旧答题统计）就立刻落盘；没有旧数据就等第一次写入
  if (legacy !== null || quiz !== null) persist();
  if (report.unmappedCount > 0) {
    console.warn('[study] 旧进度里有 ' + report.unmappedCount + ' 条无法映射，已保留在 unmapped 里：', report.unmapped);
  }
}

function loadState() {
  if (state) return state;
  if (localStorage.getItem(STORE_KEY) !== null) {
    const raw = readJSON(STORE_KEY);
    if (isPlainObject(raw) && raw.v === 2 && isPlainObject(raw.subjects)) {
      try {
        state = normalizeV2(raw);
        lastMigrationReport = isPlainObject(state.migrations?.[DEFAULT_SUBJECT]) ? state.migrations[DEFAULT_SUBJECT] : null;
        return state;
      } catch (e) {
        console.warn('[study] study.v2 格式有误，本次先按空进度打开，不覆盖原值：', e.message);
        state = blankStore();
        return state;
      }
    }
    console.warn('[study] study.v2 内容无法识别，本次先按空进度打开，不覆盖原值。');
    state = blankStore();
    return state;
  }
  migrateFromLegacy();
  return state;
}

function ensureSubject(code = DEFAULT_SUBJECT) {
  const st = loadState();
  if (!st.subjects[code]) st.subjects[code] = blankSubject();
  return st.subjects[code];
}

function makeScoped(code) {
  const scoped = {
    code,
    get data() { return ensureSubject(code); },
    get(id) { return ensureSubject(code).mark[id] ?? -1; },
    set(id, v) {
      const d = ensureSubject(code);
      const prev = d.review[id];
      const streak = v === 2 ? Math.min(4, (prev?.streak || 0) + 1) : 0;
      const minutes = v === 0 ? 10 : v === 1 ? 1440 : [0, 3, 7, 15, 30][streak] * 1440;
      d.review[id] = { streak, due: Date.now() + minutes * 60000 };
      d.mark[id] = v;
      persist();
    },
    cycle(id) { const n = (this.get(id) + 1) % 3; this.set(id, n); return n; },
    grade(qid, right) {
      const d = ensureSubject(code);
      if (!right) d.retry[qid] = 0;
      else if (qid in d.retry && ++d.retry[qid] >= 3) delete d.retry[qid];
      persist();
    },
    wrongOf(id) { return ensureSubject(code).wrong[id] || ''; },
    setWrong(id, text) {
      const d = ensureSubject(code);
      if (text) d.wrong[id] = text; else delete d.wrong[id];
      persist();
    },
    quizStats() { return ensureSubject(code).quiz; },
    saveQuiz() { persist(); },
    reset() {
      const old = ensureSubject(code);
      const keep = { quiz: old.quiz || { got: 0, all: 0, wrong: [] } };
      if (old.unmapped) keep.unmapped = old.unmapped;
      const st = loadState();
      st.subjects[code] = { ...blankSubject(), ...keep };
      persist();
    },
  };
  return scoped;
}

const defaultStore = makeScoped(DEFAULT_SUBJECT);

export const store = {
  // 旧页面直接用 store.get/set/...，默认就是数据结构这一科
  get data() { return defaultStore.data; },
  get(id) { return defaultStore.get(id); },
  set(id, v) { defaultStore.set(id, v); },
  cycle(id) { return defaultStore.cycle(id); },
  grade(qid, right) { defaultStore.grade(qid, right); },
  wrongOf(id) { return defaultStore.wrongOf(id); },
  setWrong(id, text) { defaultStore.setWrong(id, text); },
  quizStats() { return defaultStore.quizStats(); },
  saveQuiz() { defaultStore.saveQuiz(); },
  reset() { defaultStore.reset(); },

  // 多学科接口：const s = store.forSubject('co')
  forSubject(code = DEFAULT_SUBJECT) { return makeScoped(code); },
  subjects() { return Object.keys(loadState().subjects); },
  migrationReport() { loadState(); return lastMigrationReport; },

  // 导出整个 v2（所有学科、累计统计、未映射保留记录）
  exportJSON() {
    loadState();
    return JSON.stringify({ exported: new Date().toISOString(), ...state }, null, 1);
  },
  // 兼容：v2 进度文件、旧版 v1 备份（自动迁到 ds 并用新旧题号映射）；返回迁移报告
  importJSON(text) {
    const d = JSON.parse(text);
    if (isPlainObject(d) && d.v === 2 && isPlainObject(d.subjects)) {
      const next = normalizeV2(d);
      state = next;
      lastMigrationReport = isPlainObject(state.migrations?.[DEFAULT_SUBJECT]) ? state.migrations[DEFAULT_SUBJECT] : null;
      persist();
      return { ok: true, from: 'v2', subjects: Object.keys(next.subjects), report: null };
    }
    if (isV1(d)) {
      const map = legacyMaps[DEFAULT_SUBJECT] || { points: {}, questions: {} };
      const { subjectData, report } = migrateV1(d, null, map, DEFAULT_SUBJECT);
      loadState();
      subjectData.quiz = ensureSubject(DEFAULT_SUBJECT).quiz;
      state.migrations ??= {};
      state.subjects[DEFAULT_SUBJECT] = subjectData;
      state.migrations = { [DEFAULT_SUBJECT]: { ...report, at: new Date().toISOString() } };
      lastMigrationReport = report;
      persist();
      return { ok: true, from: 'v1', subjects: [DEFAULT_SUBJECT], report };
    }
    throw new Error('进度文件格式有误');
  },
};

export { blankSubject, normalizeSubjectData };
export const LABEL = ['没底', '含糊', '稳了'];
LABEL[-1] = '未学习';
