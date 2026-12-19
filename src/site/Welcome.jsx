import { useEffect, useRef, useState } from 'react';
import './welcome.css';
import Subtitles from './Subtitles.jsx';

const captions = [
  [2.05, 'Ahojte. To som ja, Jakub.'],
  [3.68, 'Vítam vás na našej\nstránke projektu,'],
  [5.92, 'kde budete mať všetko\nna jednom mieste.'],
  [7.85, 'Pripravil som pre vás\nvizualizácie,'],
  [9.31, 'virtuálnu prehliadku,'],
  [11, 'výkresovú dokumentáciu.'],
  [12.69, 'A ak tu ešte všetko nevidíte,'],
  [14.93, 'tak na nich pracujem\na postupne tu pribudnú.'],
  [16.66, 'Prajem príjemnú prehliadku.'],
];

// Image, start time, vertical crop, camera start/end [scale, x%, y%].
const shots = [
  [2, 0, 62, [1, 0, 0], [1.23, -3, -8]],
  [1, 5.59, 32, [1.26, 4, 10], [1.09, -2, -3]],
  [4, 7.56, 54, [1.12, -5, 1], [1.24, 6, -4]],
  [3, 9.02, 43, [1.22, 8, 3], [1.06, -2, 0]],
  [2, 11, 70, [1.28, -6, -9], [1, 0, 0]],
];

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
    const layers = root.querySelectorAll('.film-shot');
    const sound = audio.current;
    const clamp = n => Math.max(0, Math.min(1, n));
    let frame;
    function tick() {
      const t = sound.currentTime;
      setLine(captions.find(([end]) => t < end)?.[1] ?? '');
      const duration = sound.duration || 17.03;
      const dissolve = 0.60;
      layers.forEach((layer, i) => {
        const elapsed = t - shots[i][1];
        layer.style.opacity = i ? clamp(elapsed / dissolve) : 1;
        if (elapsed < 0) return;
        const [, startTime, , from, to] = shots[i];
        const end = shots[i+1] ? shots[i+1][1] + dissolve : duration;
        const p = clamp(elapsed / (end - startTime));
        const [zoom, x, y] = from.map((v, j) => v + (to[j] - v) * p);
        layer.style.transform = 'translate3d(' + x + '%, ' + y + '%, 0) scale(' + zoom + ')';
      });
      root.style.setProperty('--draw', 1 - clamp((t - 9.32) / 1.46));
      root.style.setProperty('--progress', clamp(t / duration));
      root.style.setProperty('--veil', 1-clamp((t - 14.93) / 1.55));
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(frame);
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
      <audio ref={audio} src="intro/jakub.mp3?v=3" preload="none" muted={muted}
        onPause={() => pause(true)} onPlaying={() => pause(false)} onEnded={finish} />
      <div className="film" aria-hidden="true">
        {shots.map(([id,,y], i) => (started || !i) && (
          <div className="film-shot" key={i} style={{'--focus': y+'%'}}>
            <img src={'intro/'+id+'.webp'} alt="" />
            {id === 3 && <svg viewBox="0 0 1600 2000" fill="none" stroke="white" strokeWidth="2">
              <path pathLength="1" d="M296 0L367 1850M893 0L864 1850M175 426L1060 433M212 1765L1030 1745M350 110H950M299 138l56-56M861 138l56-56M240 295V1870M210 458l60-60M210 1795l60-60"/>
              <circle pathLength="1" cx="597" cy="821" r="205"/>
              <circle pathLength="1" cx="610" cy="1440" r="190"/>
            </svg>}
          </div>
        ))}
        <div className="film-shade"/>
      </div>
      {!started ? <div className="film-title">
        <span>Projekt</span>
        <h1>Burešova</h1>
        <button onClick={play}><svg width="12" height="14" viewBox="0 0 12 14"><path fill="currentColor" d="M1 0L12 7 1 14Z"/></svg> Prehrať privítanie <small>0:17</small></button>
      </div> : <div className="film-controls">
        <button onClick={() => paused ? play() : audio.current.pause()}>{failed ? 'Skúsiť znova' : paused ? 'Pokračovať' : 'Pauza'}</button>
        <button onClick={() => mute(!muted)}>{muted ? 'Zapnúť zvuk' : 'Stíšiť'}</button>
      </div>}
      <button className="film-skip" onClick={finish}>{started ? 'Preskočiť' : 'Priamo do 360° prehliadky'} <span>→</span></button>
      {started && <Subtitles key={String(muted)} line={line} muted={muted} />}
      {started && <div className="film-progress" />}
    </dialog>
  );
}
