// 复习站数据校验：node scripts/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const errors = [];
const err = (m) => errors.push(m);

const EXPECT = { ds: { chapters: 8, points: 144, lessons: 16, questions: 239 } };
const manifest = read('subjects.json');
if (manifest.version !== 1) err('subjects.json version 应为 1');
if (!Array.isArray(manifest.subjects) || !manifest.subjects.length) err('subjects.json 没有 subjects');
const subjects = manifest.subjects || [];
const codes = subjects.map((s) => s.code);
if (new Set(codes).size !== codes.length) err('subjects.json 学科 code 重复');
if (!codes.includes('ds')) err('subjects.json 缺少 ds');

const allPointIds = new Set();
const allQuestionIds = new Set();
const legacyMaps = (await import(pathToFileURL(path.join(root, 'legacy-map.js')).href)).legacyMaps;

for (const meta of subjects) {
  const code = meta.code;
  if (!/^[a-z]+$/.test(code)) err(`学科代码不合法: ${code}`);
  for (const field of ['data', 'questions', 'legacyMap']) {
    if (!fs.existsSync(path.join(root, meta[field] || ''))) err(`${code}: 缺少文件 ${meta[field]}`);
  }
  const data = read(meta.data);
  const questions = read(meta.questions);
  const legacy = read(meta.legacyMap);
  if (data.subject !== code) err(`${code}: data.json subject=${data.subject}`);
  if (!Array.isArray(data.chapters)) { err(`${code}: chapters 不是数组`); continue; }

  const pointById = new Map();
  let points = 0, lessons = 0;
  for (const ch of data.chapters) {
    if (!Number.isInteger(ch.id) || !ch.title || !Array.isArray(ch.sections)) err(`${code}: 章节字段有误`);
    for (const sec of ch.sections) {
      if (!sec.title || !Array.isArray(sec.points)) err(`${code}: 小节字段有误`);
      if (sec.lesson) {
        lessons++;
        if (!sec.lesson.title || !Array.isArray(sec.lesson.steps) || sec.lesson.steps.length < 5) err(`${code}: 精讲 ${sec.title} 格式有误`);
      }
      for (const p of sec.points) {
        points++;
        if (!new RegExp(`^${code}-\\d+-\\d+-\\d+$`).test(p.id || '')) err(`${code}: 知识点 id 格式错 ${p.id}`);
        if (allPointIds.has(p.id)) err(`知识点 id 重复: ${p.id}`);
        allPointIds.add(p.id);
        if (typeof p.text !== 'string' || !p.text.trim()) err(`${code}: 知识点 text 为空 ${p.id}`);
        if ('ask' in p && (typeof p.ask !== 'string' || !p.ask.trim())) err(`${code}: ask 应为非空字符串 ${p.id}`);
        pointById.set(p.id, { point: p, chapter: ch.id, section: sec.title });
      }
    }
  }
  const exp = EXPECT[code];
  if (exp) {
    if (data.chapters.length !== exp.chapters) err(`${code}: 章数 ${data.chapters.length} != ${exp.chapters}`);
    if (points !== exp.points) err(`${code}: 知识点 ${points} != ${exp.points}`);
    if (lessons !== exp.lessons) err(`${code}: 精讲 ${lessons} != ${exp.lessons}`);
    if (questions.length !== exp.questions) err(`${code}: 题目 ${questions.length} != ${exp.questions}`);
  }

  if (!Array.isArray(questions)) { err(`${code}: questions.json 不是数组`); continue; }
  for (const q of questions) {
    if (!new RegExp(`^q-${code}-\\d{3,}$`).test(q.id || '')) err(`${code}: 题目 id 格式错 ${q.id}`);
    if (allQuestionIds.has(q.id)) err(`题目 id 重复: ${q.id}`);
    allQuestionIds.add(q.id);
    if (q.subject && q.subject !== code) err(`${q.id}: subject 不匹配`);
    const hit = pointById.get(q.point);
    if (!hit) err(`${q.id}: point ${q.point} 不存在`);
    else if (q.chapter !== hit.chapter) err(`${q.id}: chapter ${q.chapter} 与知识点所在章 ${hit.chapter} 不一致`);
    if (!Array.isArray(q.options) || q.options.length !== 4) err(`${q.id}: 选项不是 4 个`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) err(`${q.id}: answer 越界`);
    if (!q.q || !q.why) err(`${q.id}: 缺题干或解析`);
  }

  if (!legacy || legacy.subject !== code) err(`${code}: legacy-map.json subject 错`);
  const pmap = legacy?.points || {}, qmap = legacy?.questions || {};
  if (Object.keys(pmap).length !== points) err(`${code}: 知识点旧新映射数 ${Object.keys(pmap).length} != ${points}`);
  if (Object.keys(qmap).length !== questions.length) err(`${code}: 题目旧新映射数 ${Object.keys(qmap).length} != ${questions.length}`);
  if (new Set(Object.values(pmap)).size !== Object.keys(pmap).length) err(`${code}: 知识点映射目标重复`);
  if (new Set(Object.values(qmap)).size !== Object.keys(qmap).length) err(`${code}: 题目映射目标重复`);
  for (const v of Object.values(pmap)) if (!pointById.has(v)) err(`${code}: 知识点映射目标不存在 ${v}`);
  const qids = new Set(questions.map((q) => q.id));
  for (const v of Object.values(qmap)) if (!qids.has(v)) err(`${code}: 题目映射目标不存在 ${v}`);
  const jsMap = legacyMaps[code];
  if (!jsMap || JSON.stringify(jsMap) !== JSON.stringify({ points: pmap, questions: qmap })) {
    err(`${code}: legacy-map.js 与 legacy-map.json 不一致`);
  }
}

// 根目录旧入口兼容拷贝
for (const f of ['data.json', 'questions.json']) {
  const a = fs.readFileSync(path.join(root, f), 'utf8');
  const b = fs.readFileSync(path.join(root, 'subjects/ds', f), 'utf8');
  if (a !== b) err(`根目录 ${f} 与 subjects/ds/${f} 不一致`);
}

if (errors.length) {
  console.error('校验失败：');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`校验通过：${subjects.map((s) => s.code).join(', ')}；知识点 ${allPointIds.size} 条，题目 ${allQuestionIds.size} 道，精讲 16 道`);
const catalog = subjects.flatMap(meta=>read(meta.data).chapters.flatMap(ch=>
  ch.sections.flatMap(section=>section.points.map(point=>({code:meta.code,ch:ch.id,point})))));
for (const {code,point} of catalog) {
  if(code==='ds' && !point.ask?.trim()) throw Error('缺失回忆问题 '+point.id);
  for(const link of point.related||[]) {
    if(!catalog.some(x=>x.code===link.subject && x.ch===link.chapter && x.point.id===link.point))
      throw Error('关联目标不存在 '+point.id);
  }
}
console.log('回忆提问与关联目标校验通过');
