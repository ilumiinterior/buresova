import { useEffect, useRef, useState } from 'react';
import Carousel from './Carousel.jsx';
import './projectDeck.css';

function Cover({ image, title, action, icon }) {
  return <>
    {image && <img src={image} alt="" draggable="false" />}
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

function projectCards(blocks) {
  const count = blocks.reduce((n, b) => n + (b.type === 'cards' ? b.items.length : 0), 0);
  let number = 0;
  return blocks.flatMap((block, i) => {
    if (block.type === 'carousel') {
      const cover = block.slides[1]?.image ? 1 : 0;
      return [{ ...block, cover, image: block.slides[cover]?.image,
        title: blocks[i - 1]?.text || 'Vizualizácie' }];
    }
    if (block.type === 'cards') return block.items.map(item => {
      number++;
      return { ...item, type: 'tour', id: block.id + ':' + item.id,
        title: item.title.trim() || (count === 1 ? '360° prehliadka' : 'Prehliadka ' + number) };
    });
    if (block.type === 'docs') return block.items.map((item, index) => ({
      ...item, type: 'pdf', id: block.id + ':' + item.id,
      title: (block.items.length === 1 && block.title) ||
        (item.label !== 'Nový dokument' && item.label) || 'Dokumentácia ' + (index + 1),
    }));
    return [];
  });
}

export default function ProjectDeck({ blocks, onOpenTour }) {
  const track = useRef(null);
  const dialog = useRef(null);
  const [active, setActive] = useState(0);
  const [opened, setOpened] = useState(null);
  const cards = projectCards(blocks);

  useEffect(() => {
    const row = track.current;
    function update() {
      const [first, second] = row.children;
      const step = second && second.offsetLeft - first.offsetLeft;
      setActive(step ? Math.max(0, Math.min(cards.length - 1, Math.round(row.scrollLeft / step))) : 0);
    }
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', update);
    };
  }, [cards.length]);

  function select(index) {
    const row = track.current;
    const card = row.children[index];
    if (!card) return;
    const centered = getComputedStyle(card).scrollSnapAlign === 'center';
    row.scrollTo({ left: card.offsetLeft - (centered ? (row.clientWidth - card.offsetWidth) / 2 : 0),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  return <main className="project-deck">
    <h1>{blocks.find(b => b.type === 'cards')?.title}</h1>
    <div className="deck-track" data-count={cards.length} ref={track} role="group" aria-label="Časti projektu"
      onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const index = Array.from(track.current.children).indexOf(e.target.closest('.deck-card')) + (e.key === 'ArrowLeft' ? -1 : 1);
        const target = track.current.children[index];
        (target?.querySelector('a') || target)?.focus({ preventScroll: true });
        select(index);
      }}>
      {cards.map(card => {
        if (card.type === 'carousel') return (
          <button key={card.id} className="deck-card" disabled={!card.image}
            onClick={() => { setOpened(card); dialog.current.showModal(); }}>
            <Cover {...card} icon="images" action={card.image ? 'Otvoriť galériu' : 'Pripravujeme'} />
          </button>
        );
        if (card.type === 'tour' || !card.file) return (
          <button key={card.id} className="deck-card" disabled={!card.tourSrc}
            onClick={() => onOpenTour(card.tourSrc)}>
            <Cover {...card} icon={card.type} action={card.tourSrc ? 'Spustiť' : 'Pripravujeme'} />
          </button>
        );
        return <div key={card.id} className="deck-card">
          <a href={card.file} target="_blank" rel="noreferrer">
            <Cover {...card} icon="pdf" action="Otvoriť PDF" />
          </a>
          <a className="deck-save" href={card.file} download aria-label="Stiahnuť PDF" title="Stiahnuť PDF">
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
          </a>
        </div>;
      })}
    </div>
    {cards.length > 4 && <nav className="deck-arrows" aria-label="Posun kariet">
      <button disabled={active === 0} aria-label="Doľava" onClick={() => select(active - 1)}>←</button>
      <button disabled={active >= cards.length - 4} aria-label="Doprava" onClick={() => select(active + 1)}>→</button>
    </nav>}
    <nav className="deck-nav" aria-label="Výber karty">
      {cards.map(({title, id}, i) => <button key={id} aria-label={title} aria-current={i === active ? 'true' : undefined}
        onClick={() => select(i)}><span/></button>)}
    </nav>
    <dialog ref={dialog} className="deck-dialog" aria-label={opened?.title} onClose={() => setOpened(null)}>
      {opened && <Carousel slides={opened.slides} initialIndex={opened.cover} onClose={() => dialog.current.close()} />}
    </dialog>
  </main>;
}
