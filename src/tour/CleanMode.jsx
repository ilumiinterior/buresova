import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { aimedLink } from './aimedLink.js';
import { allowMotion, startMotionZoom } from './motionZoom.js';
import './cleanMode.css';
import CameraZoom from './CameraZoom.jsx';

export default function CleanMode({ viewerRef, links, onEnter }) {
  const cameraTest = location.pathname === '/camera-test' || new URLSearchParams(location.search).get('cameraZoom') === '1';
  const [host, setHost] = useState(null);
  const [permission, setPermission] = useState(null);
  const [starting, setStarting] = useState(false);
  const exit = useCallback(() => setPermission(null), []);

  useEffect(() => {
    const viewer = viewerRef.current;
    const gyro = viewer?.getPlugin('gyroscope');
    if (!gyro) return;
    function sync() {
      const enabled = gyro.isEnabled();
      setHost(enabled || cameraTest ? viewer.parent : null);
      if (!enabled) exit();
    }
    gyro.addEventListener('gyroscope-updated', sync);
    sync();
    return () => gyro.removeEventListener('gyroscope-updated', sync);
  }, [viewerRef, exit, cameraTest]);

  // Keep the exit gesture inside the viewer even in native fullscreen.
  if (!host) return null;
  async function startTest() {
    const viewer = viewerRef.current;
    const gyro = viewer.getPlugin('gyroscope');
    setStarting(true);
    try {
      if (!gyro.isEnabled()) await gyro.start();
    } catch {
      // Touch panning remains available without motion permission.
    } finally {
      setStarting(false);
    }
    if (viewerRef.current !== viewer || document.hidden) return;
    setPermission('camera');
    onEnter();
  }

  return createPortal(permission
    ? <Surface viewerRef={viewerRef} links={links} exit={exit} permission={permission} />
    : cameraTest ? <button className="clean-eye camera-test-trigger" type="button"
        disabled={starting} onClick={startTest}>{starting ? 'Zapínam gyroskop…' : 'Test kamery + gyroskop'}</button>
    : <button className="clean-eye" type="button" aria-label="Skryť ovládanie" title="Čistý režim"
        onClick={() => { setPermission(allowMotion()); onEnter(); }}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.65" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.3"/>
        </svg>
      </button>, host);
}

const reminder = 'Podržaním prsta zobrazíš ovládanie.';
const debugMotion = new URLSearchParams(location.search).get('motionTest') === '1';
function Surface({ viewerRef, links, exit, permission }) {
  const [camera, setCamera] = useState(permission === 'camera');
  const [reading, setReading] = useState('Čakám na povolenie');
  const [hint, setHint] = useState('Namier telefón a ťukni pre presun. ' + reminder);
  const [point, setPoint] = useState(null);
  const press = useRef(null);
  const misses = useRef(0);
  const busy = useRef(false);
  const motion = useRef(null);
  const hideHint = useRef(null);

  useEffect(() => {
    if (permission === 'camera') return;
    const viewer = viewerRef.current;
    const zoom = startMotionZoom(viewer, permission, () => busy.current || !!press.current,
      debugMotion ? setReading : null);
    motion.current = zoom;
    return () => {
      zoom.stop(viewer.container?.isConnected);
      motion.current = null;
    };
  }, [permission, viewerRef]);

  useEffect(() => {
    hideHint.current = setTimeout(() => setHint(''), 3500);
    function escape(e) { if (e.key === 'Escape') exit(); }
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    return () => {
      clearTimeout(hideHint.current);
      clearTimeout(press.current?.timer);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
    };
  }, [exit]);

  function cancel() {
    clearTimeout(press.current?.timer);
    press.current = null;
    setPoint(null);
  }

  function down(e) {
    if (!e.isPrimary || press.current) return cancel();
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    setPoint({ left: e.clientX - rect.left, top: e.clientY - rect.top });
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(exit, 700) };
  }

  function move(e) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.dragging && Math.hypot(dx, dy) <= (permission === 'camera' ? 10 : 16)) return;
    if (permission !== 'camera') return cancel();
    if (!p.dragging) {
      clearTimeout(p.timer);
      setPoint(null);
      p.dragging = true;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    const viewer = viewerRef.current;
    if (!viewer || busy.current || (!dx && !dy)) return;
    const { size, hFov, vFov } = viewer.state;
    const { yaw, pitch } = viewer.getPosition();
    viewer.rotate({
      yaw: yaw - dx / size.width * hFov * Math.PI / 180,
      pitch: pitch + dy / size.height * vFov * Math.PI / 180,
    });
  }

  async function up(e) {
    move(e);
    if (press.current?.id !== e.pointerId) return;
    if (press.current.dragging) return cancel();
    cancel();
    const viewer = viewerRef.current;
    if (!viewer || busy.current || viewer.state.loadingPromise) return;
    const link = aimedLink(links, viewer.getPosition());
    if (!link) {
      if (++misses.current === 3) {
        misses.current = 0;
        setHint(reminder);
        clearTimeout(hideHint.current);
        hideHint.current = setTimeout(() => setHint(''), 2800);
      }
      return;
    }
    misses.current = 0;
    setHint('');
    busy.current = true;
    try {
      motion.current?.reset();
      await viewer.getPlugin('virtual-tour').setCurrentNode(link.nodeId, {
        rotation: false, rotateTo: null, zoomTo: viewer.getZoomLevel(),
      });
    } catch {
      exit();
    } finally {
      busy.current = false;
    }
  }

  return <>
  {camera && <CameraZoom viewerRef={viewerRef} busy={busy} exit={exit} setCamera={setCamera} />}
  <div className="clean-surface" onPointerDown={down} onPointerMove={move}
    onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onContextMenu={e => e.preventDefault()}>
    {(debugMotion || hint) && <div role="status">{debugMotion ? reading : hint}</div>}
    {point && <svg style={point} width="70" height="70" aria-hidden="true">
      <circle cx="35" cy="35" r="31" pathLength="1" />
    </svg>}
  </div>
  </>;
}
