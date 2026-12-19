import { useEffect, useRef, useState } from 'react';
import './guide.css';
import Subtitles from '../site/Subtitles.jsx';

const seenKey = 'ilumi:buresova:tour-guide';
const cues = [
  [1.18, 'arrows', 'Vo virtuálnej prehliadke'],
  [3.42, 'arrows', 'sa môžete pohybovať\npomocou šípok.'],
  [5.43, 'brush', 'Vpravo hore si môžete\nmeniť materiály,'],
  [7.43, 'brush', 'ktoré som vybral\nna základe projektu.'],
  [9.82, 'photo', 'Vytvárať fotografie\naktuálneho pohľadu,'],
  [11.83, 'ruler', 'zobraziť rozmery\njednotlivých prvkov,'],
  [13.52, 'ruler', 'teda, ak som ich zakótoval,'],
  [15.32, 'info', 'a prostredníctvom\ninformačných bodov'],
  [Infinity, 'info', 'sa dozviete viac o návrhu.'],
];

export default function TourGuide({ viewerRef, autoAudio, hasDimensions }) {
  const button = useRef(null);
  const control = useRef(null);
  const [cue, setCue] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    // Reuse the player unlocked by the welcome gesture on mobile.
    const sound = autoAudio || new Audio();
    const root = button.current;
    let timer, frame, noticeTimer;
    let active = false;
    function tick() {
      const t = sound.currentTime;
      setCue(cues.find(([end]) => t < end));
      root.style.setProperty('--played', Math.min(1, t / (sound.duration || 17.50)));
      frame = requestAnimationFrame(tick);
    }
    function stop() {
      active = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      sound.pause();
      setCue(null);
    }
    function play() {
      clearTimeout(timer);
      clearTimeout(noticeTimer);
      setNotice('');
      active = true;
      sound.src = 'intro/guide.mp3?v=2';
      sound.play().catch(error => {
        if (!active || error.name === 'AbortError') return;
        stop();
        setNotice(error.name === 'NotAllowedError' ? 'Ťukni na ? pre hlasový návod' : 'Návod sa nepodarilo načítať');
        noticeTimer = setTimeout(() => setNotice(''), 4500);
      });
    }
    function playing() {
      if (!active) return;
      try { localStorage.setItem(seenKey, 'seen'); } catch { /* Storage disabled */ }
      cancelAnimationFrame(frame);
      tick();
    }
    function keydown(event) {
      if (event.key === 'Escape' && active) stop();
    }
    control.current = () => active ? stop() : play();
    sound.addEventListener('playing', playing);
    sound.addEventListener('ended', stop);
    document.addEventListener('keydown', keydown);
    let automatic = !!autoAudio;
    try { automatic = automatic && !localStorage.getItem(seenKey); } catch { /* Storage disabled */ }
    if (automatic) {
      const whenReady = () => {
        if (viewerRef.current?.state.ready && !viewerRef.current.state.loadingPromise) play();
        else timer = setTimeout(whenReady, 200);
      };
      timer = setTimeout(whenReady, 750);
    }
    return () => {
      sound.removeEventListener('playing', playing);
      sound.removeEventListener('ended', stop);
      document.removeEventListener('keydown', keydown);
      clearTimeout(noticeTimer);
      stop();
    };
  }, [autoAudio, viewerRef]);

  const label = cue ? 'Preskočiť návod' : 'Prehrať hlasový návod';
  return (
    <div className="tour-guide" ref={button} data-step={cue?.[1] === 'ruler' && !hasDimensions ? undefined : cue?.[1]}>
      <button type="button" className="tour-back" title={label} aria-label={label}
        onClick={() => control.current?.()}>{cue ? '×' : '?'}</button>
      {cue && <Subtitles line={cue[2]} />}
      {cue && <button type="button" className="guide-caption" onClick={() => control.current?.()}>
        Preskočiť
      </button>}
      {notice && <span className="guide-caption" role="status">{notice}</span>}
    </div>
  );
}
