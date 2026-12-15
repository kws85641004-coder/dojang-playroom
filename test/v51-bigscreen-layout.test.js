const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');
const v51 = css.slice(css.indexOf('/* === v51:'));

test('v51 kick challenge keeps gear and bottom power text visible', () => {
  assert.ok(v51.length > 0);
  assert.match(v51, /kick-hits strong \{\s*font-size: clamp\(40px, min\(5\.2vw, 8\.5dvh\), 72px\)/);
  assert.match(v51, /\.kick-power \{[^}]*flex: 0 0 auto/);
  assert.match(v51, /\.kick-team h3 \{[^}]*flex: 0 0 auto[^}]*overflow: visible/);
  assert.match(v51, /\.kick-team-gear-btn \{\s*display: none !important;/);
});

test('v51 boss minions do not overlap and clock stays one line', () => {
  assert.match(v51, /\.boss-clock \{[^}]*white-space: nowrap/);
  assert.match(v51, /boss-hp-head strong small \{[^}]*display: block/);
  assert.match(v51, /is-minion-stage \.boss-minion-face \{\s*font-size: clamp\(52px, min\(7\.5vw, 13dvh\), 112px\)/);
  assert.match(v51, /is-minion-stage \{[^}]*overflow: hidden/);
});

test('v51 power big screen moves buttons up and drops outer frame', () => {
  assert.match(v51, /\.pb-controls \{\s*order: -1/);
  assert.match(v51, /\.pb-stage \{[^}]*border: 0[^}]*background: none/);
  assert.match(v51, /data-mode="team"\] \.pb-meter-hero \{\s*display: none/);
  assert.match(v51, /\.pb-card-num \{\s*font-size: clamp\(30px, min\(3\.8vw, 6\.5dvh\), 52px\)/);
  assert.match(v51, /\.pb-card-num-row \{[^}]*justify-content: center/);
});

test('v51 kids phone ended screen has no dojang home button', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.doesNotMatch(app, /도장 홈으로/);
  assert.match(app, /phoneLeft\)\{[\s\S]*?다시 접속[\s\S]*?나가기/);
});
