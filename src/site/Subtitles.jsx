import { useState } from 'react';
import './subtitles.css';

const key = 'ilumi:subtitles';

function preferred() {
  try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
}

export default function Subtitles({ line, muted = false }) {
  const [enabled, setEnabled] = useState(preferred);
  const [muteOverride, setMuteOverride] = useState(null);
  const visible = muted ? (muteOverride ?? true) : enabled;

  function toggle() {
    if (muted) {
      setMuteOverride(!visible);
      return;
    }
    setEnabled(!visible);
    try { localStorage.setItem(key, visible ? 'off' : 'on'); } catch { /* Session only */ }
  }

  return <>
    {visible && <div className="spoken-text" lang="sk">
      <span key={line}>{line}</span>
    </div>}
    <button className="subtitles-toggle" type="button" aria-label="Titulky"
      aria-pressed={visible} title={visible ? 'Vypnúť titulky' : 'Zapnúť titulky'}
      onClick={toggle}>CC</button>
  </>;
}
