const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const gamefxSrc = fs.readFileSync(path.join(root, 'gamefx.js'), 'utf8');

// Regression: the stopwatch start cue ("시작") begins inside prepare()
// (startOnSpeechBegin), then onStart synchronously calls clockAudio.countUp().
// countUp used to reset() -> silence() -> cancelSpeech(), cancelling the
// start voice before it was heard. The countdown timer never calls countUp,
// so its start voice worked while the stopwatch's did not.
test('stopwatch start voice survives countUp() called from onStart', async () => {
  const spoken = [];
  let cancelCalls = 0;
  const synth = {
    paused: false,
    speaking: false,
    pending: false,
    getVoices: () => [{ lang: 'ko-KR', voiceURI: 'ko-local', localService: true, default: true }],
    cancel() { cancelCalls += 1; this.speaking = false; },
    resume() {},
    speak(u) { spoken.push(u); this.speaking = true; }
  };
  const storage = new Map();
  const makeEl = id => ({
    id, hidden: true, disabled: false, value: '', textContent: '', dataset: {},
    setAttribute() {}, getAttribute: () => null, addEventListener() {},
    replaceChildren() {}, add() {}, focus() {}, matches: () => false, closest: () => null
  });
  const els = {};
  ['soundToggle', 'settingsOverlay', 'settingsOpenBtn', 'settingsCloseBtn', 'effectVolumeInput',
   'speechVolumeInput', 'speechRateInput', 'speechVoiceSelect', 'textScaleInput',
   'testEffectBtn', 'testSpeechBtn'].forEach(id => { els[`#${id}`] = makeEl(id); });
  const sandbox = {
    document: {
      hidden: false,
      documentElement: { style: { setProperty() {} } },
      querySelector: sel => els[sel] || null,
      querySelectorAll: () => [],
      getElementById: id => els[`#${id}`] || null,
      addEventListener() {}
    },
    location: { pathname: '/', search: '' },
    URLSearchParams,
    Option: function (text, value) { this.text = text; this.value = value; },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v))
    },
    speechSynthesis: synth,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    fetch: async () => ({ ok: false }),
    addEventListener() {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, Number, String, Boolean, Array, Map, Set, Promise, JSON,
    Float32Array, ArrayBuffer, Uint8Array, DataView
  };
  sandbox.window = sandbox;
  vm.runInNewContext(gamefxSrc, sandbox, { filename: 'gamefx.js' });

  let started = false;
  sandbox.clockAudio.prepare(null, {
    gapMs: 1000,
    startText: '시작',
    startOnSpeechBegin: true,
    onPhase() {},
    onStart() { started = true; sandbox.clockAudio.countUp(0); }
  });

  assert.equal(spoken.length, 1, 'ready cue speaks first');
  assert.equal(spoken[0].text, '준비');
  synth.speaking = false;
  spoken[0].onend();

  await new Promise(r => setTimeout(r, 1150)); // preparation gap

  assert.equal(started, true, 'measurement starts when the start voice begins');
  assert.deepEqual(spoken.map(u => u.text), ['준비', '시작'], 'start voice must be spoken');
  assert.equal(cancelCalls, 0, 'countUp() must not cancel the start voice');
  assert.ok(spoken[1].volume > 0, 'start voice volume must be audible');
  assert.equal(spoken[1].lang, 'ko-KR');
});
