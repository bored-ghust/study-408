// 进度数据模型与旧版迁移（纯函数，不碰 localStorage；浏览器和 node 校验脚本共用）
export const STORE_VERSION = 2;

export function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

export function blankSubject() {
  return { mark: {}, wrong: {}, seen: {}, review: {}, retry: {}, quiz: { got: 0, all: 0, wrong: [] } };
}

export function blankStore() {
  return { v: STORE_VERSION, subjects: {} };
}

export function hasUnmapped(u) {
  if (!u) return false;
  return Object.values(u).some((a) => Array.isArray(a) && a.length > 0);
}

function copyMapKeys(raw, valueOk) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!valueOk(v)) continue;
    out[k] = v;
  }
  return out;
}

// 把 v1 的 {mark,wrong,seen,review,retry} + study408.quiz.v1 迁成某一科的新结构。
// 无法映射/值非法的记录不丢，放进 unmapped 并计数上报。
export function migrateV1(legacy, quiz, map, code = 'ds') {
  const legacyObj = isPlainObject(legacy) ? legacy : {};
  const pMap = isPlainObject(map?.points) ? map.points : {};
  const qMap = isPlainObject(map?.questions) ? map.questions : {};
  const out = blankSubject();
  const unmapped = { mark: [], wrong: [], seen: [], review: [], retry: [], quizWrong: [] };

  if (isPlainObject(legacyObj.mark)) {
    for (const [k, v] of Object.entries(legacyObj.mark)) {
      const nid = pMap[k];
      if (!nid || ![0, 1, 2].includes(v)) unmapped.mark.push({ key: k, value: v });
      else out.mark[nid] = v;
    }
  }
  if (isPlainObject(legacyObj.wrong)) {
    for (const [k, v] of Object.entries(legacyObj.wrong)) {
      const nid = pMap[k];
      if (typeof v !== 'string') unmapped.wrong.push({ key: k, value: v });
      else if (!nid) unmapped.wrong.push({ key: k, value: v });
      else out.wrong[nid] = v;
    }
  }
  if (isPlainObject(legacyObj.seen)) {
    for (const [k, v] of Object.entries(legacyObj.seen)) {
      const nid = pMap[k];
      if (!nid) unmapped.seen.push({ key: k, value: v });
      else out.seen[nid] = v;
    }
  }
  if (isPlainObject(legacyObj.review)) {
    for (const [k, v] of Object.entries(legacyObj.review)) {
      const nid = pMap[k];
      const ok = isPlainObject(v) && Number.isFinite(v.due) && Number.isInteger(v.streak) && v.streak >= 0 && v.streak <= 4;
      if (!nid || !ok) unmapped.review.push({ key: k, value: v });
      else out.review[nid] = { streak: v.streak, due: v.due };
    }
  }
  // retry 用的是题号：必须走旧题号→新题号映射，不能拿知识点加前缀
  if (isPlainObject(legacyObj.retry)) {
    for (const [k, v] of Object.entries(legacyObj.retry)) {
      const nid = qMap[k];
      if (!nid || ![0, 1, 2].includes(v)) unmapped.retry.push({ key: k, value: v });
      else out.retry[nid] = v;
    }
  }
  // 累计答题统计（旧独立 key: study408.quiz.v1）
  if (isPlainObject(quiz)) {
    const got = Number(quiz.got), all = Number(quiz.all);
    if (Number.isFinite(got) && got >= 0) out.quiz.got = got;
    if (Number.isFinite(all) && all >= 0) out.quiz.all = all;
    if (Array.isArray(quiz.wrong)) {
      for (const k of quiz.wrong) {
        const nid = pMap[k];
        if (nid) { if (!out.quiz.wrong.includes(nid)) out.quiz.wrong.push(nid); }
        else unmapped.quizWrong.push({ key: k, value: k });
      }
    }
  }

  const has = hasUnmapped(unmapped);
  if (has) out.unmapped = unmapped;
  const count = Object.values(unmapped).reduce((n, a) => n + a.length, 0);
  const report = {
    subject: code,
    source: isPlainObject(legacy) || isPlainObject(quiz) ? 'v1' : 'empty',
    mapped: {
      mark: Object.keys(out.mark).length,
      wrong: Object.keys(out.wrong).length,
      seen: Object.keys(out.seen).length,
      review: Object.keys(out.review).length,
      retry: Object.keys(out.retry).length,
      quizWrong: out.quiz.wrong.length,
    },
    unmappedCount: count,
    unmapped,
  };
  return { subjectData: out, report };
}

