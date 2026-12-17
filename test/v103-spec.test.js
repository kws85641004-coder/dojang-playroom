'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('cache sb39, live if104 preserved, version label v106', () => {
  const index = read('index.html');
  const core = read('sb-core.js');
  assert.match(index, /sb-records\.js\?v=20261217-sb39/);
  assert.match(index, /sb-records\.css\?v=20261217-sb39/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb39"/);
  assert.match(core, /새 스케치북 v120/);
});

test('스펙쌓기 홈 항목이 실동작(ready)이고 records 모듈이 spec 도구로 라우팅된다', () => {
  const home = read('sb-home.js');
  const records = read('sb-records.js');
  assert.match(home, /\{ id: "spec"[^}]*ready: true \}/);
  assert.match(records, /opts\.toolId === "spec"/);
  assert.match(records, /specMountBig\(opts\.onExitToSetting\)/);
});

test('스펙쌓기는 옛 서버 API를 계승한다 (PIN·명단·기록·일괄·수정·삭제)', () => {
  const records = read('sb-records.js');
  for (const ep of ['/api/spec/status', '/api/spec/auth', '/api/spec/roster', '/api/spec/records', '/api/spec/records/batch']) {
    assert.ok(records.includes(ep), ep);
  }
  assert.match(records, /"X-Spec-Session"/);
  assert.match(records, /method: "PUT"/);
  assert.match(records, /method: "DELETE"/);
});

test('서버 기록 형식과 일치한다 (studentName, batchId, 허용 분류)', () => {
  const records = read('sb-records.js');
  const specPart = records.slice(records.indexOf('스펙쌓기 (새 스케치북'));
  assert.match(specPart, /r\.studentName/);
  assert.doesNotMatch(specPart, /r\.name \+ " · " \+ r\.title/);
  assert.match(specPart, /batchId: specState\.batchId/);
  assert.match(specPart, /records: selected\.map/);
  assert.match(specPart, /SPEC_KINDS = \["심사", "행사", "기타", "스펙"\]/);
  assert.doesNotMatch(specPart, /"대회", "행사", "합숙"/);
  // 지난 연도 기록은 조회 전용
  assert.match(specPart, /r\.sourceYear/);
  assert.match(specPart, /조회 전용/);
});
