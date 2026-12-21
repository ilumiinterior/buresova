// <Tour src="/tours/<nazov>/tour.json" edit={false} />
//
// Jeden komponent, dva režimy:
//   VIEW  – návštevník: 360° prehliadka, flagy (prechody), pôdorys.
//   EDIT  – len ty (?edit=1): klik-to-place flagy, pôdorys, export tour.json.
//
// PSV (Photo Sphere Viewer) je imperatívny, preto ho držíme v ref a inicializujeme
// raz. Editačné zmeny tlačíme do pluginu cez updateNode() bez re-inicializácie.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Viewer } from '@photo-sphere-viewer/core';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { TourGyroscope } from './TourGyroscope.js';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';

import FloorPlan from './FloorPlan.jsx';
import PhotoButton from './PhotoButton.jsx';
import CleanMode from './CleanMode.jsx';
import TourGuide from './TourGuide.jsx';
import Editor from './Editor.jsx';
import { DimensionEditor, DimensionLayer } from './Dimensions.jsx';
import CommentPanel from './CommentPanel.jsx';
import { available, hasImage, initialModes, infoSelection, infoVisible, panoramaMode, loadTour, toPsvNode, toExportJson } from './tourData.js';
import arrowUrl from './arrow.svg';
import './tour.css';
import PanoramaSetup from './PanoramaSetup.jsx';
import { chooseFinish, finishPairs, missingNodes } from './tourData.js';

export default function Tour({ src, edit = false, guideAudio }) {
  const [loaded, setLoaded] = useState(null);
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    loadTour(src).then(result => {
      if (active) setLoaded(result);
    }).catch(error => { if (active) setFailure(error.message); });
    return () => { active = false; };
  }, [src, revision]);

  function retry() {
    setFailure('');
    setLoaded(null);
    setRevision(n => n + 1);
  }
  if (failure) return <div className="ilumi-tour ilumi-tour--error">
    <div><p>{failure}</p><button onClick={retry}>Skúsiť znova</button></div>
  </div>;
  if (!loaded) return <div className="ilumi-tour" />;
  const missing = missingNodes(loaded.data);
  if (loaded.data.pairedFinishes && loaded.data.nodes.length && !initialModes(loaded.data)[1]) {
    return <div className="ilumi-tour ilumi-tour--error"><div>
      <p>{edit ? 'Chýba kompletná kombinácia materiálu a obkladu pre všetky zábery.' : 'Prehliadka sa pripravuje.'}</p>
      {edit && <><p>Skontroluj súbory v public/{loaded.baseUrl} vo formáte číslo_materiál_obklad.webp.</p>
        <button onClick={retry}>Obnoviť zoznam</button></>}
    </div></div>;
  }
  if (!loaded.data.nodes.length || missing.length) {
    if (!edit) return <div className="ilumi-tour ilumi-tour--error">Prehliadka sa pripravuje.</div>;
    return <PanoramaSetup loaded={loaded} missing={missing} retry={retry} onReady={setLoaded} />;
  }
  return <TourViewer src={src} loaded={loaded} edit={edit} guideAudio={guideAudio} />;
}