function fail(msg) {
  throw new Error('进度文件格式有误' + (msg ? '：' + msg : ''));
}

function checkBadValue(cond, msg) { if (!cond) fail(msg); }

// 校验并规整 v2 某一科的进度数据（也接受导入的 v2 备份）。
export function normalizeSubjectData(raw) {
  if (!isPlainObject(raw)) fail('subject 不是对象');
  const out = blankSubject();
  if (raw.mark !== undefined) {
    checkBadValue(isPlainObject(raw.mark), 'mark');
    for (const [k, v] of Object.entries(raw.mark)) {
      checkBadValue([0, 1, 2].includes(v), 'mark 值');
      out.mark[k] = v;
    }
  }
  if (raw.wrong !== undefined) {
    checkBadValue(isPlainObject(raw.wrong), 'wrong');
    for (const [k, v] of Object.entries(raw.wrong)) {
      checkBadValue(typeof v === 'string', 'wrong 值');
      out.wrong[k] = v;
    }
  }
  if (raw.seen !== undefined) {
    checkBadValue(isPlainObject(raw.seen), 'seen');
    for (const [k, v] of Object.entries(raw.seen)) out.seen[k] = v;
  }
  if (raw.review !== undefined) {
    checkBadValue(isPlainObject(raw.review), 'review');
    for (const [k, v] of Object.entries(raw.review)) {
      checkBadValue(isPlainObject(v) && Number.isFinite(v.due) && Number.isInteger(v.streak) && v.streak >= 0 && v.streak <= 4, 'review 值');
      out.review[k] = { streak: v.streak, due: v.due };
    }
  }
  if (raw.retry !== undefined) {
    checkBadValue(isPlainObject(raw.retry), 'retry');
    for (const [k, v] of Object.entries(raw.retry)) {
      checkBadValue([0, 1, 2].includes(v), 'retry 值');
      out.retry[k] = v;
    }
  }
  if (raw.quiz !== undefined) {
    checkBadValue(isPlainObject(raw.quiz), 'quiz');
    const got = raw.quiz.got, all = raw.quiz.all;
    checkBadValue(Number.isFinite(got) && got >= 0, 'quiz.got');
    checkBadValue(Number.isFinite(all) && all >= 0, 'quiz.all');
    const wrong = raw.quiz.wrong;
    checkBadValue(Array.isArray(wrong) && wrong.every((x) => typeof x === 'string'), 'quiz.wrong');
    out.quiz = { got, all, wrong: Array.from(new Set(wrong)) };
  }
  if (raw.unmapped !== undefined) {
    checkBadValue(isPlainObject(raw.unmapped), 'unmapped');
    out.unmapped = raw.unmapped;
  }
  return out;
}

export function normalizeV2(raw) {
  if (!isPlainObject(raw) || raw.v !== STORE_VERSION || !isPlainObject(raw.subjects)) fail('v2 顶层');
  const out = { v: STORE_VERSION, subjects: {} };
  for (const [code, data] of Object.entries(raw.subjects)) out.subjects[code] = normalizeSubjectData(data);
  if (isPlainObject(raw.migrations)) out.migrations = raw.migrations;
  return out;
}

export function isV1(raw) {
  return isPlainObject(raw) && raw.v === 1 && isPlainObject(raw.mark);
}
