const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const weekday = read('sb-weekday.js');
const css = read('sb-weekday.css');
const records = read('sb-records.js');
const core = read('sb-core.js');
const index = read('index.html');

function section(from, to) {
  const i = weekday.indexOf(from);
  const j = to ? weekday.indexOf(to, i) : weekday.length;
  assert.ok(i !== -1 && j > i, from);
  return weekday.slice(i, j);
}
const thu = section('function buildThursday()', 'function buildFriday()');
const fri = section('function buildFriday()', null);

test('cache sb37, live if104 preserved, version label v100', () => {
  assert.match(index, /sb-core\.js\?v=20261217-sb37/);
  assert.match(index, /sb-weekday\.js\?v=20261217-sb37/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb37"/);
  assert.match(core, /새 스케치북 v118/);
});

test('kickcount: pause during prep keeps prep, skipped excluded from total, preset rename/delete/current', () => {
  const kick = section('function mountKickCountBig', 'mountSetting: function (host, opts, rerender)');
  // 준비 중 일시정지 → 남은 준비 시간을 보관하고 재개 때 준비를 마저 거친다
  assert.match(kick, /status === "running" \|\| status === "resting" \|\| status === "preparing"/);
  assert.match(kick, /pausedPhase = status/);
  assert.match(kick, /준비 중 일시정지했으면 준비 단계를 마저 거친 뒤 시작한다/);
  assert.match(kick, /function beginAfterPrep/);
  // 건너뛴 종목 제외 총횟수: 실제 수행만 누적, 전체 목표 합계로 계산하지 않는다
  assert.match(kick, /var performedTotal = 0, skippedCount = 0/);
  assert.match(kick, /if \(!currentCounted\) performedTotal \+= count/);
  assert.match(kick, /건너뛴 종목 " \+ skippedCount \+ "개 제외/);
  assert.doesNotMatch(kick, /cfg\.items\.reduce\(function \(a, it\) \{ return a \+ it\.target/);
  // 프리셋 이름 변경·삭제·현재 표시
  assert.match(thu, /function isCurrentKickPreset/);
  assert.match(thu, /pr\.name \+ \(isCurrent \? " · 현재" : ""\)/);
  assert.match(thu, /현재 설정은 저장된 프리셋과 달라요/);
  assert.match(thu, /"이름 변경"/);
  assert.match(thu, /"이름 저장"/);
  assert.match(thu, /saveKickPresets\(loadUserKickPresets\(\)\.filter/);
});

test('referee: 10 courts scored together, names/round/time direct input, penalty guide', () => {
  const ref = section('function mountRefereeBig', 'function mountComboBig');
  assert.match(thu, /refSt\.courts = Array\.from\(\{ length: 10 \}/);
  assert.match(ref, /10경기장 동시 채점/);
  assert.match(ref, /sbw-ref-courts/);
  assert.match(ref, /cc\.blue \+ ":" \+ cc\.red/);
  assert.match(ref, /court\(\)\[sideKey\] \+= p\[0\]/);
  assert.match(ref, /감점 사유 보기/);
  assert.match(thu, /var PENALTY_GUIDE = \[/);
  assert.match(thu, /한계선 밖으로 나가기/);
  // 선수명·라운드·시간 직접 입력 (설정)
  assert.match(thu, /"라운드 시간 직접 입력 \(초\)"/);
  assert.match(thu, /"라운드 직접 입력"/);
  assert.match(thu, /curCourt\.blueName = bIn\.value/);
  assert.match(thu, /curCourt\.round = v/);
  assert.match(css, /\.sbw-ref-courts/);
  assert.match(css, /\.sbw-penalty-guide/);
});

test('combo: empty move is never saved, auto label matches state', () => {
  assert.match(thu, /빈 동작은 저장하지 않는다/);
  assert.match(thu, /빈 동작은 저장할 수 없어요/);
  const combo = section('function mountComboBig', 'function mountStrikeBig');
  assert.match(combo, /function syncAutoBtn\(\)/);
  assert.match(combo, /자동 넘기기: 켜짐 \(뽑기 후 시작\)/);
  assert.match(combo, /초기화해도 자동 넘김 설정은 유지한다/);
  // 초기화 뒤에도 표시를 실제 상태와 맞춘다
  assert.match(combo, /paintEmpty\(\);\n        syncAutoBtn\(\);/);
});

test('strike: unlimited + direct time, vs needs 2 teams, per-team sensor', () => {
  assert.match(thu, /제한 시간 0 = 무제한/);
  assert.match(thu, /strikeSt\.seconds = Math\.round\(clampNum\(strikeSt\.seconds, 0, 3600, 30\)\)/);
  assert.match(thu, /\[\[0, "무제한"\], \[15, "15초"\]/);
  assert.match(thu, /"제한 시간 직접 입력 \(초, 0은 무제한\)"/);
  const strike = section('function mountStrikeBig', 'function mountBossBig');
  assert.match(strike, /var unlimited = strikeSt\.seconds <= 0/);
  assert.match(strike, /무제한 · 경과 시간/);
  assert.match(strike, /"종료 · 결과"/);
  // 청홍 1팀 구조 수정: 설정에서 최소 2팀 + 판정 가드
  assert.match(thu, /if \(strikeSt\.mode === "vs" && strikeSt\.teams < 2\) strikeSt\.teams = 2/);
  assert.match(thu, /var minTeams = strikeSt\.mode === "vs" \? 2 : 1/);
  assert.match(strike, /청·홍 파워전은 최소 2팀이 필요해요/);
  // 개인(팀)별 센서 설정
  assert.match(thu, /function teamSensor\(teamId\)/);
  assert.match(thu, /개인 센서 설정/);
  assert.match(thu, /팀만 따로 설정/);
  assert.match(thu, /전체 설정 따르기/);
  assert.match(strike, /개별 센서/);
});

test('boss: quick manual buttons, description, hit reaction, direct time/shield, power cap', () => {
  const boss = section('function mountBossBig', 'function mountRelayBig');
  assert.match(boss, /수동 타격 빠른 버튼/);
  assert.match(boss, /\[100, 180, 260, 350\]/);
  assert.match(boss, /sbw-boss-desc/);
  assert.match(thu, /단단한 바위 갑옷을 발차기로 산산조각 내자!/);
  assert.match(boss, /function bossHitFx/);
  assert.match(boss, /sbw-boss-float/);
  assert.match(css, /@keyframes sbw-boss-shake/);
  assert.match(css, /\.sbw-boss-float\.is-blocked/);
  assert.match(thu, /"방어막 컷라인 직접 입력"/);
  assert.match(thu, /"제한 시간 직접 입력 \(초\)"/);
  assert.match(thu, /var BOSS_POWER_MAX = 500/);
  assert.match(boss, /Math\.min\(BOSS_POWER_MAX/);
  assert.match(boss, /powerIn\.max = String\(BOSS_POWER_MAX\)/);
});

test('relay: direct target/time, leader crown, -1 correction, 0.1s finish record', () => {
  const relay = section('function mountRelayBig', 'function mountKickCountBig');
  assert.match(thu, /"결승선 목표 직접 입력 \(회\)"/);
  assert.match(thu, /"제한 시간 직접 입력 \(초, 0은 무제한\)"/);
  assert.match(relay, /👑 선두!/);
  assert.match(relay, /bSide\.lead\.hidden = !\(bCnt > rCnt\)/);
  assert.match(relay, /"−1 정정"/);
  assert.match(relay, /function correct\(side\)/);
  assert.match(relay, /달성 기록 " \+ \(elapsedMs \/ 1000\)\.toFixed\(1\) \+ "초"/);
  assert.match(relay, /var elapsedMs = 0/);
  assert.match(css, /\.sbw-relay-lead/);
});

test('charades: recipes, recent reset, long-press edit, keyboard', () => {
  assert.match(fri, /function charRecipes\(\)/);
  assert.match(fri, /DojangCharades\.RECIPES/);
  assert.match(fri, /🧪 추천 조합/);
  assert.match(fri, /최근 단어 리셋/);
  assert.match(fri, /window\.localStorage\.setItem\(CHAR_RECENT_KEY, JSON\.stringify\(\[\]\)\)/);
  assert.match(fri, /길게 눌러 수정 \(옛 화면 420ms\)/);
  assert.match(fri, /\}, 420\);/);
  assert.match(fri, /topicEditId = t\.id;\n            rerender\(\);/);
  assert.match(fri, /function onCharKey\(e\)/);
  assert.match(fri, /"Space", "Enter", "ArrowRight", "PageDown"/);
  assert.match(fri, /"KeyX", "ArrowLeft", "PageUp"/);
  assert.match(fri, /document\.removeEventListener\("keydown", onCharKey\)/);
});

test('jump records PIN token uses the old setSpecToken path', () => {
  assert.match(records, /function writeSpecToken\(token\)/);
  assert.match(records, /typeof window\.setSpecToken === "function"/);
  assert.match(records, /window\.setSpecToken\(token \|\| ""\)/);
  assert.match(records, /writeSpecToken\(res\.data\.token\)/);
  assert.match(records, /if \(readSpecToken\(\) === token\) writeSpecToken\(""\)/);
  // 직접 sessionStorage에 쓰는 곳은 폴백 한 곳뿐이다
  const directWrites = records.match(/sessionStorage\.setItem\(TOKEN_KEY/g) || [];
  assert.equal(directWrites.length, 1);
});
