(function () {
  const STORAGE_KEY = 'dojang_arcade_bgm_v1';
  const SOUND_KEY = 'dojang-sound';

  const MP3_TRACKS = {
    'mp3-1': '/bgm-stairs-1.mp3',
    'mp3-2': '/bgm-stairs-2.mp3'
  };

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // 32-step (2-bar, 16th-note) chiptune arcade patterns inspired by high-energy 8-bit Korean arcade games
  const SYNTH_THEMES = {
    // 무한계단풍 초고속 신나는 아케이드 레이스 (C Major / A Minor heroic bounce, 156 BPM)
    race: {
      bpm: 156,
      bass: [
        48, 0, 60, 0, 48, 0, 60, 48, 53, 0, 65, 0, 55, 0, 67, 55,
        45, 0, 57, 0, 45, 0, 57, 45, 53, 0, 65, 53, 55, 0, 67, 55
      ],
      lead: [
        72, 0, 76, 79, 84, 0, 79, 76, 77, 0, 81, 79, 79, 0, 74, 0,
        72, 0, 76, 79, 81, 0, 84, 81, 79, 76, 74, 72, 74, 0, 79, 0
      ],
      arp: [
        60, 64, 67, 72, 60, 64, 67, 72, 65, 69, 72, 77, 67, 71, 74, 79,
        57, 60, 64, 69, 57, 60, 64, 69, 65, 69, 72, 77, 67, 71, 74, 79
      ],
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0, 1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,1, 1,0,1,0, 1,1,1,1]
    },
    // 보스 배틀 (D Minor urgent heroic chiptune, 162 BPM)
    boss: {
      bpm: 162,
      bass: [
        50, 50, 62, 50, 50, 50, 62, 50, 46, 46, 58, 46, 48, 48, 60, 48,
        50, 50, 62, 50, 45, 45, 57, 45, 46, 46, 58, 46, 45, 57, 48, 52
      ],
      lead: [
        74, 0, 77, 81, 86, 0, 81, 79, 77, 0, 74, 77, 76, 0, 72, 0,
        74, 0, 77, 81, 84, 0, 81, 77, 79, 81, 82, 81, 79, 76, 73, 0
      ],
      arp: [
        62, 65, 69, 74, 62, 65, 69, 74, 58, 62, 65, 70, 60, 64, 67, 72,
        62, 65, 69, 74, 57, 60, 64, 69, 58, 62, 65, 70, 57, 61, 64, 69
      ],
      kick:  [1,0,1,0, 0,0,1,0, 1,0,1,0, 0,0,1,0, 1,0,1,0, 0,0,1,0, 1,0,1,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0],
      hat:   [1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,1, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,1]
    },
    // 아케이드 스포츠 / 능력 피구 / 셔틀런 (G Major funky chiptune, 150 BPM)
    dodge: {
      bpm: 150,
      bass: [
        43, 0, 55, 0, 43, 55, 47, 50, 48, 0, 60, 0, 50, 0, 62, 50,
        40, 0, 52, 0, 48, 0, 60, 48, 45, 0, 57, 0, 50, 62, 50, 57
      ],
      lead: [
        79, 0, 74, 76, 79, 0, 83, 0, 84, 0, 83, 79, 78, 0, 74, 0,
        76, 0, 79, 83, 84, 0, 79, 76, 74, 76, 79, 81, 83, 0, 79, 0
      ],
      arp: [
        55, 59, 62, 67, 55, 59, 62, 67, 60, 64, 67, 72, 62, 66, 69, 74,
        52, 55, 59, 64, 60, 64, 67, 72, 57, 60, 64, 69, 62, 66, 69, 74
      ],
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0, 1,0,0,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1]
    },
    // 폭탄 긴장 비트 (138 BPM, ramps up)
    tension: {
      bpm: 138,
      bass: [
        45, 0, 45, 0, 46, 0, 46, 0, 47, 0, 47, 0, 48, 0, 52, 0,
        45, 0, 57, 0, 46, 0, 58, 0, 47, 0, 59, 0, 48, 60, 52, 64
      ],
      lead: [
        69, 0, 0, 70, 69, 0, 0, 72, 71, 0, 0, 74, 76, 0, 75, 0,
        81, 0, 0, 82, 81, 0, 0, 84, 83, 0, 86, 0, 88, 0, 0, 0
      ],
      arp: [
        57, 60, 64, 69, 58, 61, 65, 70, 59, 62, 66, 71, 60, 64, 67, 72,
        57, 60, 64, 69, 58, 61, 65, 70, 59, 62, 66, 71, 64, 67, 71, 76
      ],
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0, 1,0,0,0, 1,0,0,0, 1,0,1,0, 1,1,1,0],
      snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,1,0],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1]
    }
  };

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const volume = raw.volume == null || raw.volume === '' || !Number.isFinite(Number(raw.volume))
        ? 45
        : Math.max(0, Math.min(400, Number(raw.volume)));
      // One-time recovery: stored BGM off/0% from before the version field
      // left BGM silent while the app toggle showed sound on.
      const stuck = raw.version !== 2 && (raw.enabled === false || volume <= 0);
      return {
        enabled: stuck ? true : raw.enabled !== false,
        volume: stuck && volume <= 0 ? 45 : volume,
        preset: typeof raw.preset === 'string' ? raw.preset : 'auto',
        version: 2
      };
    } catch {
      return { enabled: true, volume: 45, preset: 'auto', version: 2 };
    }
  }

  let cfg = loadSettings();
  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch {}
  }

  function isAppMuted() {
    // gamefx owns the sound state; a stale aria-pressed/localStorage value
    // must not keep BGM muted after the user turned sound back on.
    if (typeof window.dojangAudioSettings?.enabled === 'function') {
      return !window.dojangAudioSettings.enabled();
    }
    const btn = document.getElementById('soundToggle');
    if (btn && btn.getAttribute('aria-pressed') === 'false') return true;
    try {
      if (localStorage.getItem(SOUND_KEY) === 'off') return true;
    } catch {}
    return false;
  }

  let audioCtx = null;
  let masterGain = null;
  let noiseBuf = null;
  let stepTimer = null;
  let nextNoteTime = 0;
  let stepIndex = 0;
  let activeTheme = null;
  let activeMode = null; // 'synth' | 'mp3'
  let tempoBoost = 1;
  let mp3Audio = null;
  let mp3Source = null;
  let mp3GainNode = null;
  let playing = false;
  let previewing = false;
  let pendingTheme = null; // synth play requested before audio activation
  let mutedTheme = null; // theme to restart when global sound comes back on
  let lastSynthGain = null;
  let gameMode = false; // 폭탄게임 등 진행 중에만: BGM 꺼짐 설정과 무관하게 재생

  function setupAudioGraph(c) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 3;
    comp.ratio.value = 12;
    comp.attack.value = 0.002;
    comp.release.value = 0.1;
    masterGain = c.createGain();
    masterGain.gain.value = computeSynthGain();
    lastSynthGain = masterGain.gain.value;
    masterGain.connect(comp);
    comp.connect(c.destination);

    // Create 0.2s white noise buffer for snare/hi-hat
    const len = Math.floor(c.sampleRate * 0.2);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  function unlockSilent(c) {
    if (!c) return;
    try {
      const buf = c.createBuffer(1, 1, c.sampleRate || 22050);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(0);
    } catch {}
  }

  function ensureAudio() {
    const hasShared = typeof window.dojangGetSharedAudioContext === 'function';
    const shared = hasShared ? window.dojangGetSharedAudioContext() : null;
    if (shared && shared.state !== 'closed') {
      if (audioCtx !== shared || !masterGain) {
        audioCtx = shared;
        setupAudioGraph(audioCtx);
      }
    } else if (hasShared) {
      // Shared context not created yet (no user activation): do not create a
      // second, pre-gesture context here — it would stay suspended and the
      // scheduler would keep playing into it. Caller retries on a gesture.
      return null;
    } else {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx || audioCtx.state === 'closed') {
        audioCtx = new Ctx();
        setupAudioGraph(audioCtx);
      }
    }
    if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
      try {
        const res = audioCtx.resume();
        if (res && typeof res.then === 'function') {
          res.then(() => {
            if (audioCtx && audioCtx.state === 'running') {
              syncGain();
              unlockSilent(audioCtx);
            }
          }).catch(() => {});
        }
      } catch {}
    }
    unlockSilent(audioCtx);
    return audioCtx;
  }

  function computeSynthGain() {
    if (isAppMuted()) return 0;
    if (gameMode) return (Math.max(cfg.volume, 45) / 100) * 0.52;
    if (!cfg.enabled) return 0;
    return (cfg.volume / 100) * 0.52;
  }

  function computeMp3Gain() {
    if (!cfg.enabled || isAppMuted()) return 0;
    return (cfg.volume / 100) * 0.68;
  }

  function syncGain() {
    if (masterGain && audioCtx) {
      const now = audioCtx.currentTime;
      const target = computeSynthGain();
      lastSynthGain = target;
      try {
        masterGain.gain.cancelScheduledValues?.(now);
        masterGain.gain.setValueAtTime?.(target, now);
        masterGain.gain.value = target;
      } catch {
        try { masterGain.gain.setTargetAtTime(target, now, 0.02); } catch {}
      }
    }
    if (mp3Audio) {
      const vol = computeMp3Gain();
      if (vol > 1 && !mp3GainNode) {
        try {
          const c = ensureAudio();
          if (c && typeof c.createMediaElementSource === 'function') {
            mp3Source = c.createMediaElementSource(mp3Audio);
            mp3GainNode = c.createGain();
            const mp3Comp = c.createDynamicsCompressor();
            mp3Comp.threshold.value = -4;
            mp3Comp.knee.value = 2;
            mp3Comp.ratio.value = 14;
            mp3Comp.attack.value = 0.002;
            mp3Comp.release.value = 0.1;
            mp3Source.connect(mp3GainNode);
            mp3GainNode.connect(mp3Comp);
            mp3Comp.connect(c.destination);
          }
        } catch {}
      }
      if (mp3GainNode && audioCtx) {
        mp3Audio.volume = 1;
        const now = audioCtx.currentTime;
        try {
          mp3GainNode.gain.cancelScheduledValues?.(now);
          mp3GainNode.gain.setValueAtTime?.(vol, now);
          mp3GainNode.gain.value = vol;
        } catch {
          try { mp3GainNode.gain.value = vol; } catch {}
        }
      } else {
        mp3Audio.volume = Math.max(0, Math.min(1, vol));
      }
      if (vol <= 0 && !mp3Audio.paused) mp3Audio.pause();
    }
  }

  function playKick(c, t) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.085);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  function playSnare(c, t) {
    if (!noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(t);
    src.stop(t + 0.085);
  }

  function playHat(c, t) {
    if (!noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7200;
    const g = c.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(t);
    src.stop(t + 0.035);
  }

  function playTone(c, t, midi, dur, type, vol) {
    if (!midi) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  function scheduleStep(c, theme, idx, t, stepDur) {
    const s = idx % 32;
    if (theme.kick[s]) playKick(c, t);
    if (theme.snare[s]) playSnare(c, t);
    if (theme.hat[s]) playHat(c, t);
    if (theme.bass[s]) playTone(c, t, theme.bass[s], stepDur * 1.15, 'triangle', 0.42);
    if (theme.arp[s]) playTone(c, t, theme.arp[s], stepDur * 0.72, 'square', 0.11);
    if (theme.lead[s]) playTone(c, t, theme.lead[s], stepDur * 1.45, 'square', 0.24);
  }

  function startSynth(themeKey) {
    const c = ensureAudio();
    if (!c) return false;
    const theme = SYNTH_THEMES[themeKey] || SYNTH_THEMES.race;
    activeTheme = themeKey;
    activeMode = 'synth';
    playing = true;
    stepIndex = 0;
    nextNoteTime = c.currentTime + 0.04;
    syncGain();

    if (stepTimer) clearInterval(stepTimer);
    stepTimer = setInterval(() => {
      if (!playing || activeMode !== 'synth' || !audioCtx) return;
      if ((!cfg.enabled && !gameMode) || isAppMuted()) return;
      // gamefx may have replaced a stuck context: rebuild the graph on the
      // new one instead of scheduling into the closed/suspended old one.
      const sharedNow = typeof window.dojangPeekSharedAudioContext === 'function'
        ? window.dojangPeekSharedAudioContext()
        : null;
      if ((sharedNow && sharedNow !== audioCtx) || audioCtx.state === 'closed') {
        if (!ensureAudio()) return;
        nextNoteTime = audioCtx.currentTime + 0.04;
      }
      // Gain may have been computed as 0 while muted at graph setup; keep it
      // in step with the current settings instead of staying silent.
      if (computeSynthGain() !== lastSynthGain) syncGain();
      if (audioCtx.state && audioCtx.state !== 'running') {
        try { audioCtx.resume?.().catch?.(() => {}); } catch {}
        nextNoteTime = audioCtx.currentTime + 0.04;
        return;
      }
      if (nextNoteTime < audioCtx.currentTime - 0.25) {
        nextNoteTime = audioCtx.currentTime + 0.04;
      }
      const curTheme = SYNTH_THEMES[activeTheme] || SYNTH_THEMES.race;
      const effectiveBpm = curTheme.bpm * tempoBoost;
      const stepDur = 60 / effectiveBpm / 4; // 16th note
      while (nextNoteTime < audioCtx.currentTime + 0.12) {
        scheduleStep(audioCtx, curTheme, stepIndex, nextNoteTime, stepDur);
        nextNoteTime += stepDur;
        stepIndex += 1;
        // For bomb tension, gently accelerate over time
        if (activeTheme === 'tension' && stepIndex % 32 === 0 && tempoBoost < 1.32) {
          tempoBoost = Math.min(1.32, tempoBoost + 0.04);
        }
      }
    }, 30);
    return true;
  }

  function startMp3(trackKey) {
    const url = MP3_TRACKS[trackKey];
    if (!url) { startSynth('race'); return; }
    stopInternal();
    activeMode = 'mp3';
    activeTheme = trackKey;
    playing = true;
    if (!mp3Audio) {
      mp3Audio = new Audio();
      mp3Audio.loop = true;
      mp3Audio.preload = 'auto';
    }
    if (!mp3Audio.src.endsWith(url)) {
      mp3Audio.src = url;
    }
    mp3Audio.currentTime = 0;
    syncGain();
    if (cfg.enabled && !isAppMuted()) {
      mp3Audio.play().catch(() => {
        // Fallback to synth if MP3 fails to load/play
        if (!startSynth('race')) pendingTheme = 'race';
      });
    }
  }

  function stopInternal() {
    playing = false;
    gameMode = false;
    activeMode = null;
    tempoBoost = 1;
    if (stepTimer) { clearInterval(stepTimer); stepTimer = null; }
    if (mp3Audio && !mp3Audio.paused) {
      try { mp3Audio.pause(); } catch {}
    }
  }

  function resolveTrack(requestedTheme) {
    if (cfg.preset === 'mp3-1' || cfg.preset === 'mp3-2') return { mode: 'mp3', key: cfg.preset };
    if (cfg.preset === 'synth-race') return { mode: 'synth', key: 'race' };
    if (cfg.preset === 'synth-boss') return { mode: 'synth', key: 'boss' };
    if (cfg.preset === 'synth-dodge') return { mode: 'synth', key: 'dodge' };
    return { mode: 'synth', key: SYNTH_THEMES[requestedTheme] ? requestedTheme : 'race' };
  }

  function play(theme = 'race') {
    previewing = false;
    updatePreviewBtn();
    if (!cfg.enabled || isAppMuted()) { pendingTheme = null; stopInternal(); return; }
    const target = resolveTrack(theme);
    stopInternal();
    if (target.mode === 'mp3') { pendingTheme = null; startMp3(target.key); }
    else if (!startSynth(target.key)) {
      // No activated AudioContext yet (e.g. auto-started by a DOM observer):
      // remember the request and start it on the next user gesture.
      pendingTheme = theme;
    } else {
      pendingTheme = null;
    }
  }

  // 게임 진행 중에만 재생하는 배경 노래 (BGM 자동재생 금지와 충돌 없음:
  // 사용자가 게임을 시작했을 때만 켜고, 종료·폭발 순간 끈다)
  function playGame(theme = 'race') {
    if (isAppMuted()) return;
    previewing = false;
    stopInternal();
    gameMode = true;
    if (!startSynth(SYNTH_THEMES[theme] ? theme : 'race')) gameMode = false;
  }

  function stopGame() {
    if (!gameMode) return;
    stopInternal();
  }

  function stop() {
    previewing = false;
    pendingTheme = null;
    mutedTheme = null;
    stopInternal();
    updatePreviewBtn();
  }

  function setTempoBoost(mult) {
    tempoBoost = Math.max(0.85, Math.min(1.4, Number(mult) || 1));
    if (mp3Audio && activeMode === 'mp3') {
      try { mp3Audio.playbackRate = Math.max(0.9, Math.min(1.25, tempoBoost)); } catch {}
    }
  }

  function updatePreviewBtn() {
    const btn = document.getElementById('testBgmBtn');
    if (btn) btn.textContent = previewing ? '⏹ BGM 정지' : '🎵 BGM 미리 듣기';
  }

  function bindSettingsUI() {
    const toggleBtns = document.querySelectorAll('[data-bgm-enabled]');
    const statusOut = document.getElementById('bgmStatusValue');
    const volInput = document.getElementById('bgmVolumeInput');
    const volOut = document.getElementById('bgmVolumeValue');
    const presetSelect = document.getElementById('bgmPresetSelect');
    const testBtn = document.getElementById('testBgmBtn');

    function syncUI() {
      toggleBtns.forEach(b => {
        const on = b.dataset.bgmEnabled === 'on';
        b.setAttribute('aria-pressed', String(on === cfg.enabled));
      });
      if (statusOut) statusOut.textContent = cfg.enabled ? '켜짐' : '꺼짐';
      if (volInput) volInput.value = String(cfg.volume);
      if (volOut) volOut.textContent = `${cfg.volume}%`;
      if (presetSelect) presetSelect.value = cfg.preset;
      updatePreviewBtn();
    }

    toggleBtns.forEach(b => {
      b.addEventListener('click', () => {
        cfg.enabled = b.dataset.bgmEnabled === 'on';
        saveSettings();
        if (!cfg.enabled) stop();
        else syncGain();
        syncUI();
      });
    });

    volInput?.addEventListener('input', () => {
      cfg.volume = Math.max(0, Math.min(400, Number(volInput.value) || 0));
      saveSettings();
      syncGain();
      if (volOut) volOut.textContent = `${cfg.volume}%`;
    });

    presetSelect?.addEventListener('change', () => {
      cfg.preset = presetSelect.value || 'auto';
      saveSettings();
      if (playing) {
        const wasPreview = previewing;
        play(activeTheme && SYNTH_THEMES[activeTheme] ? activeTheme : 'race');
        if (wasPreview) { previewing = true; updatePreviewBtn(); }
      }
    });

    testBtn?.addEventListener('click', () => {
      if (previewing && playing) {
        stop();
        return;
      }
      if (isAppMuted() && typeof window.dojangAudioSettings?.setEnabled === 'function') {
        window.dojangAudioSettings.setEnabled(true);
      }
      if (!cfg.enabled) {
        cfg.enabled = true;
        saveSettings();
        syncUI();
      }
      if (cfg.volume <= 0) {
        cfg.volume = 45;
        saveSettings();
        syncUI();
      }
      ensureAudio();
      play('race');
      previewing = true;
      updatePreviewBtn();
    });

    // Global sound toggle sync
    document.getElementById('soundToggle')?.addEventListener('click', () => {
      setTimeout(() => {
        if (isAppMuted()) {
          if (playing && activeTheme) mutedTheme = activeTheme;
          previewing = false;
          stopInternal();
          updatePreviewBtn();
        } else if (mutedTheme) {
          const theme = mutedTheme;
          mutedTheme = null;
          play(theme);
        } else {
          syncGain();
        }
      }, 20);
    });

    // Stop preview when settings closes
    document.getElementById('settingsCloseBtn')?.addEventListener('click', () => {
      if (previewing) stop();
    });
    document.querySelector('[data-close-settings]')?.addEventListener('click', () => {
      if (previewing) stop();
    });

    syncUI();
  }

  // Auto-observe Bomb Game & Shuttle Run DOM state so they get BGM automatically without fragile edits
  function bindAutoGameObserver() {
    let autoGame = '';
    const appEl = document.getElementById('app');
    if (!appEl) return;
    const obs = new MutationObserver(() => {
      const bombDisp = appEl.querySelector('.mg-root[data-game="bomb"] .mg-display');
      if (bombDisp) {
        const st = bombDisp.getAttribute('data-state') || '';
        if (st === 'running' && autoGame !== 'bomb') {
          autoGame = 'bomb';
          play('tension');
        } else if (st !== 'running' && autoGame === 'bomb') {
          autoGame = '';
          stop();
        }
        return;
      }
      const shuttleStage = appEl.querySelector('.ms-stage[data-running]');
      if (shuttleStage) {
        const running = shuttleStage.getAttribute('data-running') === 'true';
        if (running && autoGame !== 'shuttle') {
          autoGame = 'shuttle';
          play('dodge');
        } else if (!running && autoGame === 'shuttle') {
          autoGame = '';
          stop();
        }
        return;
      }
      if (autoGame) {
        autoGame = '';
        stop();
      }
    });
    obs.observe(appEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state', 'data-running'] });
  }

  function unlockBgmOnGesture() {
    if (!cfg.enabled || isAppMuted()) return;
    try { ensureAudio(); } catch {}
    if (pendingTheme) {
      const theme = pendingTheme;
      pendingTheme = null;
      play(theme);
      return;
    }
    if (playing && activeMode === 'synth') syncGain();
    if (playing && activeMode === 'mp3' && mp3Audio && mp3Audio.paused) {
      try { mp3Audio.play().catch(() => {}); } catch {}
    }
  }
  ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(evt => {
    try { document.addEventListener(evt, unlockBgmOnGesture, { capture: true, passive: true }); } catch {}
  });
  try {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && playing && cfg.enabled && !isAppMuted()) {
        try { ensureAudio(); } catch {}
        if (activeMode === 'mp3' && mp3Audio && mp3Audio.paused) {
          try { mp3Audio.play().catch(() => {}); } catch {}
        }
      }
    });
  } catch {}

  window.addEventListener('pagehide', stop);
  document.addEventListener('DOMContentLoaded', () => {
    bindSettingsUI();
    bindAutoGameObserver();
  });

  window.DojangBGM = {
    play,
    playGame,
    stopGame,
    stop,
    setTempoBoost,
    isPlaying() { return playing; },
    getSettings() { return { ...cfg }; }
  };
})();
