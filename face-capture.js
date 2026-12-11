// Runs only after an explicit capture gesture. No microphone or external sound assets.
let audioContext = null;
export function armShutterSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try { audioContext ||= new AudioContext(); audioContext.resume().catch(() => {}); } catch (_) {}
}
function shutterSound() {
  if (!audioContext || audioContext.state !== 'running') return;
  try {
    const buffer = audioContext.createBuffer(1, Math.floor(audioContext.sampleRate * 0.12), audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (samples.length / 7));
    const source = audioContext.createBufferSource(), gain = audioContext.createGain();
    source.buffer = buffer; gain.gain.value = 0.2;
    source.connect(gain); gain.connect(audioContext.destination); source.start();
  } catch (_) {}
}
export async function captureSnapshot(video, overlay, valid) {
  const check = () => {
    if (!valid() || document.hidden || video.readyState < 2 || !video.videoWidth || !video.videoHeight) throw new Error('촬영이 취소됐어요. 카메라와 인증을 다시 확인해 주세요.');
  };
  try {
    overlay.hidden = false;
    for (let seconds = 3; seconds > 0; seconds--) {
      check(); overlay.textContent = String(seconds);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    check();
    shutterSound(); overlay.textContent = '촬영';
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 480;
    const side = Math.min(video.videoWidth, video.videoHeight);
    canvas.getContext('2d').drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 480, 480);
    let snapshot;
    for (const quality of [0.78, 0.65, 0.5, 0.35]) {
      snapshot = canvas.toDataURL('image/jpeg', quality);
      if (snapshot.startsWith('data:image/jpeg;base64,') && snapshot.length <= 174787) return snapshot;
    }
    throw new Error('사진 크기를 줄이지 못했어요. 다시 촬영해 주세요.');
  } finally { overlay.hidden = true; overlay.textContent = ''; }
}
