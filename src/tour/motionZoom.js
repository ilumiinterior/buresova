// Match a brief push followed by braking, not a running estimate of position.
export function gestureDetector() {
  let pulse, last, ignoreUntil = 0, sign = 1, baseline;
  return function detect(event, now, angle = 0) {
    const { acceleration: a, accelerationIncludingGravity: g, rotationRate: r } = event;
    const dt = Math.min(0.08, (now - last) / 1000);
    if (last == null || now - last > 180 || now <= last) {
      baseline = g?.z;
      last = now;
      pulse = null;
      return;
    }
    last = now;
    const raw = Number.isFinite(g?.z);
    const linear = Number.isFinite(a?.z);
    if (!linear && !raw) return;
    // Some devices report gravity with the opposite sign. Use screen-up as reference.
    if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) {
      const rad = angle * Math.PI / 180;
      const up = (g.y - (a?.y || 0)) * Math.cos(rad) + (g.x - (a?.x || 0)) * Math.sin(rad);
      if (Math.abs(up) > 5) sign = Math.sign(up);
    }
    // Some mobile browsers return null or constant zero for linear acceleration.
    let residual = 0;
    if (raw) {
      if (!Number.isFinite(baseline)) baseline = g.z;
      residual = g.z - baseline;
      baseline += residual * (1 - Math.exp(-dt / 0.32));
    }
    const z = -sign * (linear && a.z !== 0 ? a.z : residual);
    if (Math.hypot(r?.alpha || 0, r?.beta || 0, r?.gamma || 0) > 50 ||
        Math.hypot(a?.x || 0, a?.y || 0) > Math.max(2, Math.abs(z) * 1.3) || Math.abs(z) > 14) {
      ignoreUntil = now + 120;
      baseline = g?.z;
      pulse = null;
    }
    if (now < ignoreUntil) return;
    if (pulse && now - pulse.start > 950) pulse = null;
    if (!pulse) {
      if (Math.abs(z) < 0.42) return;
      pulse = { start: now, direction: Math.sign(z), push: 0, brake: 0 };
    }
    const speed = z * pulse.direction * dt;
    if (speed > 0) pulse.push += speed;
    else pulse.brake -= speed;
    if (pulse.brake < 0.045) return;
    const valid = pulse.push >= 0.085 && now - pulse.start >= 80;
    const direction = pulse.direction;
    pulse = null;
    ignoreUntil = now + 300;
    if (valid) return direction;
  };
}

export async function allowMotion() {
  try {
    const motion = window.DeviceMotionEvent;
    return !!motion && (!motion.requestPermission || await motion.requestPermission() === 'granted');
  } catch {
    return false;
  }
}

export function startMotionZoom(viewer, permission, blocked, report) {
  const base = viewer.getZoomLevel();
  const helper = viewer.dataHelper;
  const halfAngle = helper.zoomLevelToFov(base) * Math.PI / 360;
  const near = helper.fovToZoomLevel(Math.atan(Math.tan(halfAngle) / 1.3) * 360 / Math.PI);
  let detect = gestureDetector();
  let stopped = false, frame, target = base;
  let lastReport = 0, lastGesture = '—', peak = 0;

  function reset() {
    cancelAnimationFrame(frame);
    detect = gestureDetector();
    target = base;
    if (viewer.getZoomLevel() !== base) viewer.zoom(base);
  }

  function handle(event) {
    const now = performance.now();
    const linear = event.acceleration?.z;
    const raw = event.accelerationIncludingGravity?.z;
    if (report) {
      peak = Math.max(peak, Math.abs(linear || 0));
      if (now - lastReport > 250) {
        report('Z ' + (Number.isFinite(linear) ? peak.toFixed(2) : '—') +
          ' · G ' + (Number.isFinite(raw) ? raw.toFixed(2) : '—') +
          ' · ' + lastGesture + ' · zoom ' + Math.round(viewer.getZoomLevel()));
        peak = 0;
        lastReport = now;
      }
    }
    if (blocked() || document.hidden || viewer.state.loadingPromise) {
      detect = gestureDetector();
      return;
    }
    const direction = detect(event, now, window.screen.orientation?.angle ?? window.orientation ?? 0);
    if (!direction) return;
    lastGesture = direction > 0 ? 'dopredu' : 'dozadu';
    const next = direction > 0 ? near : base;
    if (next === target) return;
    target = next;
    cancelAnimationFrame(frame);
    const from = viewer.getZoomLevel();
    const start = performance.now();
    function animate(now) {
      const p = Math.min(1, Math.max(0, (now - start) / 380));
      viewer.zoom(from + (target - from) * p * p * (3 - 2 * p));
      if (p < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }

  permission.then(granted => {
    if (stopped) return;
    report?.(granted ? 'Čakám na údaje zo senzora' : 'Prístup k pohybu nie je dostupný');
    if (granted) window.addEventListener('devicemotion', handle);
  });
  return {
    reset,
    stop(restore) {
      stopped = true;
      window.removeEventListener('devicemotion', handle);
      cancelAnimationFrame(frame);
      if (restore) reset();
    },
  };
}
