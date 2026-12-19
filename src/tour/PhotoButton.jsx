import { useEffect, useRef, useState } from 'react';
import { capturePhoto, savePhoto } from './photo.js';
import './photo.css';

export default function PhotoButton({ viewerRef }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const button = useRef(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  async function takePhoto() {
    if (busy) return;
    const viewer = viewerRef.current;
    if (!viewer || viewer.state.loadingPromise || viewer.state.transitionAnimation) {
      setMessage('Počkaj na načítanie panorámy.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const file = await capturePhoto(viewer);
      if (!button.current) return;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        button.current.parentElement.animate?.(
          [{ opacity: 1 }, { opacity: .68 }, { opacity: 1 }], 180
        );
      }
      const shared = await savePhoto(file);
      setMessage(shared ? 'Fotografia je pripravená.' : 'Sťahuje sa fotografia.');
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Fotografiu sa nepodarilo vytvoriť. Skús to znova.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button ref={button} type="button" className="ilumi-info-toggle tour-photo"
      aria-label="Odfotiť pohľad" title="Odfotiť pohľad" disabled={busy} onClick={takePhoto}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6.5h3.5L9.4 4h5.2l1.9 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z"/>
        <circle cx="12" cy="13" r="4"/>
      </svg>
    </button>
    <div role="status" className="photo-status">{message}</div>
  </>;
}
