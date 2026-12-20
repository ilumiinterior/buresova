import { useLayoutEffect, useRef } from 'react';

// Project the two spherical anchors on every viewer frame, including gyro moves.
function draw(ctx, viewer, item) {
  const helper = viewer.dataHelper;
  const a = helper.sphericalCoordsToVector3(item.start);
  const b = item.end && helper.sphericalCoordsToVector3(item.end);
  const direction = viewer.state.direction;
  const da = a.dot(direction);
  const db = b ? b.dot(direction) : da;
  if (da <= 0 && db <= 0) return;
  const { size, color, opacity } = item;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = size / 10;
  ctx.shadowColor = '#000b';
  ctx.shadowBlur = 3;
  if (!b) {
    const p = helper.vector3ToViewerCoords(a);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  // Clip behind-camera endpoints before projection to avoid mirrored lines.
  if (da <= 0) a.lerp(b, (0.001 * db - da) / (db - da));
  if (db <= 0) b.lerp(a, (0.001 * da - db) / (da - db));
  let p = helper.vector3ToViewerCoords(a);
  let q = helper.vector3ToViewerCoords(b);
  if (p.x > q.x) [p, q] = [q, p];
  const dx = q.x - p.x, dy = q.y - p.y;
  const half = Math.hypot(dx, dy) / 2;
  ctx.translate(p.x + dx / 2, p.y + dy / 2);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(-half, 0);
  ctx.lineTo(half, 0);
  for (const x of [-half, half]) {
    ctx.moveTo(x, -size * 0.45);
    ctx.lineTo(x, size * 0.45);
  }
  ctx.stroke();
  if (item.value && da > 0 && db > 0) {
    const label = `${String(item.value).replace('.', ',')} ${item.unit}`;
    ctx.font = `600 ${size}px system-ui`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0008';
    ctx.lineWidth = 2;
    ctx.strokeText(label, 0, -size * 0.55);
    ctx.fillText(label, 0, -size * 0.55);
  }
  ctx.restore();
}

export function DimensionLayer({ viewerRef, items, draft }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const render = () => {
      const { width, height } = viewer.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const item of items) if (item.id !== draft?.id) draw(ctx, viewer, item);
      if (draft?.start) draw(ctx, viewer, draft);
    };
    viewer.addEventListener('render', render);
    render();
    return () => viewer.removeEventListener('render', render);
  }, [viewerRef, items, draft]);
  return <canvas className="dimension-layer" ref={ref} aria-hidden="true" />;
}

export function DimensionEditor({ items, draft, setDraft, onChange, disabled }) {
  const patch = changes => setDraft({ ...draft, ...changes });
  const raw = String(draft?.value ?? '').trim().replace(',', '.');
  const value = Number(raw);
  const valid = /^\d+(?:\.\d+)?$/.test(raw) && value > 0 && Number.isFinite(value);
  const save = e => {
    e.preventDefault();
    if (!valid) return;
    const item = { ...draft, value };
    onChange(items.some(d => d.id === item.id)
      ? items.map(d => d.id === item.id ? item : d) : [...items, item]);
    setDraft(null);
  };
  return (
    <section className="ilumi-editor__sec dimension-editor">
      <h4>9 · Kóty</h4>
      {!draft ? <>
        <button type="button" disabled={disabled} onClick={() => setDraft({
          id: `dim-${Date.now()}`, value: '', unit: 'mm', color: '#ffffff', size: 16, opacity: 1,
        })}>+ Nová kóta</button>
        {items.map(item => (
          <div className="dimension-row" key={item.id}>
            <span style={{ backgroundColor: item.color }} />
            <strong>{String(item.value).replace('.', ',')} {item.unit}</strong>
            <button type="button" onClick={() => setDraft(item)}>Upraviť</button>
            <button type="button" className="ilumi-editor__del" aria-label="Odstrániť kótu"
              onClick={() => onChange(items.filter(d => d.id !== item.id))}>×</button>
          </div>
        ))}
      </> : <>
        {!draft.end ? <p role="status">Klikni v panoráme na {draft.start ? 'koniec' : 'začiatok'} kóty.</p> :
          <form onSubmit={save}>
            <div className="dimension-row">
              <input aria-label="Hodnota kóty" inputMode="decimal" autoFocus required placeholder="Hodnota"
                value={draft.value} onChange={e => patch({ value: e.target.value })} />
              <select aria-label="Jednotka" value={draft.unit} onChange={e => patch({ unit: e.target.value })}>
                <option>mm</option><option>cm</option>
              </select>
            </div>
            {draft.value && !valid && <small>Zadaj kladné číslo, napr. 120 alebo 12,5.</small>}
            <label>Farba<input type="color" value={draft.color} onChange={e => patch({ color: e.target.value })} /></label>
            <label>Veľkosť · {draft.size} px<input type="range" min="10" max="40" value={draft.size}
              onChange={e => patch({ size: Number(e.target.value) })} /></label>
            <label>Priehľadnosť · {Math.round(100 - draft.opacity * 100)} %
              <input type="range" min="0" max="100" value={Math.round(100 - draft.opacity * 100)}
                onChange={e => patch({ opacity: (100 - Number(e.target.value)) / 100 })} /></label>
            <button disabled={!valid}>Uložiť kótu</button>
            <button type="button" onClick={() => patch({ start: null, end: null })}>Zmeniť polohu</button>
          </form>}
        <button type="button" onClick={() => setDraft(null)}>Zrušiť</button>
      </>}
    </section>
  );
}
