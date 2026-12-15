const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'boss-raid.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'boss-raid.css'), 'utf8');
const fx = fs.readFileSync(path.join(root, 'gamefx.js'), 'utf8');

test('v50 boss minion stage precedes boss appearance', () => {
  assert.match(js, /MINION_COUNT = 10/);
  assert.match(js, /BOSS_SIDE_MINIONS = 6/);
  assert.match(js, /maxHp \* 0\.3/);
  assert.match(js, /function stage\(\)/);
  assert.match(js, /afterDamageStageFx/);
  assert.match(js, /등장!!/);
  for (const id of ['golem', 'tiger', 'dragon', 'demon']) assert.match(js, new RegExp(`${id}: \\[`));
});

test('v50 minions fall with cries and boss defeat shows numbers', () => {
  assert.match(js, /MINION_CRIES/);
  assert.match(js, /으악!/);
  assert.match(js, /minionDown/);
  assert.match(js, /bossWin/);
  assert.match(js, /is-gloating/);
  assert.match(js, /남은 부하/);
  assert.match(css, /\.boss-minion\.is-fallen/);
  assert.match(css, /rotate\(96deg\)/);
  assert.match(css, /\.boss-minions\.is-boss-stage \.boss-minion:nth-child\(6\)/);
  assert.match(fx, /kind === 'minionDown'/);
  assert.match(fx, /kind === 'bossWin'/);
});

test('v50 big-screen minion layer shares center column', () => {
  assert.match(css, /data-sf-thu="boss"\]\[data-dojang-focus-host="true"\] \.boss-arena \.boss-minions \{[^}]*grid-column: 2/s);
});

const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const phoneCss = fs.readFileSync(path.join(root, 'phone-room.css'), 'utf8');
const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

test('v50 phone battery saving: dark standby, brighten on score, no animation', () => {
  assert.match(phoneCss, /#kickLockOverlay \{\s*background: #000 !important;/);
  assert.match(phoneCss, /#kickLockOverlay \* \{\s*animation: none !important;/);
  assert.match(phoneCss, /#kickLockOverlay\.is-bright > div/);
  assert.match(appJs, /overlay\.classList\.add\('is-bright'\)/);
  assert.match(appJs, /1400\)/);
  assert.doesNotMatch(phoneCss, /referee-pad[^}]*animation: none/);
});

test('v50 phone battery saving: sensor throttle keeps peak accuracy', () => {
  assert.match(appJs, /lastMotionSampleAt<33/);
  assert.match(appJs, /!state\.motionPeak&&rawMag!==null/);
});

test('v50 low battery relayed to coach screen only when supported', () => {
  assert.match(appJs, /navigator\.getBattery/);
  assert.match(appJs, /phoneBatteryPayload/);
  assert.match(appJs, /paintLowBatteryBanner/);
  assert.match(appJs, /person\.battery<=20&&!person\.batteryCharging/);
  assert.match(serverJs, /person\.battery = Math\.max\(0, Math\.min\(100/);
  assert.match(serverJs, /wasLow !== isLow/);
});
