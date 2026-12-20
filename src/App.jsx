// Koreň appky = prepínač medzi úvodnou stránkou a prehliadkou.
//
//   • landing zapnutý + žiadny ?tour  → Landing (úvodná stránka)
//   • klik na kartu / ?tour=<cesta>    → Tour (prehliadka)
//   • landing vypnutý                  → rovno Tour (defaultTourSrc)
//
// Konfigurácia landingu sa načíta z public/landing.json (fallback = siteConfig).
// Stav (?tour, ?edit) držíme v URL — funguje refresh, späť aj zdieľanie.
import { useEffect, useState } from 'react';
import Tour from './tour/Tour.jsx';
import Landing from './site/Landing.jsx';
import { loadLanding, toLandingJson } from './site/landingData.js';
import './App.css';
import Welcome from './site/Welcome.jsx';

function shouldWelcome() {
  if (new URLSearchParams(location.search).get('landing') === '1') return false;
  if (new URLSearchParams(location.search).get('intro') === '1') return true;
  try { return !localStorage.getItem('ilumi:buresova:welcome'); } catch { return true; }
}

function readParams() {
  const p = new URLSearchParams(window.location.search);
  if (location.pathname === '/camera-test') return { edit: false, tour: 'tours/demo/tour.json' };
  return { edit: p.get('edit') === '1', tour: p.get('tour') };
}

function download(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [{ edit, tour }, setNav] = useState(readParams());
  const [landing, setLanding] = useState(null);
  const [welcome, setWelcome] = useState(() => !edit && !tour && shouldWelcome());
  const [playing, setPlaying] = useState(false);
  const [guideAudio, setGuideAudio] = useState(null);

  useEffect(() => {
    loadLanding().then(setLanding);
  }, []);

  useEffect(() => {
    const onPop = () => {
      setGuideAudio(null);
      setPlaying(false);
      setWelcome(false);
      setNav(readParams());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function openTour(src) {
    const u = new URL(window.location.href);
    u.searchParams.set('tour', src);
    window.history.pushState(null, '', u);
    setNav(readParams());
    window.scrollTo(0, 0);
  }

  function backToLanding() {
    setGuideAudio(null);
    const u = new URL(window.location.href);
    if (u.pathname === '/camera-test') u.pathname = '/';
    u.searchParams.delete('tour');
    u.searchParams.delete('edit');
    window.history.pushState(null, '', u);
    setNav(readParams());
  }

  function toggleEdit() {
    setGuideAudio(null);
    const u = new URL(window.location.href);
    if (edit) u.searchParams.delete('edit');
    else u.searchParams.set('edit', '1');
    window.history.replaceState(null, '', u);
    setNav(readParams());
  }

  if (!landing) return null; // krátke načítanie configu

  const activeTour = tour || (playing || !landing.landingEnabled ? landing.defaultTourSrc : null);

  return (
    <>
      {welcome && !edit && (
        <Welcome font={landing.font} onStart={() => setPlaying(true)} onFinish={(audio) => {
          setGuideAudio(audio);
          setWelcome(false);
          setPlaying(false);
          if (!tour && landing.landingEnabled) openTour(landing.defaultTourSrc);
        }} />
      )}
      {activeTour ? (
        <div className="app-tour" style={{ '--subtitle-font': landing.font }}>
          <Tour src={activeTour} edit={edit} guideAudio={guideAudio} />
          <div className="app-topbar">
            {landing.landingEnabled && (
              <button type="button" className="tour-back" aria-label="Späť" onClick={backToLanding}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M15 4l-8 8 8 8"/></svg></button>
            )}
            {(import.meta.env.DEV || edit) && (
              <button type="button" className="app-pill" onClick={toggleEdit}>
                {edit ? 'Zavrieť editor' : 'EDIT'}
              </button>
            )}
          </div>
        </div>
      ) : !welcome && (
        <>
          {!edit && <button className="welcome-replay" style={{ fontFamily: landing.font }} onClick={() => setWelcome(true)}>▷ Privítanie</button>}
          <Landing
            cfg={landing}
            edit={edit}
            onOpenTour={openTour}
            onChange={setLanding}
            onExport={() => download('landing.json', toLandingJson(landing))}
          />
          {(import.meta.env.DEV || edit) && (
            <button type="button" className="app-fab" onClick={toggleEdit}>
              {edit ? 'Zavrieť editor' : 'EDIT stránky'}
            </button>
          )}
        </>
      )}
    </>
  );
}
