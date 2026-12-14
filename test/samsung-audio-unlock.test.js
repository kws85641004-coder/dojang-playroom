const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const gamefxSrc = fs.readFileSync(path.join(root, 'gamefx.js'), 'utf8');
const bgmSrc = fs.readFileSync(path.join(root, 'arcade-bgm.js'), 'utf8');
const ifirstSrc = fs.readFileSync(path.join(root, 'ifirst-upgrade.js'), 'utf8');
const charadesSrc = fs.readFileSync(path.join(root, 'charades-game.js'), 'utf8');
const poomsaeSrc = fs.readFileSync(path.join(root, 'poomsae-study.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('audio modules share dojangGetSharedAudioContext and consistent sound storage key', () => {
  assert.match(gamefxSrc, /window\.dojangGetSharedAudioContext\s*=\s*audio/);
  assert.match(bgmSrc, /const SOUND_KEY = 'dojang-sound'/);
  assert.match(bgmSrc, /dojangGetSharedAudioContext/);
  assert.match(ifirstSrc, /dojangGetSharedAudioContext/);
  assert.match(charadesSrc, /dojangGetSharedAudioContext/);
  assert.match(indexHtml, /dojangGetSharedAudioContext/);
  assert.match(poomsaeSrc, /synth\.paused && typeof synth\.resume === 'function'/);
});

