// 多学科清单与分科数据读取接口（给首页/学习中心用，路径都相对本模块）
const ROOT = new URL('./', import.meta.url);

async function fetchJSON(path) {
  const r = await fetch(new URL(path, ROOT), { cache: 'no-cache' });
  if (!r.ok) throw new Error('拿不到 ' + path + '（' + r.status + '）');
  return r.json();
}

export async function loadManifest() {
  const manifest = await fetchJSON('subjects.json');
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.subjects)) {
    throw new Error('subjects.json 格式有误');
  }
  return manifest;
}

export function findSubject(manifest, code) {
  return manifest.subjects.find((s) => s.code === code) || null;
}

// 取一科：返回 { code, meta, data, questions }
// data: { subject, title, version, generated, chapters:[...] }
// questions: [{ id, subject, point, chapter, section, q, options, answer, why }]
export async function loadSubject(code, manifest = null) {
  const mf = manifest || await loadManifest();
  const meta = findSubject(mf, code);
  if (!meta) throw new Error('清单里没有学科：' + code);
  const [data, questions] = await Promise.all([
    fetchJSON(meta.data),
    meta.questions ? fetchJSON(meta.questions) : Promise.resolve([]),
  ]);
  if (data.subject !== code) throw new Error(code + ' 的 data.json subject 字段不匹配');
  if (questions.some((q) => q.subject && q.subject !== code)) throw new Error(code + ' 的 questions.json subject 字段不匹配');
  return { code, meta, data, questions };
}

export async function loadAllSubjects(manifest = null) {
  const mf = manifest || await loadManifest();
  const out = [];
  for (const s of mf.subjects.filter((x) => x.status !== 'planned')) {
    out.push(await loadSubject(s.code, mf));
  }
  return out;
}

// 知识点展平（带章节/小节引用），各页面通用
export function allPoints(data) {
  const out = [];
  for (const c of data.chapters) {
    for (const s of c.sections) {
      for (const p of s.points) out.push({ ...p, ch: c, sec: s });
    }
  }
  return out;
}
