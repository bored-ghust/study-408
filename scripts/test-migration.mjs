// 进度迁移/存取测试：node scripts/test-migration.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { migrateV1, normalizeV2 } from '../migration.js';
import { legacyMaps } from '../legacy-map.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = legacyMaps.ds;
const P1 = map.points['1-1-1'];
const P2 = map.points['1-1-2'];
const Q1 = map.questions['q1-001'];
const Q3 = map.questions['q1-003'];
const DUE = 1893456000000;

let passed = 0;
async function ok(name, fn) { await fn(); passed++; console.log('  ok - ' + name); }

const legacyFixture = {
  v: 1,
  mark: { '1-1-1': 2, '1-1-2': 0, '9-9-9': 1 },
  wrong: { '1-1-1': '位序和下标混了', '9-9-9': '孤儿错句' },
  seen: { '1-1-1': { at: 1700000000000 } },
  review: { '1-1-1': { streak: 4, due: DUE }, '1-1-2': { streak: 0, due: 1700000000000 } },
  retry: { 'q1-001': 2, 'q1-003': 1, 'q9-999': 1 },
};
const quizFixture = { got: 12, all: 20, wrong: ['1-1-1', '9-9-9'] };

console.log('1. 纯迁移函数');
await ok('旧题号走固定映射，不是按知识点加前缀', () => {
  const { subjectData: out, report } = migrateV1(legacyFixture, quizFixture, map, 'ds');
  assert.equal(out.mark[P1], 2);
  assert.equal(out.mark[P2], 0);
  assert.equal(out.mark['1-1-1'], undefined);
  assert.equal(out.wrong[P1], '位序和下标混了');
  assert.equal(out.review[P1].due, DUE);
  assert.equal(out.review[P1].streak, 4);
  assert.equal(out.seen[P1].at, 1700000000000);
  assert.equal(out.retry[Q1], 2);
  assert.equal(out.retry[Q3], 1);
  assert.equal(out.retry['q1-001'], undefined);
  assert.ok(Q1 !== P1);
  assert.deepEqual(out.quiz, { got: 12, all: 20, wrong: [P1] });
  assert.equal(report.unmappedCount, 4);
  assert.equal(out.unmapped.mark[0].key, '9-9-9');
  assert.equal(out.unmapped.wrong[0].key, '9-9-9');
  assert.equal(out.unmapped.retry[0].key, 'q9-999');
  assert.equal(out.unmapped.quizWrong[0].key, '9-9-9');
});
await ok('值非法的记录保留并上报', () => {
  const bad = { v: 1, mark: { '1-1-1': 9 }, review: { '1-1-1': { streak: 99, due: 'x' } }, retry: { 'q1-001': 7 } };
  const { subjectData: out, report } = migrateV1(bad, null, map, 'ds');
  assert.equal(Object.keys(out.mark).length, 0);
  assert.equal(report.unmappedCount, 3);
  assert.equal(out.unmapped.mark.length + out.unmapped.review.length + out.unmapped.retry.length, 3);
});

class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
globalThis.alert = () => {};
globalThis.localStorage = new MemStorage();
globalThis.localStorage.setItem('study408.v1', JSON.stringify(legacyFixture));
globalThis.localStorage.setItem('study408.quiz.v1', JSON.stringify(quizFixture));
const oldLegacyRaw = globalThis.localStorage.getItem('study408.v1');
const storeUrl = pathToFileURL(path.join(root, 'store.js')).href;

console.log('2. 浏览器存储：迁移与重复打开');
const m1 = await import(storeUrl + '?case=1');
const s1 = m1.store;
await ok('首次打开把 v1 + 旧答题统计迁进 study.v2', () => {
  assert.equal(s1.get(P1), 2);
  assert.equal(s1.wrongOf(P1), '位序和下标混了');
  assert.equal(s1.data.review[P1].due, DUE);
  assert.equal(s1.data.retry[Q1], 2);
  assert.equal(s1.data.retry[Q3], 1);
  assert.deepEqual(s1.quizStats(), { got: 12, all: 20, wrong: [P1] });
  const v2 = JSON.parse(localStorage.getItem('study.v2'));
  assert.equal(v2.v, 2);
  assert.equal(v2.subjects.ds.mark[P1], 2);
  assert.equal(v2.subjects.ds.quiz.got, 12);
  assert.equal(localStorage.getItem('study408.v1'), oldLegacyRaw, '旧 key 应原样保留只读');
});
await ok('重复打开不覆盖已有 study.v2', async () => {
  const changed = JSON.parse(oldLegacyRaw);
  changed.mark['1-1-1'] = 1; // 旧 key 若被改动也不能顶掉新进度
  localStorage.setItem('study408.v1', JSON.stringify(changed));
  const m2 = await import(storeUrl + '?case=2');
  assert.equal(m2.store.get(P1), 2);
  assert.equal(m2.store.quizStats().got, 12);
});
await ok('forSubject / 写入、评级与导出导入 v2', async () => {
  const m3 = await import(storeUrl + '?case=3');
  const ds = m3.store.forSubject('ds');
  ds.set(P2, 1);
  const due = ds.data.review[P2].due;
  assert.ok(Number.isFinite(due) && due > Date.now());
  const exported = ds === m3.store ? '' : m3.store.exportJSON();
  const parsed = JSON.parse(exported);
  assert.equal(parsed.v, 2);
  assert.equal(parsed.subjects.ds.mark[P2], 1);
  // 另一份模块状态导入 v2
  const m4 = await import(storeUrl + '?case=4');
  const res = m4.store.importJSON(exported);
  assert.equal(res.from, 'v2');
  assert.equal(m4.store.get(P2), 1);
  assert.equal(m4.store.get(P1), 2);
});
await ok('清空进度保留累计答题统计；导入 v1 备份可用', async () => {
  const m5 = await import(storeUrl + '?case=5');
  m5.store.reset();
  assert.equal(m5.store.get(P1), -1);
  assert.equal(m5.store.quizStats().got, 12);
  const res = m5.store.importJSON(JSON.stringify(legacyFixture));
  assert.equal(res.from, 'v1');
  assert.equal(res.report.unmappedCount, 3);
  assert.equal(m5.store.get(P1), 2);
  assert.equal(m5.store.data.retry[Q1], 2);
  assert.equal(m5.store.data.unmapped.mark[0].key, '9-9-9');
});
await ok('v2 格式校验拒绝坏数据', () => {
  assert.throws(() => normalizeV2({ v: 2, subjects: { ds: { mark: { x: 9 } } } }), /进度文件格式有误/);
  assert.throws(() => normalizeV2({ v: 2, subjects: { ds: { review: { x: { streak: 1, due: 'bad' } } } } }), /进度文件格式有误/);
  assert.throws(() => normalizeV2({ v: 2, subjects: { ds: { retry: { q: 9 } } } }), /进度文件格式有误/);
  assert.throws(() => normalizeV2({ v: 2, subjects: { ds: { quiz: { got: 1, all: 1, wrong: 'x' } } } }), /进度文件格式有误/);
});

await ok('导入旧备份不覆盖其他科目、累计统计和错句', async ()=>{
  const {store} = await import(storeUrl+'?case=6');
  const co=store.forSubject('co');
  co.set('co-1-1-1',1);
  co.setWrong('co-1-1-1','区分位和字节');
  const before=JSON.stringify(co.data);
  const quiz=JSON.stringify(store.quizStats());
  store.importJSON(JSON.stringify(legacyFixture));
  assert.equal(JSON.stringify(co.data),before);
  assert.equal(JSON.stringify(store.quizStats()),quiz);
});
console.log(`全部通过（${passed} 组）`);
