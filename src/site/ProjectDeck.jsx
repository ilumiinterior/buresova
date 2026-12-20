import { useRef, useState } from 'react';
import Carousel from './Carousel.jsx';
import './projectDeck.css';

function Cover({ image, title, action, icon }) {
  return <>
    <img src={image} alt="" draggable="false" />
    <span className="deck-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
        {icon === 'images' && <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.4"/><path d="m3 17 5-4 4 3 4-5 5 5"/></>}
        {icon === 'tour' && <><path d="M3 5q9 4 18 0v14q-9-4-18 0z"/><path d="M7 12h10m-3-3 3 3-3 3"/></>}
        {icon === 'pdf' && <path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6"/>}
      </svg>
    </span>
    <span className="deck-copy">
      <strong>{title}</strong>
      <span>{action}<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 20 20 4M5 4h15v15"/></svg></span>
    </span>
  </>;
}

export default function ProjectDeck({ heading, gallery, tours, docs, onOpenTour }) {
  const track = useRef(null);
  const dialog = useRef(null);
  const [active, setActive] = useState(0);
  const [opened, setOpened] = useState(false);
  const tour = tours.items[0];
  const pdf = docs.items[0];
  const titles = [heading || 'Vizualizácie', '360° prehliadka', docs.title || 'Dokumentácia'];
  // Use two different compositions for the gallery and the tour.
  const cover = gallery.slides[1]?.image ? 1 : 0;

  function select(index) {
    const row = track.current;
    const card = row.children[index];
    if (!card) return;
    row.scrollTo({ left: card.offsetLeft - (row.clientWidth - card.offsetWidth) / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  return <main className="project-deck">
    <h1>{tours.title}</h1>
    <div className="deck-track" ref={track} role="group" aria-label="Časti projektu"
      onScroll={e => {
        const row = e.currentTarget;
        const step = row.children[1].offsetLeft - row.children[0].offsetLeft;
        if (step) setActive(Math.min(2, Math.max(0, Math.round(row.scrollLeft / step))));
      }}
      onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const index = Array.from(track.current.children).indexOf(e.target) + (e.key === 'ArrowLeft' ? -1 : 1);
        track.current.children[index]?.focus({ preventScroll: true });
        select(index);
      }}>
      <button className="deck-card" onClick={() => { setOpened(true); dialog.current.showModal(); }}>
        <Cover image={gallery.slides[cover].image} title={titles[0]} icon="images" action="Otvoriť galériu" />
      </button>
      <button className="deck-card" onClick={() => onOpenTour(tour.tourSrc)}>
        <Cover image={tour.image} title={titles[1]} icon="tour" action="Spustiť" />
      </button>
      <div className="deck-card">
        <a href={pdf.file} target="_blank" rel="noreferrer">
          <Cover image={pdf.image} title={titles[2]} icon="pdf" action="Otvoriť PDF" />
        </a>
        <a className="deck-save" href={pdf.file} download aria-label="Stiahnuť PDF" title="Stiahnuť PDF">
          <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
        </a>
      </div>
    </div>
    <nav className="deck-nav" aria-label="Výber karty">
      {titles.map((title, i) => <button key={i} aria-label={title} aria-current={i === active ? 'true' : undefined}
        onClick={() => select(i)}><span/></button>)}
    </nav>
    <dialog ref={dialog} className="deck-dialog" aria-label={titles[0]} onClose={() => setOpened(false)}>
      {opened && <Carousel slides={gallery.slides} initialIndex={cover} onClose={() => dialog.current.close()} />}
    </dialog>
  </main>;
}
