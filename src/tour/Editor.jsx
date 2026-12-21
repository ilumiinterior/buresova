// EDIT panel — vidíš ho len ty (cez ?edit=1). Slúži na zostavenie prehliadky:
//  - pridať miestnosť (názov + súbor panorámy),
//  - umiestniť "flag" klikom do 360° scény (prepojí miestnosti),
//  - zmazať flag,
//  - nastaviť štartovaciu miestnosť,
//  - exportovať tour.json.

import { hasImage, infoSelection, infoVisible, panoramaFiles, panoramaMode, withSuffix } from './tourData.js';

function InfoVisibility({ tour, node, selection, info, onChange }) {
  const { visibility } = info;
  const by = visibility?.by || '';
  const categories = { tiles: 'Obklady', materials: 'Materiály', variants: 'Svetelné režimy', files: 'Súbory 360°' };
  const options = by === 'files' ? [] : tour[by] || [];
  if (by === 'files') {
    const modes = list => list.length ? list : [null];
    const files = new Set();
    for (const light of modes(tour.variants)) {
      for (const material of modes(tour.materials)) {
        for (const tile of modes(tour.tiles)) {
          const file = withSuffix(node.panorama, (light?.suffix || '') + (material?.suffix || '') + (tile?.suffix || ''));
          if (!tour.pairedFinishes || hasImage(tour, file)) files.add(file);
        }
      }
    }
    files.forEach(id => options.push({ id, label: id }));
  }
  return (
    <div className="info-visibility">
      <label>Zobraziť v tomto zábere
        <select value={by} onChange={e => {
          const key = e.target.value;
          onChange(key ? { by: key, values: [selection[key]] } : undefined);
        }}>
          <option value="">Všetky verzie</option>
          {Object.entries(categories).map(([key, label]) =>
            (key === 'files' || tour[key].length > 0 || by === key) &&
            <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {visibility && <>
        <div className="info-options">
          {options.map(({ id, label }) => (
            <label key={id} className="ilumi-editor__check">
              <input type="checkbox" checked={visibility.values.includes(id)}
                onChange={e => onChange({ by, values: e.target.checked
                  ? [...visibility.values, id] : visibility.values.filter(value => value !== id) })} />
              {label}{id === selection[by] && ' • aktuálne'}
            </label>
          ))}
        </div>
        <small>{!options.some(o => visibility.values.includes(o.id))
          ? 'Nič nie je vybrané. Bod sa nikde nezobrazí.'
          : infoVisible(info, selection) ? 'Platí pre aktuálnu verziu.' : 'V aktuálnej verzii je bod skrytý.'}</small>
      </>}
    </div>
  );
}
import { useState } from 'react';

export default function Editor({
  onToggleFeature, modeWarning, baseUrl,
  dimensionEditor,
  tour,
  currentNodeId,
  placingTarget,
  placingInfo,
  onAddNode,
  onStartPlacing,
  onStartPlacingInfo,
  onCancelPlacing,
  onSetInfos,
  onRemoveLink,
  onRemoveNode,
  onSetStart,
  onSetComment,
  onSetNodeFloor,
  onAddFloor,
  onSetFloorMeta,
  onRemoveFloor,
  onSetTiles, activeTile, onSwitchTile,
  onSetMaterials, activeMaterial, onSwitchMaterial,
  onSetVariants,
  activeVariant,
  onSwitchVariant,
  onExport,
}) {
  const [newName, setNewName] = useState('');
  const [newFile, setNewFile] = useState('');
  const [linkTarget, setLinkTarget] = useState('');

  const currentNode = tour.nodes.find((n) => n.id === currentNodeId);
  const otherNodes = tour.nodes.filter((n) => n.id !== currentNodeId);
  const suffix = panoramaMode(tour, activeVariant, activeMaterial, activeTile).suffix;
  const fileMissing = newFile.trim() && ((!tour.pairedFinishes && !hasImage(tour, newFile.trim())) ||
    !hasImage(tour, withSuffix(newFile.trim(), suffix)));
  const files = panoramaFiles(tour);
  const samples = [...(tour.images || [])].filter(file => file.startsWith('samples/')).sort();
  const nodeFiles = tour.pairedFinishes ? files.filter(f => f.endsWith(suffix + '.webp'))
    .map(f => f.slice(0, -suffix.length - 5) + '.webp') : files;
  const floors = tour.floors || [];

  // --- komentár aktuálneho záberu ---
  const comment = currentNode?.comment || { enabled: false, mode: 'text', audio: '', text: '' };
  const updateComment = (patch) => onSetComment(currentNodeId, { ...comment, ...patch });
  const showAudio = comment.mode === 'audio' || comment.mode === 'both';
  const showText = comment.mode === 'text' || comment.mode === 'both';

  // --- INFO body aktuálneho záberu ---
  const infos = currentNode?.infos || [];
  const selection = currentNode && infoSelection(tour, currentNode, activeVariant, activeMaterial, activeTile);
  const updateInfo = (i, patch) =>
    onSetInfos(currentNodeId, infos.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  const removeInfo = (i) => onSetInfos(currentNodeId, infos.filter((_, idx) => idx !== i));

  // --- svetelné režimy ---

  function addNode() {
    const name = newName.trim();
    const file = newFile.trim();
    if (!name || !file) return;
    onAddNode(name, file);
    setNewName('');
    setNewFile('');
  }

  return (
    <div className="ilumi-editor">
      <div className="ilumi-editor__title">EDIT režim</div>

      {/* --- Pridať miestnosť --- */}
      <section className="ilumi-editor__sec">
        <h4>1 · Miestnosti</h4>
        <div className="ilumi-editor__row">
          <input
            placeholder="Názov (napr. Obývačka)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <input
            list="tour-panoramas"
            placeholder="Súbor (napr. obyvacka.webp)"
            value={newFile}
            onChange={(e) => setNewFile(e.target.value)}
          />
          <datalist id="tour-panoramas">
            {nodeFiles.map(file => <option key={file} value={file} />)}
          </datalist>
          <button type="button" disabled={!!fileMissing} onClick={addNode}>+ Pridať</button>
        </div>
        {tour.pairedFinishes && <p className="ilumi-editor__note">Pre záber 4 zadaj 4.webp. Súbory pomenuj napr. 4_taupe_nextone.webp. Kombinácie sa zobrazia po doplnení všetkých záberov.</p>}
        {fileMissing && <p role="alert">Chýba základný súbor alebo zvolený variant v {baseUrl}. Vyber súbor zo zoznamu alebo prepni na pôvodný materiál a obklad.</p>}
        <ul className="ilumi-editor__nodes">
          {tour.nodes.map((n) => (
            <li key={n.id} className={n.id === currentNodeId ? 'is-current' : ''}>
              <span className="ilumi-editor__nodename">{n.name}</span>
              <span className="ilumi-editor__nodeactions">
                {floors.length > 1 && (
                  <select
                    className="ilumi-editor__floorsel"
                    value={n.floor || ''}
                    title="Poschodie"
                    onChange={(e) => onSetNodeFloor(n.id, e.target.value)}
                  >
                    {floors.map((f) => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                )}
                {tour.startNodeId === n.id ? (
                  <em>štart</em>
                ) : (
                  <button type="button" className="ilumi-editor__link" onClick={() => onSetStart(n.id)}>
                    štart
                  </button>
                )}
                <button
                  type="button"
                  className="ilumi-editor__del"
                  title="Zmazať miestnosť"
                  disabled={tour.nodes.length <= 1}
                  onClick={() => {
                    if (window.confirm(`Zmazať miestnosť „${n.name}"? Zmažú sa aj flagy, ktoré naň vedú.`)) {
                      onRemoveNode(n.id);
                    }
                  }}
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* --- Flagy z aktuálnej miestnosti --- */}
      <section className="ilumi-editor__sec">
        <h4>2 · Flagy z „{currentNode?.name || '—'}"</h4>

        {placingTarget ? (
          <div className="ilumi-editor__placing">
            Klikni do 360° scény na miesto, kam umiestniť flag → cieľ:{' '}
            <strong>{tour.nodes.find((n) => n.id === placingTarget)?.name}</strong>
            <button type="button" onClick={onCancelPlacing}>Zrušiť</button>
          </div>
        ) : (
          <div className="ilumi-editor__row">
            <select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
              <option value="">— vyber cieľovú miestnosť —</option>
              {otherNodes.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!linkTarget}
              onClick={() => onStartPlacing(linkTarget)}
            >
              Umiestniť flag
            </button>
          </div>
        )}

        <ul className="ilumi-editor__links">
          {(currentNode?.links || []).map((l) => (
            <li key={l.nodeId}>
              → {tour.nodes.find((n) => n.id === l.nodeId)?.name || l.nodeId}
              <button type="button" onClick={() => onRemoveLink(currentNodeId, l.nodeId)}>✕</button>
            </li>
          ))}
          {currentNode?.links?.length === 0 && <li className="ilumi-editor__empty">žiadne flagy</li>}
        </ul>
      </section>

      {/* --- Komentár k aktuálnemu záberu --- */}
      <section className="ilumi-editor__sec">
        <h4>3 · Komentár k „{currentNode?.name || '—'}"</h4>
        <label className="ilumi-editor__check">
          <input
            type="checkbox"
            checked={comment.enabled}
            onChange={(e) => updateComment({ enabled: e.target.checked })}
          />
          Zapnúť komentár
        </label>

        {comment.enabled && (
          <>
            <div className="ilumi-editor__row">
              <select value={comment.mode} onChange={(e) => updateComment({ mode: e.target.value })}>
                <option value="text">Iba text</option>
                <option value="audio">Iba audio</option>
                <option value="both">Audio + text</option>
              </select>
            </div>
            {showAudio && (
              <div className="ilumi-editor__row">
                <input
                  placeholder="Audio súbor (napr. predsien.mp3)"
                  value={comment.audio}
                  onChange={(e) => updateComment({ audio: e.target.value })}
                />
              </div>
            )}
            {showText && (
              <textarea
                className="ilumi-editor__textarea"
                placeholder="Text komentára k tomuto záberu…"
                rows={3}
                value={comment.text}
                onChange={(e) => updateComment({ text: e.target.value })}
              />
            )}
            <p className="ilumi-editor__note">Audio (mp3) daj do rovnakého priečinka ako panorámy.</p>
          </>
        )}
      </section>

      {/* --- INFO body (biele bodky na komponentoch interiéru) --- */}
      <section className="ilumi-editor__sec">
        <h4>4 · INFO body v „{currentNode?.name || '—'}"</h4>

        {placingInfo ? (
          <div className="ilumi-editor__placing">
            Klikni do 360° scény na komponent (sedačka, krb…), kam umiestniť INFO bod.
            <button type="button" onClick={onCancelPlacing}>Zrušiť</button>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => onStartPlacingInfo('all')}>+ Umiestniť INFO bod</button>
            <button type="button" disabled={!currentNode} onClick={() => onStartPlacingInfo('special')}>
              + Špeciálny INFO bod
            </button>
            <p>Špeciálny bod sa zobrazí len na aktuálnej 360°. Po umiestnení môžeš vybrať ďalšie verzie.</p>
          </>
        )}

        {infos.map((f, i) => (
          <div className="ilumi-editor__card" key={f.id}>
            <div className="ilumi-editor__card-head">
              {f.visibility && 'Špeciálny · '}{f.title || `Bod ${i + 1}`}
              <button type="button" className="ilumi-editor__del" onClick={() => removeInfo(i)}>✕</button>
            </div>
            <InfoVisibility tour={tour} node={currentNode} selection={selection} info={f}
              onChange={visibility => updateInfo(i, { visibility })} />
            <input
              placeholder="Názov (napr. Sedačka)"
              value={f.title}
              onChange={(e) => updateInfo(i, { title: e.target.value })}
            />
            <textarea
              className="ilumi-editor__textarea"
              placeholder="Popis komponentu…"
              rows={2}
              value={f.text}
              onChange={(e) => updateInfo(i, { text: e.target.value })}
            />
            <input
              placeholder="Odkaz (https://…) – voliteľné"
              value={f.link}
              onChange={(e) => updateInfo(i, { link: e.target.value })}
            />
          </div>
        ))}
        {infos.length === 0 && !placingInfo && (
          <p className="ilumi-editor__note">Žiadne INFO body v tomto zábere.</p>
        )}
      </section>

      {/* --- Svetelné režimy (Deň / Svetlá / Noc) --- */}
      <ModeEditor variants={tour.variants} {...{onSetVariants, activeVariant, onSwitchVariant}} />
      <section className="ilumi-editor__sec">
        <h4>Funkcie tejto prehliadky</h4>
        <p className="ilumi-editor__note"><code>{baseUrl}tour.json</code></p>
        {Object.entries({ materials: 'Materiály', tiles: 'Obklady a dlažby', dimensions: 'Kóty' })
          .map(([key, label]) => (
            <label key={key} className="ilumi-editor__check">
              <input type="checkbox" checked={!tour.disabled.includes(key)}
                onChange={() => onToggleFeature(key)} /> {label}
            </label>
          ))}
        <p className="ilumi-editor__note">Vypnutím sa údaje zachovajú. Po exporte ulož súbor do priečinka tejto prehliadky.</p>
        {modeWarning && <p role="alert">{modeWarning}</p>}
      </section>
      {!tour.disabled.includes('materials') && <ModeEditor materials samples={samples} baseUrl={baseUrl} variants={tour.materials} onSetVariants={onSetMaterials}
        activeVariant={activeMaterial} onSwitchVariant={onSwitchMaterial} />}
      {!tour.disabled.includes('tiles') && <ModeEditor tiles samples={samples} baseUrl={baseUrl} variants={tour.tiles} onSetVariants={onSetTiles}
        activeVariant={activeTile} onSwitchVariant={onSwitchTile} />}

      {currentNode && (tour.tiles.length > 0 || tour.materials.length > 0) && (
        <p className="ilumi-editor__note" style={{ overflowWrap: 'anywhere' }}>
          Súbor pre vybranú kombináciu<br />
          <code>{withSuffix(currentNode.panorama, panoramaMode(tour, activeVariant, activeMaterial, activeTile).suffix)}</code>
        </p>
      )}

      {/* --- Pôdorysy (poschodia) --- */}
      <section className="ilumi-editor__sec">
        <h4>8 · Pôdorysy (poschodia)</h4>
        {floors.map((f) => (
          <div className="ilumi-editor__card" key={f.id}>
            <div className="ilumi-editor__card-head">
              {f.label || 'Poschodie'}
              <button type="button" className="ilumi-editor__del" onClick={() => onRemoveFloor(f.id)}>✕</button>
            </div>
            <input
              placeholder="Názov (napr. Prízemie)"
              value={f.label}
              onChange={(e) => onSetFloorMeta(f.id, { label: e.target.value })}
            />
            <input
              placeholder="Obrázok pôdorysu (podorys-prizemie.png)"
              value={f.image}
              onChange={(e) => onSetFloorMeta(f.id, { image: e.target.value })}
            />
          </div>
        ))}
        {floors.length === 0 && (
          <p className="ilumi-editor__note">Žiadny pôdorys — pridaj poschodie nižšie.</p>
        )}
        <button type="button" onClick={onAddFloor}>+ Pridať poschodie</button>
        <p className="ilumi-editor__note">
          Poschodie priradíš pohľadu v sekcii „1 · Miestnosti" (rozbaľovací zoznam).
          Potom klikni do pôdorysu vpravo dole — umiestni sem aktuálnu miestnosť na jej poschodie.
        </p>
      </section>

      {dimensionEditor}
      {/* --- Export --- */}
      <section className="ilumi-editor__sec">
        <h4>10 · Export</h4>
        <button type="button" className="ilumi-editor__export" onClick={onExport}>
          ⬇ Stiahnuť tour.json
        </button>
        <p className="ilumi-editor__note">
          Súbor ulož do toho istého priečinka ako obrázky a urob <code>git push</code>.
        </p>
      </section>
    </div>
  );
}

function ModeEditor({ tiles, materials, samples, baseUrl, variants, onSetVariants, activeVariant, onSwitchVariant }) {
  const updateVariant = (i, patch) =>
    onSetVariants(variants.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));
  const removeVariant = (i) => onSetVariants(variants.filter((_, idx) => idx !== i));
  const addVariant = () =>
    onSetVariants([...variants, { id: `rezim-${Date.now()}`, label: 'Nový režim', suffix: '' }]);
  const addDefaultVariants = () =>
    onSetVariants(tiles ? [
      { id: 'original', label: 'Pôvodný obklad', suffix: '' },
      { id: 'tiles', label: 'Obklad 2', suffix: '_obklady' },
    ] : materials ? [
      { id: "base", label: "Základný materiál", suffix: "" },
      { id: 'material2', label: 'Materiál 2', suffix: '_material2' },
    ] : [
      { id: 'den', label: 'Deň', suffix: '' },
      { id: 'svetla', label: 'Deň + svetlá', suffix: '_svetla' },
      { id: 'noc', label: 'Noc', suffix: '_noc' },
    ]);

  return (
      <section className="ilumi-editor__sec">
        <h4>{tiles ? '7 · Obklady' : materials ? '6 · Režim materiálov' : '5 · Svetelné režimy'}</h4>
        {variants.length === 0 ? (
          <>
            <p className="ilumi-editor__note">
              {tiles ? 'Výber obkladov je vypnutý.' : materials ? 'Výber materiálov je vypnutý.' : 'Prehliadka má jediné osvetlenie.'}
            </p>
            <button type="button" onClick={addDefaultVariants}>
              + Pridať {tiles ? 'Pôvodný obklad / Obklad 2' : materials ? 'Základný materiál / Materiál 2' : 'Deň / Svetlá / Noc'}
            </button>
          </>
        ) : (
          <>
            {variants.length > 1 && (
              <div className="ilumi-editor__variant-preview">
                {variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={v.id === activeVariant ? 'is-active' : ''}
                    onClick={() => onSwitchVariant(v.id)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            <ul className="ilumi-editor__variants">
              {variants.map((v, i) => (
                <li key={v.id}>
                  <input
                    className="ilumi-editor__vlabel"
                    placeholder="Názov"
                    value={v.label}
                    onChange={(e) => updateVariant(i, { label: e.target.value })}
                  />
                  <input
                    className="ilumi-editor__vsuffix"
                    placeholder={tiles ? '_obklady' : materials ? '_material2' : '_noc'}
                    value={v.suffix}
                    onChange={(e) => updateVariant(i, { suffix: e.target.value })}
                  />
                  <button type="button" className="ilumi-editor__del" onClick={() => removeVariant(i)}>✕</button>
                  {samples && <SamplePicker key={v.sample || 'empty'} files={samples} baseUrl={baseUrl}
                    item={v} onSelect={sample => updateVariant(i, { sample })} />}
                </li>
              ))}
            </ul>
            <button type="button" onClick={addVariant}>+ Pridať režim</button>
            <p className="ilumi-editor__note">
              {tiles
                ? 'Každá kombinácia potrebuje vlastnú panorámu. Poradie je svetlo, materiál, obklad. Napr. hneda_1_taupe_travertin.webp. Pre základný obklad nechaj pole prázdne.'
                : materials
                ? 'Prvý materiál je predvolený. Príponu materiálu pridaj za svetelný režim, napr. predsien_material2.webp alebo predsien_noc_material2.webp.'
                : 'Napr. predsien.webp + _noc → predsien_noc.webp. Prázdne pole ponechá pôvodný názov.'}
            </p>
          </>
        )}
      </section>
  );
}

function SamplePicker({ files, baseUrl, item, onSelect }) {
  const [open, setOpen] = useState(false);
  const selected = files.includes(item.sample);
  return <div className="sample-picker">
    <button type="button" aria-expanded={open} aria-label={'Ikonka pre ' + item.label}
      onClick={() => setOpen(!open)}>
      {selected && <img src={baseUrl + item.sample} alt="" />}
      {selected ? item.sample.slice(8) : item.sample ? 'Chýba ' + item.sample : 'Vybrať ikonku'}
      <span aria-hidden="true">{open ? '▴' : '▾'}</span>
    </button>
    {open && <div className="sample-picker__grid">
      {files.map(file => <button key={file} type="button" aria-pressed={file === item.sample}
        onClick={() => { onSelect(file); setOpen(false); }}>
        <img src={baseUrl + file} alt="" />
        {file.slice(8)}
      </button>)}
      {!files.length && <small>Vlož obrázky do public/{baseUrl}samples/ a obnov stránku.</small>}
    </div>}
  </div>;
}