test('gamefx recovers from suspended AudioContext, silence(), paused TTS, and falls back to WAV on TTS error', async () => {
  let ctxCount = 0;
  let oscStarted = 0;
  let bufStarted = 0;
  let lastMasterGain = null;
  let resumeResolve = null;

  class FakeGain {
    constructor() {
      this.value = 1;
      this.gain = {
        value: 1,
        cancelScheduledValues: () => {},
        setValueAtTime: v => { this.value = v; this.gain.value = v; },
        setTargetAtTime: v => { this.value = v; this.gain.value = v; },
        linearRampToValueAtTime: v => { this.value = v; this.gain.value = v; },
        exponentialRampToValueAtTime: v => { this.value = v; this.gain.value = v; }
      };
    }
    connect() {}
    disconnect() {}
  }

  class FakeAudioContext {
    constructor() {
      ctxCount += 1;
      this.state = 'suspended';
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = {};
      this.gains = [];
    }
    createGain() {
      const g = new FakeGain();
      this.gains.push(g);
      if (this.gains.length === 1) lastMasterGain = g;
      return g;
    }
    createDynamicsCompressor() {
      return {
        threshold: { setValueAtTime() {}, value: 0 },
        knee: { setValueAtTime() {}, value: 0 },
        ratio: { setValueAtTime() {}, value: 0 },
        attack: { setValueAtTime() {}, value: 0 },
        release: { setValueAtTime() {}, value: 0 },
        connect() {}
      };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 440 },
        connect() {},
        disconnect() {},
        start: () => { oscStarted += 1; },
        stop() {}
      };
    }
    createBuffer(ch, len, sr) {
      return {
        duration: 0.2,
        numberOfChannels: ch,
        length: len,
        sampleRate: sr,
        getChannelData: () => new Float32Array(len)
      };
    }
    createBufferSource() {
      return {
        buffer: null,
        playbackRate: { value: 1 },
        connect() {},
        disconnect() {},
        start: () => { bufStarted += 1; },
        stop() {}
      };
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 1000 }, Q: { value: 1 }, connect() {} };
    }
    decodeAudioData(_bytes, ok) {
      const buf = this.createBuffer(1, 100, 44100);
      if (ok) ok(buf);
      return Promise.resolve(buf);
    }
    resume() {
      return new Promise(resolve => {
        resumeResolve = () => {
          this.state = 'running';
          this.currentTime = 0.5;
          resolve();
        };
      });
    }
  }

  let cancelCalls = 0;
  let resumeCalls = 0;
  const spoken = [];
  const synth = {
    paused: true,
    speaking: false,
    pending: false,
    getVoices: () => [{ lang: 'ko-KR', voiceURI: 'ko-local', localService: true, default: true }],
    cancel() { cancelCalls += 1; },
    resume() { resumeCalls += 1; this.paused = false; },
    speak(u) {
      spoken.push(u);
      // Simulate Android Samsung Browser TTS failure on first cue
      if (typeof u.onerror === 'function') u.onerror({ error: 'not-allowed' });
    }
  };

  const storage = new Map();
  const listeners = new Map();
  const makeEl = (id) => ({
    id,
    hidden: true,
    disabled: false,
    value: '',
    textContent: '',
    dataset: {},
    attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.get(k) ?? null; },
    addEventListener(evt, fn) { (listeners.get(`${id}:${evt}`) || listeners.set(`${id}:${evt}`, []).get(`${id}:${evt}`)).push(fn); },
    replaceChildren() {},
    add() {},
    focus() {},
    matches: () => false,
    closest: () => null
  });

  const els = {
    '#soundToggle': makeEl('soundToggle'),
    '#settingsOverlay': makeEl('settingsOverlay'),
    '#settingsOpenBtn': makeEl('settingsOpenBtn'),
    '#settingsCloseBtn': makeEl('settingsCloseBtn'),
    '#effectVolumeInput': makeEl('effectVolumeInput'),
    '#speechVolumeInput': makeEl('speechVolumeInput'),
    '#speechRateInput': makeEl('speechRateInput'),
    '#speechVoiceSelect': makeEl('speechVoiceSelect'),
    '#textScaleInput': makeEl('textScaleInput'),
    '#testEffectBtn': makeEl('testEffectBtn'),
    '#testSpeechBtn': makeEl('testSpeechBtn')
  };

  const doc = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    querySelector: sel => els[sel] || null,
    querySelectorAll: () => [],
    getElementById: id => els[`#${id}`] || null,
    addEventListener() {}
  };

  const sandbox = {
    window: null,
    document: doc,
    location: { pathname: '/', search: '' },
    URLSearchParams,
    Option: function (text, value) { this.text = text; this.value = value; },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v))
    },
    AudioContext: FakeAudioContext,
    speechSynthesis: synth,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) }),
    addEventListener() {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Map,
    Set,
    Promise,
    JSON,
    Float32Array,
    ArrayBuffer
  };
  sandbox.window = sandbox;

  vm.runInNewContext(gamefxSrc, sandbox, { filename: 'gamefx.js' });
  await new Promise(r => setTimeout(r, 20)); // allow WAV preload fetch

  // 1) Suspended AudioContext defers tone until resume resolves
  sandbox.playGameSound('draw');
  assert.equal(ctxCount, 1);
  assert.equal(oscStarted, 0, 'should not start oscillator while AudioContext is suspended');
  resumeResolve();
  await new Promise(r => setTimeout(r, 10));
  assert.ok(oscStarted > 0, 'oscillator must start immediately after AudioContext resumes');
  assert.ok(lastMasterGain.value > 0, 'master gain must be positive after resume');

  // 2) silence() followed by playGameSound('tap') restores master.gain > 0 immediately
  sandbox.clockAudio.stop();
  assert.equal(lastMasterGain.value, 0, 'clockAudio.stop() silences master gain');
  const beforeTap = oscStarted;
  sandbox.playGameSound('tap');
  assert.ok(oscStarted > beforeTap, 'tap plays immediately while running');
  assert.ok(lastMasterGain.value > 0, 'master gain is immediately restored after silence()');

  // 3) Speech resumes paused synth, avoids unnecessary cancel(), and falls back to WAV on error
  const beforeWav = bufStarted;
  sandbox.sayGame('준비');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(cancelCalls, 0, 'must not call speechSynthesis.cancel() when nothing is speaking/pending');
  assert.equal(resumeCalls, 1, 'must call speechSynthesis.resume() when paused');
  assert.equal(spoken.length, 1);
  assert.ok(bufStarted > beforeWav, 'must fall back to bundled ready.wav when native TTS errors');

  // 4) Clicking testEffectBtn while muted auto-unmutes and plays sound
  sandbox.dojangAudioSettings.setEnabled(false);
  assert.equal(sandbox.dojangAudioSettings.enabled(), false);
  const beforeUnmute = oscStarted;
  (listeners.get('testEffectBtn:click') || []).forEach(fn => fn());
  assert.equal(sandbox.dojangAudioSettings.enabled(), true, 'testEffectBtn must auto-unmute');
  assert.ok(oscStarted > beforeUnmute, 'testEffectBtn must play sound after auto-unmuting');

  // 5) testSpeechBtn stays enabled even when getVoices() is empty (Samsung Browser lazy voices)
  synth.getVoices = () => [];
  assert.equal(els['#testSpeechBtn'].disabled, false);

  // 6) arcade-bgm reuses the same shared AudioContext (ctxCount stays 1) and plays synth steps
  vm.runInNewContext(bgmSrc, sandbox, { filename: 'arcade-bgm.js' });
  const beforeBgm = oscStarted;
  sandbox.DojangBGM.play('race');
  await new Promise(r => setTimeout(r, 90));
  sandbox.DojangBGM.stop();
  assert.equal(ctxCount, 1, 'arcade-bgm must reuse the single shared AudioContext');
  assert.ok(oscStarted > beforeBgm, 'arcade-bgm synth must schedule and start oscillators');
});
