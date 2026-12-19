const main = document.querySelector('main');
const note = document.querySelector('#note');
const start = document.querySelector('#start');
const video = document.createElement('video');
video.muted = true;
video.playsInline = true;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const send = data => parent.postMessage(data, location.origin);
let worker, stream, timer, watchdog, closed = false, started = false;
let reference, lastSeen, total = 0, count = 0, scale = 1;
const recent = [];

function release() {
  closed = true;
  clearTimeout(timer);
  clearTimeout(watchdog);
  worker?.terminate();
  stream?.getTracks().forEach(track => track.stop());
  video.pause();
  video.srcObject = null;
  canvas.width = canvas.height = 0;
}
function finish(action) {
  release();
  send(action);
}
function fail() {
  if (closed) return;
  release();
  main.hidden = false;
  start.hidden = true;
  note.textContent = 'Kameru sa nepodarilo spustiť alebo nájsť tvár. Skús lepšie svetlo a skontroluj povolenie kamery.';
  send('prompt');
}
document.querySelector('#skip').onclick = () => finish('skip');
document.querySelector('#close').onclick = () => finish('close');
document.addEventListener('visibilitychange', () => { if (document.hidden) finish('close'); });
window.addEventListener('pagehide', release);
window.addEventListener('keydown', e => { if (e.key === 'Escape') finish('close'); });

function capture() {
  if (closed) return;
  try {
    const ratio = 256 / Math.max(video.videoWidth, video.videoHeight);
    const w = Math.round(video.videoWidth * ratio);
    const h = Math.round(video.videoHeight * ratio);
    if (!w || !h || video.readyState < 2) {
      timer = setTimeout(capture, 120);
      return;
    }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      reference = null;
      recent.length = 0;
      scale = 1;
      count = total = 0;
    }
    ctx.drawImage(video, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const pixels = new Uint8Array(w*h);
    for (let i=0; i<pixels.length; i++) {
      const k = i*4;
      pixels[i] = (rgba[k] + 2*rgba[k+1] + rgba[k+2]) >> 2;
    }
    ctx.clearRect(0, 0, w, h);
    worker.postMessage({pixels, width:w, height:h}, [pixels.buffer]);
  } catch { fail(); }
}

function measured({ data: size }) {
  if (closed) return;
  clearTimeout(watchdog);
  if (size === 'ready') {
    start.disabled = false;
    return;
  }
  watchdog = setTimeout(fail, 4000);
  if (size > 0) {
    lastSeen = performance.now();
    if (!reference) {
      total += size;
      if (++count >= 7) {
        reference = total / count;
        main.hidden = true;
        send('active');
      }
    } else {
      // Ignore isolated changes in face size. Reach 2x at ~30% more distance.
      recent.push(size);
      if (recent.length > 3) recent.shift();
      const median = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
      const desired = 1 + Math.min(1.2, Math.max(0, (reference / median - 1.05) * 4.2));
      scale += .36 * (desired - scale);
      send(Math.round(scale * 1000) / 1000);
    }
  } else if (performance.now() - lastSeen > 9000) {
    fail();
    return;
  }
  timer = setTimeout(capture, 90);
}

start.onclick = async () => {
  if (closed || started) return;
  started = true;
  start.disabled = true;
  note.textContent = 'Pozeraj sa na displej a chvíľku drž telefón bez pohybu.';
  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { exact: 'user' }, width: { ideal: 480 }, frameRate: { ideal: 15 } },
    });
    if (closed || document.hidden) {
      camera.getTracks().forEach(t => t.stop());
      return;
    }
    stream = camera;
    stream.getVideoTracks()[0].onended = fail;
    video.srcObject = stream;
    watchdog = setTimeout(fail, 10000);
    await video.play();
    if (closed) return;
    lastSeen = performance.now();
    capture();
  } catch { fail(); }
};

window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.source !== parent || closed || worker) return;
  if (e.data === 'failed') return fail();
  if (!(e.data instanceof ArrayBuffer)) return;
  try {
    worker = new Worker('detect.js');
    worker.onerror = fail;
    worker.onmessage = measured;
    worker.postMessage({ model: e.data }, [e.data]);
    watchdog = setTimeout(fail, 5000);
  } catch { fail(); }
});
send('model');
window.addEventListener('stop-camera', release);
