const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'ifirst-upgrade.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');
const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');

test('TV 안전 여백 설정 토글이 있고 기본 켜짐이다', () => {
  assert.match(html, /data-tv-safe="on" aria-pressed="true"/);
  assert.match(html, /data-tv-safe="off" aria-pressed="false"/);
  assert.match(js, /getItem\(TV_SAFE_KEY\) !== 'off'/);
});

test('고정 모드 스케일에 안전 여백 계수가 적용된다 (16:10·16:9 잘림 방지)', () => {
  const m = js.match(/TV_SAFE_FACTOR = ([\d.]+)/);
  assert.ok(m, 'TV_SAFE_FACTOR 상수 존재');
  const factor = Number(m[1]);
  assert.ok(factor >= 0.9 && factor <= 0.96, `여백 계수 ${factor}는 위아래 2~5% 수준`);
  assert.match(js, /Math\.min\(vw \/ FIXED_W, vh \/ FIXED_H\)\) \* safeFactor/);
});

test('기기 맞춤 모드에서는 위아래 패딩으로 여백을 유지하고 넘치지 않는다', () => {
  assert.match(css, /--tv-safe-y: clamp\(10px, 3\.5dvh, 36px\)/);
  assert.match(css, /body\.tv-safe-on:not\(\.ifirst-fixed-1610\) #app\.app-shell/);
  assert.match(css, /min-height: calc\(100dvh - \(var\(--tv-safe-y\) \* 2\)\)/);
});

test('AGENTS.md에 화면 안전 여백 약속이 규칙으로 있다', () => {
  assert.match(agents, /갤럭시 탭 S7\+ 16:10과 크롬캐스트 TV 16:9/);
  assert.match(agents, /위아래 안전 여백을 항상 유지/);
  assert.match(agents, /장비실 스타일\(이름만, 한 줄, 동일 디자인\)/);
});

test('요일 배너는 큰 컨테이너 없이 장비실처럼 칸이 바로 나란히 있다', () => {
  assert.match(css, /#app \.reference-day-banner,\s*#app \.program-header-wrap \{\s*background: transparent !important;\s*border: 0 !important;/);
  assert.match(css, /#app \.reference-day-tabs,\s*#app \.ml-tools,\s*#app \.sparring-tabs \{\s*background: transparent !important;\s*border: 0 !important;/);
});

test('배너 텍스트 아래 밑줄이 없고 선택은 배경색으로만 구분한다', () => {
  assert.match(css, /#app \.reference-tool-nav button::after,[\s\S]*?display: none !important;/);
  assert.match(css, /border-bottom-width: 1px !important;\s*text-decoration: none !important;/);
});
