const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function section(start, end) {
  const i = weekday.indexOf(start);
  const j = weekday.indexOf(end, i);
  assert.ok(i !== -1 && j > i, `section ${start} .. ${end}`);
  return weekday.slice(i, j);
}
const shuttleBig = section('function mountShuttleBig', 'function mountWheelBig');
const kingBig = section('function mountKingBig', 'return {\n      mountSetting');
const mondaySettings = section('mountSetting: function', 'mountBig: function');

test('existing live preserved (if104) and Monday scope only markers', () => {
  assert.match(index, /if104/);
  assert.match(weekday, /월요일 \(체력\)/);
});

test('shuttle speed multiplier 0.50-1.50 in 0.05 steps, persisted', () => {
  assert.match(weekday, /function normSpeedMult/);
  assert.match(weekday, /Math\.max\(0\.5, Math\.min\(1\.5, n\)\)/);
  assert.match(weekday, /Math\.round\(n \/ 0\.05\)/);
  assert.match(mondaySettings, /배속 \(0\.50에서 1\.50, 0\.05 단위\)/);
  assert.match(mondaySettings, /0\.05, 0\.5, 1\.5/);
  assert.match(weekday, /ifirst_sb_mon_shuttle_v1/);
  assert.match(shuttleBig, /shuttleSt\.speedMult\.toFixed\(2\)/);
  assert.match(shuttleBig, /\/ shuttleSt\.speedMult/);
});

test('shuttle start level 1-21 control, persisted and used', () => {
  assert.match(weekday, /shuttleSt\.startLevel = clampNum\(shuttleSt\.startLevel, 1, 21, 1\)/);
  assert.match(mondaySettings, /시작 단계 \(1에서 21\)/);
  assert.match(mondaySettings, /1, 1, 21/);
  assert.match(shuttleBig, /for \(var lv = shuttleSt\.startLevel; lv <= 21; lv\+\+\)/);
});

test('shuttle ready voice then big whistle only, no number voice', () => {
  assert.match(shuttleBig, /phase = "prep"/);
  assert.match(shuttleBig, /"준비"/);
  assert.match(shuttleBig, /Core\.audio\.speak\("준비"\)/);
  assert.doesNotMatch(shuttleBig, /speak\("출발"\)|speak\(String\(cnt\)\)/);
  assert.match(shuttleBig, /Core\.audio\.whistleLong\(\)/);
  assert.match(shuttleBig, /singleLine: true/);
});

test('shuttle pause preserves remaining leg time exactly', () => {
  assert.match(shuttleBig, /remainMs = Math\.max\(0, endsAt - Date\.now\(\)\)/);
  assert.match(shuttleBig, /schedule\(remainMs == null \? 0 : remainMs\)/);
  assert.match(shuttleBig, /endsAt = Date\.now\(\) \+ ms/);
  assert.doesNotMatch(shuttleBig, /일시정지[\s\S]{0,200}scheduleNext/);
});

test('shuttle existing distance goal count modes kept', () => {
  assert.match(mondaySettings, /\[5, 8, 10, 15, 20\]/);
  assert.match(mondaySettings, /목표 없음/);
  assert.match(mondaySettings, /편도 카운트/);
  assert.match(mondaySettings, /왕복 카운트/);
  assert.match(shuttleBig, /목표 달성!/);
  assert.match(shuttleBig, /showResult/);
});

test('king roster input by newline/comma, deduped and persisted', () => {
  assert.match(weekday, /rosterText: ""/);
  assert.match(weekday, /function parseKingRoster/);
  assert.match(weekday, /\.split\(\/\[\\n,\]\+\/\)/);
  assert.match(mondaySettings, /참가자 명단/);
  assert.match(mondaySettings, /줄바꿈 또는 쉼표/);
  assert.match(weekday, /ifirst_sb_mon_king_v1/);
});

test('king elimination records order and elapsed, ranking shown', () => {
  assert.match(kingBig, /function eliminate\(nm\)/);
  assert.match(kingBig, /eliminated\.push\(\{ name: nm, order: eliminated\.length \+ 1, elapsed: elapsed \}\)/);
  assert.match(kingBig, /탈락한 친구 이름을 누르세요/);
  assert.match(kingBig, /순위  /);
  assert.match(kingBig, /eliminatedRank/);
  assert.match(kingBig, /탈락 취소/);
  /* last survivor cannot be eliminated */
  assert.match(kingBig, /alive\.length <= 1/);
});

test('king winner auto when one survivor, otherwise pick by name', () => {
  assert.match(kingBig, /if \(alive\.length === 1\) \{\s*confirmWinner\(alive\[0\]\)/);
  assert.match(kingBig, /pickingWinner = true/);
  assert.match(kingBig, /우승자를 선택하세요/);
  assert.match(kingBig, /"👑 " \+ winner \+ " 우승!"/);
  assert.match(kingBig, /singleLine: true/);
  assert.match(kingBig, /showResult/);
  assert.match(kingBig, /공동 2위/);
});

test('king moves add/remove min 1 max 12, random order toggle shuffles on start', () => {
  assert.match(weekday, /KING_MIN_MOVES = 1/);
  assert.match(weekday, /KING_MAX_MOVES = 12/);
  assert.match(mondaySettings, /\+ 동작 추가/);
  assert.match(mondaySettings, /kingSt\.moves\.length <= KING_MIN_MOVES/);
  assert.match(mondaySettings, /kingSt\.moves\.length >= KING_MAX_MOVES/);
  assert.match(weekday, /randomOrder: false/);
  assert.match(mondaySettings, /랜덤 순서/);
  assert.match(kingBig, /if \(kingSt\.randomOrder\) moves = shuffle\(baseMoves\)/);
});

test('king existing transition interval kept', () => {
  assert.match(mondaySettings, /\[15, 20, 30, 45, 60\]/);
  assert.match(mondaySettings, /초마다 전환/);
  assert.match(kingBig, /Math\.floor\(elapsed \/ stepSec\(\)\) % moves\.length/);
  assert.match(kingBig, /elapsed % stepSec\(\) === 0\) Core\.audio\.whistle\(\)/);
});
