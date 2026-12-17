const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v101 sb35, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb35/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v116/);
});

test('제3 원칙 4번: 준비 음성·텍스트 → 큰 휘슬 1초 → 바로 진행', () => {
  const rules = read('RULES.md');
  assert.match(rules, /준비 → 휘슬 → 활동 진행/);
  assert.match(rules, /준비 음성과 준비 텍스트/);
  assert.match(rules, /큰 휘슬\(1초\)이 울리면 바로 활동/);
  assert.match(rules, /제5 원칙 참조/);
  assert.match(rules, /준비 음성·텍스트와 휘슬 신호 사이에는 어떤 텍스트도 금지/);
  const core = read('sb-core.js');
  const prep = core.slice(core.indexOf('function prepareReadyStart'), core.indexOf('function openSettingsModal'));
  assert.match(prep, /playReadyVoice\(enterGap\)/);
  assert.match(prep, /whistleLong\(\)/);
  assert.doesNotMatch(prep, /speak\("시작"\)|audio\.start|SB_Audio\.start/);
});

test('왕중왕전·인터벌·서킷 준비 단계 있음', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /function startKing\(fromPrep\)[\s\S]{0,300}prep\.gate/);
  assert.match(wd, /function startRun\(fromPrep\)[\s\S]{0,300}prep\.gate/);
  assert.match(wd, /preparing \? "준비"/);
});

test('셔틀런 숫자 음성 없음, 큰 휘슬 신호만', () => {
  const wd = read('sb-weekday.js');
  const shuttle = wd.slice(wd.indexOf('function mountShuttleBig'), wd.indexOf('function mountWheelBig'));
  assert.doesNotMatch(shuttle, /speak\(String\(cnt\)\)|speak\("출발"\)/);
  assert.match(shuttle, /숫자를 읽지 않고 큰 휘슬 1초 신호만/);
  assert.ok((shuttle.match(/whistleLong\(\)/g) || []).length >= 2);
});