function TourViewer({ src, loaded, edit, guideAudio }) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const vtRef = useRef(null);
  const tourRef = useRef(null); // vždy aktuálny tour (pre imperatívne callbacky)
  const materialRef = useRef(null);
  const [material, setMaterial] = useState(null);
  const tileRef = useRef(null);
  const [tile, setTile] = useState(null);
  const dragStart = useRef(null);
  const [moving, setMoving] = useState(false);
  // null hides the toolbar, 'menu' shows just the category buttons.
  const [openMode, setOpenMode] = useState(null);
  const [modeWarning, setModeWarning] = useState('');
  const variantRef = useRef(null); // aktuálny svetelný režim (id)

  const [tour, setTour] = useState(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [currentNodeId, setCurrentNodeId] = useState(null);
  const [variant, setVariant] = useState(null);
  const [placingTarget, setPlacingTarget] = useState(null);
  const [error, setError] = useState(null);

  // Komentáre: globálny prepínač (s/bez) + evidencia už automaticky prehratých
  // záberov (aby sa audio prehralo len raz pri prvom vstupe).
  const [commentsOn, setCommentsOn] = useState(true);
  const [played, setPlayed] = useState(() => new Set());

  // INFO body: globálny prepínač (biele bodky), otvorený bod, režim umiestňovania.
  const markersRef = useRef(null);
  const infoIdsRef = useRef(new Set()); // id markerov, ktoré sme pridali my
  const infoOnRef = useRef(true);
  const currentNodeIdRef = useRef(null);
  const [infoOn, setInfoOn] = useState(true);
  const [activeInfo, setActiveInfo] = useState(null);
  const [placingInfo, setPlacingInfo] = useState(false);
  const [dimensionsOn, setDimensionsOn] = useState(false);
  const [draft, setDraft] = useState(null);

  // Prekreslí biele bodky aktuálnej scény. Cez refy, aby sa dala volať aj
  // z imperatívnych callbackov (napr. po prepnutí svetelného režimu).
  const refreshInfoMarkers = useCallback(() => {
    const mp = markersRef.current;
    const t = tourRef.current;
    const nodeId = currentNodeIdRef.current;
    if (!mp || !t || !nodeId) return;
    infoIdsRef.current.forEach((id) => {
      try { mp.removeMarker(id); } catch { /* marker už neexistuje */ }
    });
    infoIdsRef.current.clear();
    if (!infoOnRef.current) return;
    const node = t.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const selection = infoSelection(t, node, variantRef.current, materialRef.current, tileRef.current);
    node.infos.filter(info => infoVisible(info, selection)).forEach((info) => {
      const id = `info-${info.id}`;
      mp.addMarker({
        id,
        position: { yaw: info.yaw, pitch: info.pitch },
        html: '<div class="ilumi-info-dot"></div>',
        anchor: 'center center',
        ...(info.title ? { tooltip: info.title } : {}),
        data: { info },
      });
      infoIdsRef.current.add(id);
    });
  }, []);

  // drž refy synchronizované so stavom
  useEffect(() => { tourRef.current = tour; }, [tour]);
  useEffect(() => { variantRef.current = variant; }, [variant]);

  // aktuálny objekt svetelného režimu (alebo null, ak sa režimy nepoužívajú)
  useEffect(() => {
    const finish = () => {
      dragStart.current = null;
      setMoving(false);
    };
    const close = e => {
      if (e.key === 'Escape') {
        setOpenMode(null);
        setDraft(null);
      }
    };
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', finish);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', finish);
      window.removeEventListener('keydown', close);
    };
  }, []);

  const currentVariantObj = () => panoramaMode(tourRef.current, variantRef.current, materialRef.current, tileRef.current);

  // 1) Načítaj tour + inicializuj viewer (raz, podľa src)
  useEffect(() => {
    let viewer;
    let cancelled = false;
    const infoIds = infoIdsRef.current;

    Promise.resolve(loaded)
      .then(({ data, baseUrl }) => {
        if (cancelled || !containerRef.current) return;
        setBaseUrl(baseUrl);
        setTour(data);
        tourRef.current = data;

        const [startVariantId, startMaterial, startTile] = initialModes(data);
        variantRef.current = startVariantId;
        setVariant(startVariantId);
        materialRef.current = startMaterial;
        setMaterial(materialRef.current);
        tileRef.current = startTile;
        setTile(tileRef.current);
        setOpenMode(null);
        const startVariantObj = panoramaMode(data, startVariantId, materialRef.current, tileRef.current);
        setDimensionsOn(false);
        setDraft(null);

        const startId = data.startNodeId || data.nodes[0]?.id;
        viewer = new Viewer({
          container: containerRef.current,
          defaultZoomLvl: 0,
          // 'gyroscope' = tlačidlo na zapnutie ovládania pohybom telefónu (mobil).
          // Na zariadeniach bez senzora sa tlačidlo automaticky skryje.
          navbar: ['zoom', 'gyroscope', 'fullscreen'],
          plugins: [
            MarkersPlugin,
            [TourGyroscope, { roll: false }],
            [
              VirtualTourPlugin,
              {
                positionMode: 'manual',
                renderMode: '3d',
                nodes: data.nodes.map((n) => toPsvNode(n, baseUrl, startVariantObj)),
                startNodeId: startId,
                preload: true, // prednačítaj susedné scény = plynulý prechod
                transitionOptions: { effect: 'fade', speed: '15rpm', rotation: true },
                // vlastná minimalistická šípka — rovnaký vzhľad na PC aj mobile
                arrowStyle: { image: arrowUrl, size: { width: 70, height: 70 } },
              },
            ],
          ],
        });
        viewerRef.current = viewer;
        const vt = viewer.getPlugin(VirtualTourPlugin);
        vtRef.current = vt;
        setCurrentNodeId(startId);
        vt.addEventListener('node-changed', ({ node }) => {
          if (node.id !== currentNodeIdRef.current) setDraft(null);
          setCurrentNodeId(node.id);
          setActiveInfo(null); // otvorený INFO bod pri prechode zavri
        });

        // INFO body: klik na bielu bodku otvorí panel s textom/odkazom
        const mp = viewer.getPlugin(MarkersPlugin);
        markersRef.current = mp;
        mp.addEventListener('select-marker', ({ marker }) => {
          if (String(marker.id).startsWith('info-')) setActiveInfo(marker.data?.info || null);
        });
      })
      .catch((e) => { if (!cancelled) setError(String(e.message || e)); });

    return () => {
      cancelled = true;
      if (viewer) viewer.destroy();
      viewerRef.current = null;
      vtRef.current = null;
      markersRef.current = null;
      infoIds.clear();
    };
  }, [loaded]);

  // 2) Navigácia (pôdorys, programovo)
  const navigate = useCallback((nodeId) => {
    vtRef.current?.setCurrentNode(nodeId);
  }, []);

  // Prepnutie svetelného režimu (Deň / Svetlá / Noc) — znovu načíta panorámy
  // s príslušným suffixom, pričom ostane v aktuálnej scéne aj pohľade.
  const switchVariant = useCallback((variantId, materialId = materialRef.current, tileId = tileRef.current) => {
    const viewer = viewerRef.current;
    const vt = vtRef.current;
    const t = tourRef.current;
    if (!viewer || !vt || !t) return;
    if (!available(t, variantId, materialId, tileId)) {
      setModeWarning('Pre túto kombináciu chýba panoráma. Skontroluj názvy súborov v priečinku prehliadky.');
      return;
    }
    setModeWarning('');
    const variantObj = panoramaMode(t, variantId, materialId, tileId);
    setActiveInfo(null);
    tileRef.current = tileId;
    setTile(tileId);
    materialRef.current = materialId;
    setMaterial(materialId);
    const pos = viewer.getPosition();
    variantRef.current = variantId;
    setVariant(variantId);
    // po načítaní scény obnov pôvodný pohľad + INFO body (setNodes ich zmaže)
    const restore = () => {
      viewer.rotate(pos);
      refreshInfoMarkers();
      vt.removeEventListener('node-changed', restore);
    };
    vt.addEventListener('node-changed', restore);
    vt.setNodes(t.nodes.map((n) => toPsvNode(n, baseUrl, variantObj)), currentNodeId);
  }, [baseUrl, currentNodeId, refreshInfoMarkers]);

  // INFO body: prekresli pri prechode do inej miestnosti, prepnutí INFO
  // alebo úprave bodov v editore. (Refy drž synchronizované so stavom.)
  useEffect(() => {
    infoOnRef.current = infoOn;
    currentNodeIdRef.current = currentNodeId;
    refreshInfoMarkers();
  }, [tour, currentNodeId, infoOn, refreshInfoMarkers]);

  // --- editačné operácie (menia React stav + tlačia do PSV pluginu) ---

  const pushNodeToPlugin = useCallback((node) => {
    vtRef.current?.updateNode({
      id: node.id,
      links: node.links.map((l) => ({ nodeId: l.nodeId, position: { yaw: l.yaw, pitch: l.pitch } })),
    });
  }, []);

  const addLink = useCallback((fromId, toId, yaw, pitch) => {
    setTour((prev) => {
      const nodes = prev.nodes.map((n) => {
        if (n.id !== fromId) return n;
        const links = n.links.filter((l) => l.nodeId !== toId).concat({ nodeId: toId, yaw, pitch });
        const updated = { ...n, links };
        pushNodeToPlugin(updated);
        return updated;
      });
      return { ...prev, nodes };
    });
  }, [pushNodeToPlugin]);

  const removeLink = useCallback((fromId, toId) => {
    setTour((prev) => {
      const nodes = prev.nodes.map((n) => {
        if (n.id !== fromId) return n;
        const updated = { ...n, links: n.links.filter((l) => l.nodeId !== toId) };
        pushNodeToPlugin(updated);
        return updated;
      });
      return { ...prev, nodes };
    });
  }, [pushNodeToPlugin]);

  const addNode = useCallback((name, file) => {
    const id = slugify(name) || `room-${Date.now()}`;
    setTour((prev) => {
      if (prev.nodes.some((n) => n.id === id)) return prev; // duplicitné id
      // predvolené poschodie = to, na ktorom stojí aktuálny pohľad (alebo prvé)
      const curFloor = prev.nodes.find((n) => n.id === currentNodeId)?.floor;
      const floor = curFloor || prev.floors[0]?.id || null;
      const node = { id, name, panorama: file, floor, links: [], infos: [], dimensions: [] };
      vtRef.current?.setNodes(
        [...prev.nodes, node].map((n) => toPsvNode(n, baseUrl, currentVariantObj())),
        prev.startNodeId || id,
      );
      return { ...prev, nodes: [...prev.nodes, node], startNodeId: prev.startNodeId || id };
    });
  }, [baseUrl, currentNodeId]);

  // Umiestni aktuálnu miestnosť na pôdorys — na poschodie, na ktorom pohľad stojí.
  const setRoom = useCallback((nodeId, x, y) => {
    if (!nodeId) return;
    setTour((prev) => {
      const node = prev.nodes.find((n) => n.id === nodeId);
      const floorId = node?.floor || prev.floors[0]?.id;
      if (!floorId) return prev;
      const floors = prev.floors.map((f) => {
        if (f.id !== floorId) return f;
        const rooms = f.rooms.filter((r) => r.nodeId !== nodeId).concat({ nodeId, x, y, label: node?.name });
        return { ...f, rooms };
      });
      return { ...prev, floors };
    });
  }, []);

  // Priradí pohľadu poschodie (a zmaže jeho starú pozíciu z ostatných poschodí).
  const setNodeFloor = useCallback((nodeId, floorId) => {
    setTour((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, floor: floorId } : n)),
      floors: prev.floors.map((f) =>
        f.id === floorId ? f : { ...f, rooms: f.rooms.filter((r) => r.nodeId !== nodeId) },
      ),
    }));
  }, []);

  // Správa poschodí (pôdorysov).
  const addFloor = useCallback(() => {
    setTour((prev) => {
      const floors = prev.floors || [];
      return {
        ...prev,
        floors: [...floors, { id: `floor-${Date.now()}`, label: `Poschodie ${floors.length + 1}`, image: '', rooms: [] }],
      };
    });
  }, []);

  const setFloorMeta = useCallback((floorId, patch) => {
    setTour((prev) => ({
      ...prev,
      floors: prev.floors.map((f) => (f.id === floorId ? { ...f, ...patch } : f)),
    }));
  }, []);

  const removeFloor = useCallback((floorId) => {
    setTour((prev) => {
      const floors = prev.floors.filter((f) => f.id !== floorId);
      const fallback = floors[0]?.id || null;
      const nodes = prev.nodes.map((n) => (n.floor === floorId ? { ...n, floor: fallback } : n));
      return { ...prev, floors, nodes };
    });
  }, []);

  const setStart = useCallback((nodeId) => {
    setTour((prev) => ({ ...prev, startNodeId: nodeId }));
  }, []);

  const removeNode = useCallback((nodeId) => {
    const prev = tourRef.current;
    if (!prev || prev.nodes.length <= 1) return; // nechaj aspoň jednu miestnosť
    // zmaž uzol + všetky flagy, ktoré naň mierili z iných miestností
    const nodes = prev.nodes
      .filter((n) => n.id !== nodeId)
      .map((n) => ({ ...n, links: n.links.filter((l) => l.nodeId !== nodeId) }));
    // zmaž bod tejto miestnosti zo všetkých poschodí
    const floors = (prev.floors || []).map((f) => ({ ...f, rooms: f.rooms.filter((r) => r.nodeId !== nodeId) }));
    const startNodeId = prev.startNodeId === nodeId ? nodes[0].id : prev.startNodeId;
    // ak práve stojíme v mazanej miestnosti, presuň sa na štart
    const stayOn = currentNodeId === nodeId ? startNodeId : currentNodeId;
    const next = {
      ...prev,
      nodes,
      startNodeId,
      floors,
    };
    tourRef.current = next;
    setTour(next);
    vtRef.current?.setNodes(nodes.map((n) => toPsvNode(n, baseUrl, currentVariantObj())), stayOn);
    setCurrentNodeId(stayOn);
  }, [baseUrl, currentNodeId]);

  // Komentár k záberu (audio/text) — čisto React overlay, netreba tlačiť do PSV.
  const setComment = useCallback((nodeId, comment) => {
    setTour((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, comment } : n)),
    }));
  }, []);

  // INFO body aktuálnej scény (editor) — bodky prekreslí efekt vyššie.
  const setInfos = useCallback((nodeId, infos) => {
    setTour((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, infos } : n)),
    }));
  }, []);

  const addInfo = useCallback((nodeId, yaw, pitch, kind) => {
    const tour = tourRef.current;
    const node = tour.nodes.find(n => n.id === nodeId);
    if (!node) return;
    const info = { id: `i-${Date.now()}`, yaw, pitch, title: 'Nový bod', text: '', link: '' };
    if (kind === 'special') {
      const selection = infoSelection(tour, node, variantRef.current, materialRef.current, tileRef.current);
      info.visibility = { by: 'files', values: [selection.files] };
    }
    setTour((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId
          ? { ...n, infos: [...n.infos, info] }
          : n,
      ),
    }));
  }, []);

  const placingDimension = edit && !!draft && !draft.end;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!placingDimension || !viewer) return;
    const capture = ({ data: { yaw, pitch } }) => {
      const point = { yaw, pitch };
      setDraft(d => {
        if (!d || d.end) return d;
        if (!d.start) return { ...d, start: point };
        if (Math.hypot(yaw - d.start.yaw, pitch - d.start.pitch) < 0.001) return d;
        return { ...d, end: point };
      });
    };
    viewer.addEventListener('click', capture);
    return () => viewer.removeEventListener('click', capture);
  }, [placingDimension]);

  // 3) EDIT: zachytenie kliku v 360° počas "placing" režimu (flag alebo INFO bod)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!edit || (!placingTarget && !placingInfo) || !viewer) return;

    const onClick = (e) => {
      const { yaw, pitch } = e.data;
      if (placingInfo) {
        addInfo(currentNodeId, yaw, pitch, placingInfo);
        setPlacingInfo(false);
      } else {
        addLink(currentNodeId, placingTarget, yaw, pitch);
        setPlacingTarget(null);
      }
    };
    viewer.addEventListener('click', onClick);
    return () => viewer.removeEventListener('click', onClick);
  }, [edit, placingTarget, placingInfo, currentNodeId, addInfo, addLink]);

  // Zmena zoznamu svetelných režimov (editor). defaultVariant držíme platný.
  const setVariants = useCallback((variants) => {
    setTour((prev) => {
      const defaultVariant = variants.some((v) => v.id === prev.defaultVariant)
        ? prev.defaultVariant
        : variants[0]?.id || null;
      return { ...prev, variants, defaultVariant };
    });
  }, []);

  const pairs = tour?.pairedFinishes ? finishPairs(tour, variant) : null;
  function selectFinish(key, id) {
    if (pairs) {
      const pair = chooseFinish(pairs, key, id, material, tile);
      if (pair) switchVariant(variant, pair.material.id, pair.tile.id);
      else setModeWarning('Táto možnosť nemá rendery pre všetky zábery.');
      return;
    }
    if (key === 'material') switchVariant(variant, id);
    else switchVariant(variant, material, id);
  }
  const selectMaterial = id => selectFinish('material', id);
  const selectTile = id => selectFinish('tile', id);

  function toggleFeature(key) {
    const disabled = tour.disabled.includes(key)
      ? tour.disabled.filter(k => k !== key) : [...tour.disabled, key];
    const next = { ...tour, disabled };
    tourRef.current = next;
    setTour(next);
    if (key === 'dimensions') {
      setDraft(null);
      setDimensionsOn(false);
    } else {
      setOpenMode(null);
      switchVariant(...initialModes(next));
    }
  }

  function updateModes(key, modes) {
    const next = { ...tourRef.current, [key]: modes };
    tourRef.current = next;
    setTour(next);
    if (modes.length < 2 && openMode === key) setOpenMode('menu');
    const active = key === 'tiles' ? tile : material;
    if (!next.disabled.includes(key) && (!modes.some(m => m.id === active) ||
        !available(next, variant, material, tile))) {
      switchVariant(...initialModes(next));
    }
  }

  const exportJson = useCallback(() => {
    const json = toExportJson(tourRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tour.json';
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  if (error) {
    return (
      <div className="ilumi-tour ilumi-tour--error">
        <div>
          <strong>Chyba pri načítaní prehliadky.</strong>
          <p>{error}</p>
          <p className="ilumi-tour__hint">Skontroluj, či <code>{src}</code> existuje a či sú obrázky v správnom priečinku.</p>
        </div>
      </div>
    );
  }

  const currentNode = tour?.nodes.find((n) => n.id === currentNodeId);
  const dimensionsEnabled = tour && !tour.disabled.includes('dimensions');
  const choices = {
    materials: tour && !tour.disabled.includes('materials')
      ? tour.materials.filter(m => available(tour, variant, m.id, tile)) : [],
    tiles: tour && !tour.disabled.includes('tiles')
      ? tour.tiles.filter(t => pairs ? pairs.some(p => p.tile.id === t.id) : available(tour, variant, material, t.id)) : [],
    variants: tour?.variants.filter(v => available(tour, v.id, material, tile)) || [],
  };
  const minimum = pairs ? 1 : 2;
  const hasFinishes = choices.materials.length >= minimum || choices.tiles.length >= minimum;
  // aktívny pôdorys = poschodie, na ktorom stojí aktuálny pohľad (alebo prvé)
  const activeFloor =
    tour?.floors?.find((f) => f.id === currentNode?.floor) || tour?.floors?.[0] || null;

  return (
    <div className={`ilumi-tour ${edit ? 'is-edit' : moving ? 'is-moving' : ''} ${placingDimension ? 'placing-dimension' : ''}`}>
      <div className="ilumi-tour__viewer" ref={containerRef}
        onPointerDownCapture={e => {
          if (e.target.closest('.psv-navbar, .clean-eye, .clean-surface')) return;
          const viewer = viewerRef.current;
          if (viewer) viewer.config.moveSpeed = e.pointerType === 'touch' ? 1.3 : 1;
          setOpenMode(null);
          dragStart.current = [e.clientX, e.clientY];
        }}
        onPointerMoveCapture={e => {
          const start = dragStart.current;
          if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) setMoving(true);
        }}
      />

      {/* Prepínač svetelných režimov (Deň / Svetlá / Noc) */}
      {choices.variants.length > 1 && (
        <div className="ilumi-variants">
          {choices.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`ilumi-variants__btn ${v.id === variant ? 'is-active' : ''}`}
              onClick={() => switchVariant(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}


      {/* INFO body: prepínač (zobrazí sa, len ak prehliadka nejaké má) */}
      {tour?.nodes.some((n) => n.infos?.length > 0) && (
        <button
          type="button"
          className={`ilumi-info-toggle tour-info ${infoOn ? 'is-active' : ''}`}
          aria-pressed={infoOn} aria-label="Informačné body" title={infoOn ? 'Skryť info body' : 'Zobraziť info body'}
          onClick={() => {
            setInfoOn((v) => !v);
            setActiveInfo(null);
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/></svg>
        </button>
      )}

      {hasFinishes && (
        <button type="button"
          className={`ilumi-info-toggle tour-brush ${openMode ? 'is-active' : ''}`}
          aria-label="Materiály a obklady" title="Materiály a obklady"
          aria-expanded={!!openMode} aria-controls="tour-finishes"
          onClick={() => setOpenMode(mode => mode ? null : 'menu')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 13 18.5 3.5a1.77 1.77 0 0 1 2.5 2.5L11.5 15.5M9 13c-2.5-.8-4.4.7-4.6 3.4C4.3 18 3.5 19 2 20c5.8 1.3 10.1-.3 9.5-4.5L9 13Z"/>
          </svg>
        </button>
      )}
      {!edit && dimensionsEnabled && !!currentNode?.dimensions.length && (
        <button type="button" className={`ilumi-info-toggle tour-ruler ${dimensionsOn ? 'is-active' : ''}`}
          aria-label="Kóty" title="Kóty" aria-pressed={dimensionsOn}
          onClick={() => setDimensionsOn(on => !on)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <g transform="rotate(-45 12 12)">
              <rect x="2" y="7.5" width="20" height="9" rx="1.6" />
              <path d="M6 7.5v3m4-3v4.5m4-4.5v3m4-3v4.5"/>
            </g>
          </svg>
        </button>
      )}
      {dimensionsEnabled && currentNode && (edit || dimensionsOn) && (currentNode.dimensions.length > 0 || (edit && draft)) && (
        <DimensionLayer viewerRef={viewerRef} items={currentNode.dimensions} draft={edit ? draft : null} />
      )}
      {!edit && currentNode && <PhotoButton viewerRef={viewerRef} />}
      {!edit && currentNode && <CleanMode viewerRef={viewerRef} links={currentNode.links}
        onEnter={() => { setOpenMode(null); setActiveInfo(null); }} />}
      {!edit && currentNode && (
        <TourGuide viewerRef={viewerRef} autoAudio={guideAudio}
          hasDimensions={dimensionsEnabled && !!currentNode.dimensions.length} />
      )}
      <div id="tour-finishes" className="ilumi-mode-controls" hidden={!openMode}>
      {[
        { key: 'materials', label: 'Materiály', active: material },
        { key: 'tiles', label: 'Obklady', active: tile },
      ].map(({ key, label, active }) => choices[key].length >= minimum && (
        <div key={key} className="ilumi-mode-group">
          <button type="button" className="mode-tab"
            aria-expanded={openMode === key} onClick={() => setOpenMode(openMode === key ? 'menu' : key)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              {key === 'materials' ? <path d="M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/> :
                <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/></>}
            </svg>
            {label}
          </button>
          {openMode === key && (
            <div className="ilumi-materials" role="group" aria-label={label}>
              <header>{label}
                <button aria-label="Zavrieť" onClick={() => setOpenMode('menu')}>×</button>
              </header>
              <div className="samples">
                {choices[key].map(m => (
                  <button key={m.id} type="button" aria-pressed={active === m.id}
                    onClick={() => key === 'tiles' ? selectTile(m.id) : selectMaterial(m.id)}>
                    {m.sample && hasImage(tour, m.sample) && <img src={baseUrl + m.sample} alt="" />}
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
      </div>

      {/* Otvorený INFO bod (klik na bielu bodku) */}
      {activeInfo && (
        <div className="ilumi-infopanel">
          <button type="button" className="ilumi-infopanel__close" onClick={() => setActiveInfo(null)}>✕</button>
          {activeInfo.title && <h3 className="ilumi-infopanel__title">{activeInfo.title}</h3>}
          {activeInfo.text && <p className="ilumi-infopanel__text">{activeInfo.text}</p>}
          {activeInfo.link && (
            <a className="ilumi-infopanel__link" href={activeInfo.link} target="_blank" rel="noreferrer">
              Viac info →
            </a>
          )}
        </div>
      )}

      {/* Komentár k aktuálnemu záberu (globálne zapnutý/vypnutý) */}
      {currentNode?.comment?.enabled &&
        (commentsOn ? (
          <CommentPanel
            key={currentNodeId}
            comment={currentNode.comment}
            baseUrl={baseUrl}
            autoPlay={!played.has(currentNodeId)}
            onPlayed={() => setPlayed(prev => new Set(prev).add(currentNodeId))}
            onDisable={() => setCommentsOn(false)}
          />
        ) : (
          <button type="button" className="ilumi-comment__enable" onClick={() => setCommentsOn(true)}>
            🔊 Zapnúť komentár
          </button>
        ))}

      {activeFloor?.image && (
        <FloorPlan
          floorplan={activeFloor}
          multiFloor={tour.floors.length > 1}
          baseUrl={baseUrl}
          currentNodeId={currentNodeId}
          edit={edit}
          onNavigate={navigate}
          onSetRoom={setRoom}
        />
      )}

      {edit && tour && (
        <Editor
          onToggleFeature={toggleFeature} modeWarning={modeWarning} baseUrl={baseUrl}
          dimensionEditor={dimensionsEnabled && currentNode && <DimensionEditor items={currentNode.dimensions}
            draft={draft} setDraft={setDraft} disabled={!!placingTarget || !!placingInfo}
            onChange={dimensions => setTour(prev => ({
              ...prev, nodes: prev.nodes.map(n => n.id === currentNodeId ? { ...n, dimensions } : n),
            }))} />}
          tour={tour}
          currentNodeId={currentNodeId}
          placingTarget={placingTarget}
          placingInfo={placingInfo}
          onAddNode={addNode}
          onStartPlacing={id => { setDraft(null); setPlacingInfo(false); setPlacingTarget(id); }}
          onStartPlacingInfo={kind => { setDraft(null); setPlacingTarget(null); setPlacingInfo(kind); }}
          onCancelPlacing={() => {
            setPlacingTarget(null);
            setPlacingInfo(false);
          }}
          onSetInfos={setInfos}
          onRemoveLink={removeLink}
          onRemoveNode={removeNode}
          onSetStart={setStart}
          onSetComment={setComment}
          onSetNodeFloor={setNodeFloor}
          onAddFloor={addFloor}
          onSetFloorMeta={setFloorMeta}
          onRemoveFloor={removeFloor}
          onSetTiles={modes => updateModes('tiles', modes)}
          activeTile={tile}
          onSwitchTile={selectTile}
          onSetMaterials={modes => updateModes('materials', modes)}
          activeMaterial={material}
          onSwitchMaterial={selectMaterial}
          onSetVariants={setVariants}
          activeVariant={variant}
          onSwitchVariant={switchVariant}
          onExport={exportJson}
        />
      )}
    </div>
  );
}

function slugify(s) {
  // odstráň diakritiku: NFD rozloží znaky a combining marks (U+0300–U+036F) zahodíme
  const combining = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(combining, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
