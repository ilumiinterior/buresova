import { useState } from 'react';
import { normalizeTour, panoramaFiles } from './tourData.js';

export default function PanoramaSetup({ loaded, missing, onReady, retry }) {
  const { data, baseUrl } = loaded;
  const files = panoramaFiles(data);
  const empty = !data.nodes.length;
  const rows = empty ? [{ id: 'start', name: 'Prvý záber' }] : missing;
  const [selected, setSelected] = useState({});
  const [name, setName] = useState('');

  function start(e) {
    e.preventDefault();
    const nodes = empty
      ? normalizeTour({ nodes: [{ id: 'start', name: name.trim() || 'Prvý záber', panorama: selected.start }] }).nodes
      : data.nodes.map(n => missing.includes(n) ? { ...n, panorama: selected[n.id] } : n);
    onReady({ baseUrl, data: { ...data, nodes, startNodeId: data.startNodeId || nodes[0].id } });
  }

  return <div className="ilumi-tour panorama-setup">
    <form onSubmit={start}>
      <h2>{empty ? 'Vyber prvú 360° fotku' : 'Nahraď chýbajúce 360° fotky'}</h2>
      <p>Fotky vlož do <code>public/{baseUrl}</code> a obnov zoznam.</p>
      <button type="button" onClick={retry}>Obnoviť zoznam</button>
      {files.length ? <>
        {empty && <input placeholder="Názov záberu" value={name} onChange={e => setName(e.target.value)} />}
        {rows.map(node => <label key={node.id}>
          {node.name} {node.panorama && <small> · chýba {node.panorama}</small>}
          <select required value={selected[node.id] || ''}
            onChange={e => setSelected({ ...selected, [node.id]: e.target.value })}>
            <option value="">Vyber súbor…</option>
            {files.map(file => <option key={file}>{file}</option>)}
          </select>
        </label>)}
        <button type="submit">Otvoriť v editore</button>
        <small>Potom exportuj tour.json do rovnakého priečinka.</small>
      </> : <p>Zatiaľ tu nevidím žiadne panorámy.</p>}
    </form>
  </div>;
}
