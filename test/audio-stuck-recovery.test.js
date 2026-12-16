const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const gamefxSrc = fs.readFileSync(path.join(root, 'gamefx.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');

test('equipment top banner text stays on one line', () => {
  const block = css.match(/#app \.reference-tool-nav button \{[^}]*white-space: nowrap !important;/);
  assert.ok(block, 'tool nav buttons must not wrap to two lines');
  assert.doesNotMatch(css, /reference-tool-nav button \{[^}]*white-space: normal/);
});

test('stored 0% volumes recover once and stuck AudioContext falls back to media beep', async () => {
  const storage = new Map([
    ['dojang-sound', 'on'],
    ['dojang-audio-settings-v1', JSON.stringify({ effectVolume: 0, speechVolume: 0, version: 2 })]
  ]);
  const mediaPlays = [];
  class FakeGain {
    constructor() {
      this.gain = {
        value: 1,
        cancelScheduledValues() {},
        setValueAtTime(v) { this.value = v; },
        setTargetAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v) { this.value = v; },
        exponentialRampToValueAtTime(v) { this.value = v; }
      };
    }
    connect() {}
    disconnect() {}
  }
  class StuckContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = {};
    }
    createGain() { return new FakeGain(); }
    createDynamicsCompressor() {
      const p = () => ({ setValueAtTime() {}, value: 0 });
      return { threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), connect() {} };
    }
    createOscillator() {
      return { type: 'sine', frequency: { setValueAtTime() {}, value: 440 }, connect() {}, disconnect() {}, start() {}, stop() {} };
    }
    createBuffer(ch, len, sr) {
      return { duration: 0.1, numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => new Float32Array(len) };
    }
    createBufferSource() { return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} }; }
    resume() { return new Promise(() => {}); } // never settles: stuck context
  }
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
    AudioContext: StuckContext,
    Audio: class {
      constructor(src) { this.src = src; this.volume = 1; }
      play() { mediaPlays.push(this); return Promise.resolve(); }
    },
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    speechSynthesis: { paused: false, speaking: false, pending: false, getVoices: () => [], cancel() {}, resume() {}, speak() {} },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    fetch: async () => ({ ok: false }),
    addEventListener() {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, Number, String, Boolean, Array, Map, Set, Promise, JSON,
    Float32Array, ArrayBuffer, Uint8Array, DataView
  };
  sandbox.window = sandbox;
  vm.runInNewContext(gamefxSrc, sandbox, { filename: 'gamefx.js' });

  const settings = sandbox.dojangAudioSettings.get();
  assert.equal(settings.effectVolume, 100, 'stored 0% effect volume must recover');
  assert.equal(settings.speechVolume, 100, 'stored 0% speech volume must recover');
  assert.equal(JSON.parse(storage.get('dojang-audio-settings-v1')).version, 4);

  sandbox.playGameSound('tap');
  await new Promise(r => setTimeout(r, 450));
  assert.ok(mediaPlays.length >= 1, 'stuck AudioContext must fall back to an audible media beep');
  assert.match(mediaPlays[0].src, /^data:audio\/wav;base64,/);
  assert.ok(mediaPlays[0].volume > 0);
});
