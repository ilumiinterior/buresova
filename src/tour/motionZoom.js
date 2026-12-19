// Match a brief push followed by braking, not a running estimate of position.
export function gestureDetector() {
  let pulse, last, ignoreUntil = 0, sign = 1;
  return function detect(event, now, angle = 0) {
    const { acceleration: a, accelerationIncludingGravity: g, rotationRate: r } = event;
    const dt = Math.min(0.05, (now - last) / 1000);
    if (last == null || now - last > 120 || now <= last) {
      last = now;
      pulse = null;
      return;
    }
    last = now;
    if (!Number.isFinite(a?.z)) return;
    // Some devices report gravity with the opposite sign. Use screen-up as reference.
    if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) {
      const rad = angle * Math.PI / 180;
      const up = (g.y - a.y) * Math.cos(rad) + (g.x - a.x) * Math.sin(rad);
      if (Math.abs(up) > 5) sign = Math.sign(up);
    }
    const z = -sign * a.z;
    if (Math.hypot(r?.alpha || 0, r?.beta || 0, r?.gamma || 0) > 32 ||
        Math.hypot(a.x, a.y) > Math.max(1.6, Math.abs(z) * 1.15) || Math.abs(z) > 12) {
      ignoreUntil = now + 180;
      pulse = null;
    }
    if (now < ignoreUntil) return;
    if (pulse && now - pulse.start > 720) pulse = null;
    if (!pulse) {
      if (Math.abs(z) < 0.85) return;
      pulse = { start: now, direction: Math.sign(z), push: 0, brake: 0 };
    }
    const speed = z * pulse.direction * dt;
    if (speed > 0) pulse.push += speed;
    else pulse.brake -= speed;
    if (pulse.brake < 0.09) return;
    const valid = pulse.push >= 0.17 && now - pulse.start >= 100;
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

export function startMotionZoom(viewer, permission, blocked) {
  const base = viewer.getZoomLevel();
  const helper = viewer.dataHelper;
  const halfAngle = helper.zoomLevelToFov(base) * Math.PI / 360;
  const near = helper.fovToZoomLevel(Math.atan(Math.tan(halfAngle) / 1.3) * 360 / Math.PI);
  let detect = gestureDetector();
  let stopped = false, frame, target = base;

  function reset() {
    cancelAnimationFrame(frame);
    detect = gestureDetector();
    target = base;
    if (viewer.getZoomLevel() !== base) viewer.zoom(base);
  }

  function handle(event) {
    if (blocked() || document.hidden || viewer.state.loadingPromise) {
      detect = gestureDetector();
      return;
    }
    const direction = detect(event, performance.now(), window.screen.orientation?.angle ?? window.orientation ?? 0);
    if (!direction) return;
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
    if (!stopped && granted) window.addEventListener('devicemotion', handle);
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
