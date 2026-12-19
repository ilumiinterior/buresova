import { useLayoutEffect, useRef, useState } from 'react';

export default function CameraZoom({ viewerRef, busy, exit, setCamera }) {
  const iframe = useRef(null);
  const readout = useRef(null);
  const [active, setActive] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useLayoutEffect(() => {
    const frame = iframe.current;
    const viewer = viewerRef.current;
    const base = viewer.getZoomLevel();
    const half = viewer.dataHelper.zoomLevelToFov(base) * Math.PI / 360;
    const controller = new AbortController();
    let animation;
    let enabled = false;
    const timeout = setTimeout(() => setUnavailable(true), 10000);

    function restore() {
      cancelAnimationFrame(animation);
      if (viewer.container?.isConnected) viewer.zoom(base);
    }
    function close() {
      frame.contentWindow?.dispatchEvent(new Event('stop-camera'));
      exit();
    }
    function visibility() { if (document.hidden) close(); }

    async function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
      const data = event.data;
      if (data === 'model') {
        clearTimeout(timeout);
        setUnavailable(false);
        // Load the public model before camera access. The frame cannot fetch data.
        try {
          const response = await fetch('zoom/facefinder.bin', { signal: controller.signal });
          if (!response.ok) throw Error('Model unavailable');
          const buffer = await response.arrayBuffer();
          if (!controller.signal.aborted) frame.contentWindow.postMessage(buffer, location.origin, [buffer]);
        } catch {
          if (!controller.signal.aborted) frame.contentWindow.postMessage('failed', location.origin);
        }
      } else if (data === 'close') close();
      else if (data === 'skip') setCamera(false);
      else if (data === 'active' || data === 'prompt') {
        enabled = data === 'active';
        setActive(enabled);
        if (!enabled) restore();
      } else if (enabled && Number.isFinite(data) && data >= 1 && data <= 2.2 && !busy.current) {
        const fov = Math.atan(Math.tan(half) / data) * 360 / Math.PI;
        // Keep fractional zoom levels so small changes don't jump a whole step.
        const { minFov, maxFov } = viewer.config;
        const to = Math.min(100, Math.max(base, 100 * (maxFov - fov) / (maxFov - minFov)));
        const from = viewer.getZoomLevel();
        cancelAnimationFrame(animation);
        const start = performance.now();
        function step(time) {
          if (busy.current) return;
          const p = Math.min(1, Math.max(0, (time - start) / 115));
          viewer.zoom(from + (to - from) * p);
          if (readout.current) {
            const actual = viewer.dataHelper.zoomLevelToFov(viewer.getZoomLevel());
            const scale = Math.tan(half) / Math.tan(actual * Math.PI / 360);
            readout.current.textContent = scale.toFixed(2).replace('.', ',') + '×';
          }
          if (p < 1) animation = requestAnimationFrame(step);
        }
        animation = requestAnimationFrame(step);
      }
    }

    window.addEventListener('message', receive);
    window.addEventListener('pagehide', close);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearTimeout(timeout);
      controller.abort();
      window.removeEventListener('message', receive);
      window.removeEventListener('pagehide', close);
      document.removeEventListener('visibilitychange', visibility);
      frame.contentWindow?.dispatchEvent(new Event('stop-camera'));
      restore();
    };
  }, [busy, exit, setCamera, viewerRef]);

  return <>
    {active && <span className="camera-test-scale" ref={readout}>1,00×</span>}
    {unavailable && <div className="camera-test-error" role="alert">
      Okno kamery sa nenačítalo.
      <button onClick={exit}>Späť do prehliadky</button>
    </div>}
    <iframe ref={iframe} src="zoom/consent.html" title="Priblíženie prednou kamerou"
    allow="camera 'self'; microphone 'none'" tabIndex={active ? -1 : 0}
    style={{ position:'absolute', inset:0, width:'100%', height:'100%', border:0,
      zIndex:1001, pointerEvents:active ? 'none' : 'auto', background:'transparent' }} />
  </>;
}
