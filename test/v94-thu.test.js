const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'sb-weekday.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function thuSection() {
  const i = weekday.indexOf('function buildThursday()');
  const j = weekday.indexOf('function buildFriday()', i);
  assert.ok(i !== -1 && j > i);
  return weekday.slice(i, j);
}
const thu = thuSection();
function sub(name, next) {
  const i = thu.indexOf('function ' + name);
  const j = next ? thu.indexOf('function ' + next, i) : thu.length;
  assert.ok(i !== -1 && j > i, name);
  return thu.slice(i, j);
}

test('cache/live preserved: index if104 untouched marker', () => {
  assert.match(index, /if104/);
});

test('student phones really connect in Thursday (v102): QR modal, /join token, no fake power', () => {
  assert.match(thu, /Core\.showQrModal\(title, phoneJoinUrl\(\)/);
  assert.match(thu, /"\/join\?code="/);
  assert.match(thu, /"&jt=" \+ encodeURIComponent\(phone\.joinToken\)/);
  assert.doesNotMatch(thu, /randInt\(45, 99\)/);
  assert.doesNotMatch(thu, /터치 테스트/);
  assert.doesNotMatch(thu, /학생 폰 실시간 연결은 준비 중/);
  assert.match(thu, /심판 폰 실시간 연결은 준비 중이에요 \(제미나이 숙제\)/);
  assert.match(thu, /QR 대기 중/);
});

test('referee: court 1-10 selection, points 1/2/3/4/6 without +5, penalty tap +1 long +2', () => {
  assert.match(thu, /\[1, 2, 3, 4, 5, 6, 7, 8, 9, 10\]/);
  assert.match(thu, /refSt\.court = Math\.round\(clampNum\(refSt\.court, 1, 10, 1\)\)/);
  const ref = sub('mountRefereeBig', 'mountComboBig');
  assert.match(ref, /\[\[1, "\+1 주먹"\], \[2, "\+2 몸통"\], \[3, "\+3 상단"\], \[4, "\+4 몸통회전"\], \[6, "\+6 머리회전"\]\]/);
  assert.doesNotMatch(ref, /"\+5/);
  assert.match(ref, /applyPenalty\(2\)/);
  assert.match(ref, /\}, 550\)/);
  assert.match(ref, /applyPenalty\(e && e\.shiftKey \? 2 : 1\)/);
  assert.match(ref, /감점 \(상대 \+1 · 길게 \+2\)/);
});

test('combo: no auto-draw on entry, auto-advance intervals, cumulative tier, reset, item add/delete', () => {
  const combo = sub('mountComboBig', 'mountStrikeBig');
  assert.match(combo, /paintEmpty\(\);\n      syncAutoBtn\(\);/); // v98: 자동 넘김 표시 통일
  assert.doesNotMatch(combo, /big\.foot\.append\(drawBtn, autoBtn, rstBtn\);\n      rollCombo/);
  assert.match(thu, /\[2, 3, 4, 5, 6, 8, 10\]/);
  assert.match(combo, /comboSt\.total \+= seq\.length/);
  assert.match(thu, /total >= 49/);
  assert.match(thu, /LEGENDARY MASTER/);
  assert.match(combo, /comboSt\.total = 0/);
  assert.match(thu, /dojang_thursday_combos_v1/);
  assert.match(thu, /항목 추가/);
  assert.match(thu, /comboSt\.items\.splice\(i, 1\)/);
  assert.match(thu, /del\.disabled = comboSt\.items\.length <= 1/);
});

test('boss: 4 bosses, mode, shield cutlines, crit/super rules, damage log, defeat', () => {
  assert.match(thu, /바위 골렘/);
  assert.match(thu, /암흑 대마왕/);
  assert.match(thu, /hp: 18000, sec: 60/);
  assert.match(thu, /\[100, 150, 180, 220, 260\]/);
  const boss = sub('mountBossBig', 'mountRelayBig');
  assert.match(boss, /p < bossSt\.minPower/);
  assert.match(boss, /튕겨냄/);
  assert.match(boss, /p >= 350/);
  assert.match(boss, /p \* 2\.2/);
  assert.match(boss, /p >= 260/);
  assert.match(boss, /p \* 1\.5/);
  assert.match(boss, /Math\.max\(40, Math\.round\(p \* 0\.65\)\)/);
  assert.match(boss, /dmg >= 180/);
  assert.match(boss, /feed\.length > 20/);
  assert.match(boss, /데미지 로그/);
  assert.match(boss, /function finishDefeat/);
  assert.match(boss, /승리!"/);
  assert.match(boss, /남은 HP/);
  assert.doesNotMatch(boss, /hitBoss\(25\)/);
});

test('strike: sensor settings old key/bounds, team count 1-10, odd blue even red, final ranking', () => {
  assert.match(thu, /dojang_kick_global_settings_v1/);
  assert.match(thu, /threshold: 18, cooldown: 450, powerScale: 1/);
  assert.match(thu, /\["threshold", "감도 기준 \(1~150/);
  assert.match(thu, /\["cooldown", "중복 방지 ms \(100~2000\)"/);
  assert.match(thu, /\["powerScale", "파워 배율 \(0\.01~3\)"/);
  assert.match(thu, /strikeSt\.teams = Math\.max\(minTeams, strikeSt\.teams - 1\)/); // v98: 청홍 최소 2팀
  assert.match(thu, /strikeSt\.teams = Math\.min\(10, strikeSt\.teams \+ 1\)/);
  const strike = sub('mountStrikeBig', 'mountBossBig');
  assert.match(strike, /side: \(i \+ 1\) % 2 === 1 \? "blue" : "red"/);
  assert.match(strike, /최종 순위표/);
  assert.match(strike, /sbw-rank-table/);
  assert.match(strike, /측정된 기록이 없어요/);
  assert.doesNotMatch(strike, /addEventListener\("click"[\s\S]{0,120}count\+\+/);
});

test('relay: time setting incl unlimited, target presets, draw handling, QR team assignment live', () => {
  assert.match(thu, /\[20, 30, 50, 100\]/);
  assert.match(thu, /\[\[0, "무제한"\], \[30, "30초"\], \[60, "60초"\], \[90, "90초"\]\]/);
  const relay = sub('mountRelayBig', 'mountKickCountBig');
  assert.match(relay, /unlimited = relaySt\.seconds <= 0/);
  assert.match(relay, /경과 시간/);
  assert.match(relay, /동점 무승부/);
  assert.match(relay, /릴레이 참가 QR \(홀수 팀 청 · 짝수 팀 홍\)/);
  assert.match(relay, /% 2 === 1 \? \"blue\" : \"red\"/);
});

test('vs result draw is explicit and one-line head', () => {
  assert.match(thu, /🤝 동점 무승부!/);
  assert.match(thu, /singleLine: true/);
  assert.match(css, /\.sbw-hw-notice/);
  assert.match(css, /\.sbw-rank-table/);
  assert.match(css, /\.sbw-boss-log-item\.is-crit/);
});
