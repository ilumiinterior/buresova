import { useEffect, useRef, useState } from 'react';
import { Viewer } from '@photo-sphere-viewer/core';
import './welcome.css';
import Subtitles from './Subtitles.jsx';

const captions = [
  [1.50, 'Vítam vás na stránke projektu,'],
  [3.78, 'kde budete mať všetko\nna jednom mieste.'],
  [5.76, 'Pripravil som pre vás\nvizualizácie,'],
  [7.18, 'virtuálnu prehliadku,'],
  [8.86, 'výkresovú dokumentáciu.'],
  [10.37, 'A ak tu ešte všetko nevidíte,'],
  [12.80, 'tak na nich pracujem\na postupne tu pribudnú.'],
];

// All material variants share the same camera movement.
const finishes = [0, 3.42, 4.12, 4.82];
const clamp = n => Math.max(0, Math.min(1, n));
function fade(t, start, end) {
  const p = clamp((t - start) / (end - start));
  return p * p * (3 - 2 * p);
}

export default function Welcome({ font, onStart, onFinish }) {
  const dialog = useRef(null);
  const audio = useRef(null);
  const [started, start] = useState(false);
  const [paused, pause] = useState(false);
  const [muted, mute] = useState(false);
  const [line, setLine] = useState('');
  const [failed, fail] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    if (!started) return;
    const root = dialog.current;
    const sound = audio.current;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const materials = root.querySelectorAll('.film-finishes img');
    const sphere = root.querySelector('.film-sphere');
    const plan = root.querySelector('.film-plan');
    const detail = root.querySelector('.film-detail img');
    let viewer, ready = false, frame;
    // Render only the sphere, without the tour controls or neighbouring panoramas.
    try {
      viewer = new Viewer({
        container: sphere, panorama: 'intro/room.webp',
        navbar: false, mousemove: false, mousewheel: false, keyboard: false,
        defaultYaw: 1.12, defaultPitch: -0.07, defaultZoomLvl: 12,
      });
      viewer.addEventListener('ready', () => { ready = true; }, { once: true });
    } catch {
      // Keep the material sequence visible on devices without WebGL.
      sphere.hidden = true;
    }

    function tick() {
      const t = sound.currentTime;
      setLine(captions.find(([end]) => t < end)?.[1] ?? '');
      const duration = sound.duration || 13.27;
      const push = reduced ? 0 : clamp(t / 6.1);
      root.style.setProperty('--push', 1 + .19 * push);
      materials.forEach((image, i) => {
        if (i) image.style.opacity = fade(t, finishes[i], finishes[i] + .5);
      });

      if (ready && t >= 5.44 && t < 7.72) {
        const pan = reduced ? .7 : fade(t, 5.44, 7.72);
        viewer.rotate({ yaw: 1.12 + .76 * pan, pitch: -.07 - .08 * pan });
        sphere.style.opacity = fade(t, 5.44, 6);
      }
      const sketch = fade(t, 6.82, 7.48);
      root.style.setProperty('--sketch', sketch);
      if (plan.complete && plan.naturalWidth) {
        root.style.setProperty('--trace', fade(t, 6.81, 7.29) * (1 - fade(t, 7.31, 7.61)));
        root.style.setProperty('--paper', fade(t, 6.99, 7.59));
        root.style.setProperty('--ink', fade(t, 7.28, 8.18));
        root.style.setProperty('--plan-zoom', reduced ? 1 : 1.16 - .16 * fade(t, 7, 9.2));
      }
      if (detail.complete && detail.naturalWidth) {
        root.style.setProperty('--detail', fade(t, 8.55, 9.16));
        root.style.setProperty('--pull', reduced ? 1 : 1.24 - .24 * fade(t, 8.55, 12.95));
      }
      root.style.setProperty('--progress', clamp(t / duration));
      root.style.setProperty('--veil', 1 - fade(t, 11.49, 13));
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => {
      cancelAnimationFrame(frame);
      viewer?.destroy();
    };
  }, [started]);

  function play() {
    fail(false);
    audio.current.play().catch(() => { fail(true); pause(true); });
    if (!started) {
      start(true);
      onStart();
    }
  }

  function finish() {
    audio.current.pause();
    try { localStorage.setItem('ilumi:buresova:welcome', 'seen'); } catch { /* Private browsing */ }
    onFinish(audio.current.ended && !audio.current.muted ? audio.current : null);
  }

  return (
    <dialog style={{ fontFamily: font }} ref={dialog} className={'welcome' + (started ? ' running' : '')}
      aria-label="Privítanie v projekte Burešova" onCancel={e => { e.preventDefault(); finish(); }}>
      <audio ref={audio} src="intro/jakub.mp3?v=4" preload="none" muted={muted}
        onPause={() => pause(true)} onPlaying={() => pause(false)} onEnded={finish} />
      <div className="film" aria-hidden="true">
        <div className="film-scene">
          <div className="film-finishes">
            {finishes.map((time, i) => (started || !i) && (
              <img key={time} src={'intro/finish-' + (i + 1) + '.webp'} alt="" fetchPriority="high" />
            ))}
          </div>
          {started && <div className="film-sphere" />}
        </div>
        {started && <>
          <div className="film-trace">
            <img className="film-plan" src="intro/plan.webp" alt="" />
          </div>
          <div className="film-paper">
            <img className="film-plan" src="intro/plan.webp" alt="" />
          </div>
          <div className="film-detail"><img src="intro/2.webp" alt="" /></div>
        </>}
        <div className="film-shade"/>
      </div>
      {!started ? <div className="film-title">
        <span>Projekt</span>
        <h1>Burešova</h1>
        <button onClick={play}><svg width="12" height="14" viewBox="0 0 12 14"><path fill="currentColor" d="M1 0L12 7 1 14Z"/></svg> Prehrať privítanie <small>0:13</small></button>
      </div> : <div className="film-controls">
        <button onClick={() => paused ? play() : audio.current.pause()}>{failed ? 'Skúsiť znova' : paused ? 'Pokračovať' : 'Pauza'}</button>
        <button onClick={() => mute(!muted)}>{muted ? 'Zapnúť zvuk' : 'Stíšiť'}</button>
      </div>}
      <button className="film-skip" onClick={finish}>{started ? 'Preskočiť' : 'Otvoriť projekt'} <span>→</span></button>
      {started && <Subtitles key={String(muted)} line={line} muted={muted} />}
      {started && <div className="film-progress" />}
    </dialog>
  );
}
