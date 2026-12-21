// Načítanie, normalizácia a export "tour balíka".
//
// tour.json je jediný zdroj pravdy o prehliadke. Tento súbor ho len:
//  - načíta zo zadanej URL,
//  - odvodí base adresu (priečinok), voči ktorej sa prekladajú názvy obrázkov,
//  - znormalizuje do tvaru, s ktorým pracuje appka,
//  - a vie ho zase serializovať späť do čistého JSON (Export v EDIT režime).

/** Adresár, v ktorom leží tour.json (vrátane koncového "/"). */
export function dirOf(url) {
  const i = url.lastIndexOf('/');
  return i === -1 ? '' : url.slice(0, i + 1);
}

/** Z relatívneho názvu súboru spraví plnú URL voči base adresáru toura. */
export function resolveAsset(baseUrl, path) {
  if (!path) return path;
  if (/^(https?:)?\/\//.test(path) || path.startsWith('/') || path.startsWith('data:')) {
    return path; // už absolútne / externé
  }
  return baseUrl + path;
}

/** Zaokrúhlenie uhlov, nech je exportovaný JSON čitateľný. */
const r4 = (n) => Math.round(n * 1e4) / 1e4;

/** Načíta a znormalizuje tour. Vracia { data, baseUrl }. */
export async function loadTour(src) {
  const res = await fetch(src, { cache: 'no-cache' });
  const missing = res.status === 404 || (res.ok && res.headers.get('content-type')?.includes('text/html'));
  if (!res.ok && !missing) throw new Error(`Nepodarilo sa načítať ${src} (HTTP ${res.status})`);
  const data = normalizeTour(missing ? {} : await res.json());
  const baseUrl = dirOf(src);
  if (/\/tours\/[^/]+\/$/.test('/' + baseUrl)) {
    try {
      const index = await fetch(baseUrl + 'tour-images.json', { cache: 'no-cache' });
      const files = index.ok && await index.json();
      if (Array.isArray(files)) data.images = new Set(files);
    } catch { /* Older deployments have no image index. */ }
  }
  if (data.pairedFinishes && data.images) discoverFinishes(data);
  return { data, baseUrl };
}

// Keep editor labels and samples. New suffixes come from numbered panorama files.
function discoverFinishes(data) {
  const add = (list, code) => {
    let mode = list.find(m => m.suffix === '_' + code);
    if (!mode) {
      mode = { id: code, label: code.charAt(0).toUpperCase() + code.slice(1), suffix: '_' + code };
      list.push(mode);
    }
    const sample = 'samples/view_' + code + '.webp';
    if (!mode.sample && data.images.has(sample)) mode.sample = sample;
  };
  for (const file of data.images) {
    const match = /^(\d+)_([^_/]+)_([^_/]+)\.webp$/i.exec(file);
    if (!match || !data.nodes.some(n => n.panorama === match[1] + '.webp')) continue;
    add(data.materials, match[2]);
    add(data.tiles, match[3]);
  }
}

const modes = list => Array.isArray(list) ? list.filter(v => v?.id) : [];
const point = p => Number.isFinite(p?.yaw) && Number.isFinite(p?.pitch);

/** Znormalizuje miestnosť (bod) na pôdoryse. */
function normalizeRoom(r) {
  return {
    nodeId: r.nodeId,
    x: Number(r.x) || 0, // 0..1 (pomer šírky)
    y: Number(r.y) || 0, // 0..1 (pomer výšky)
    label: r.label || undefined,
  };
}

/** Doplní chýbajúce polia a zjednotí tvar dát. */
export function normalizeTour(raw) {
  // Pôdorysy (poschodia). Nové: raw.floors[]. Staré: raw.floorplan (1 pôdorys)
  // sa prevedie na jedno poschodie.
  let floors = [];
  if (Array.isArray(raw.floors) && raw.floors.length) {
    floors = raw.floors.map((f, i) => ({
      id: f.id || `floor-${i + 1}`,
      label: f.label || `Poschodie ${i + 1}`,
      image: f.image || '',
      rooms: (f.rooms || []).map(normalizeRoom),
    }));
  } else if (raw.floorplan) {
    floors = [
      {
        id: 'floor-1',
        label: raw.floorplan.label || 'Pôdorys',
        image: raw.floorplan.image || '',
        rooms: (raw.floorplan.rooms || []).map(normalizeRoom),
      },
    ];
  }
  const defaultFloor = floors[0]?.id || null;

  const nodes = (raw.nodes || []).map((n) => ({
    id: n.id,
    name: n.name || n.id,
    panorama: n.panorama || '',
    thumbnail: n.thumbnail || undefined,
    sphereCorrection: n.sphereCorrection || undefined,
    floor: n.floor || defaultFloor, // poschodie, na ktorom pohľad stojí
    links: (n.links || []).map((l) => ({
      nodeId: l.nodeId,
      yaw: Number(l.yaw) || 0,
      pitch: Number(l.pitch) || 0,
    })),
    comment: normalizeComment(n.comment),
    // INFO body — biele bodky na komponentoch interiéru (sedačka, krb…).
    dimensions: Array.isArray(n.dimensions)
      ? n.dimensions.filter(d => point(d?.start) && point(d.end) && Number(d.value) > 0) : [],
    infos: (n.infos || []).map((i, idx) => ({
      id: i.id || `i-${idx}`,
      yaw: Number(i.yaw) || 0,
      pitch: Number(i.pitch) || 0,
      title: i.title || '',
      text: i.text || '',
      link: i.link || '',
      ...(i.visibility ? { visibility: { by: i.visibility.by,
        values: Array.isArray(i.visibility.values) ? i.visibility.values : [] } } : {}),
    })),
    markers: n.markers || undefined,
  }));

  // Svetelné režimy (Deň / Svetlá / Noc). Prázdne pole = jediný režim, bez prepínača.
  // Panoráma každého režimu = názov súboru + suffix (napr. "predsien" + "_noc").
  const variants = modes(raw.variants).map((v) => ({
    id: v.id,
    label: v.label || v.id,
    suffix: v.suffix || '',
  }));

  return {
    name: raw.name || 'Prehliadka',
    startNodeId: nodes.find(n => n.id === raw.startNodeId)?.id || nodes[0]?.id || null,
    pairedFinishes: raw.pairedFinishes === true,
    disabled: ['materials', 'tiles', 'dimensions'].filter(key => raw.disabled?.includes?.(key)),
    tiles: modes(raw.tiles),
    materials: modes(raw.materials),
    variants,
    defaultVariant: variants.find(v => v.id === raw.defaultVariant)?.id || variants[0]?.id || null,
    floors,
    nodes,
  };
}

/** Znormalizuje komentár k záberu (audio/text). */
function normalizeComment(c) {
  if (!c) return undefined;
  return {
    enabled: c.enabled !== false,
    mode: c.mode === 'audio' || c.mode === 'both' ? c.mode : 'text',
    audio: c.audio || '',
    text: c.text || '',
  };
}

/** Vloží suffix pred príponu súboru: ("predsien.webp", "_noc") → "predsien_noc.webp". */
export function withSuffix(filename, suffix) {
  if (!suffix) return filename;
  const dot = filename.lastIndexOf('.');
  return dot === -1 ? filename + suffix : filename.slice(0, dot) + suffix + filename.slice(dot);
}

/**
 * Pripraví uzol do tvaru, ktorý žerie VirtualTourPlugin.
 * @param variant voliteľný objekt svetelného režimu { suffix } — aplikuje suffix na názov panorámy.
 */
export function toPsvNode(node, baseUrl, variant) {
  const file = variant && variant.suffix ? withSuffix(node.panorama, variant.suffix) : node.panorama;
  return {
    id: node.id,
    name: node.name,
    // caption zámerne nenastavujeme — tooltip nad šípkou by inak vypísal názov 2×
    // (PSV skladá tooltip z name + caption). Názov miestnosti drží `name`.
    panorama: resolveAsset(baseUrl, file),
    thumbnail: node.thumbnail ? resolveAsset(baseUrl, node.thumbnail) : undefined,
    sphereCorrection: node.sphereCorrection,
    links: node.links.map((l) => ({
      nodeId: l.nodeId,
      position: { yaw: l.yaw, pitch: l.pitch },
    })),
    markers: node.markers,
  };
}

/** Čistý JSON na stiahnutie (Export). */
export function toExportJson(tour) {
  const out = {
    name: tour.name,
    startNodeId: tour.startNodeId,
    ...(tour.pairedFinishes ? { pairedFinishes: true } : {}),
    ...(tour.disabled?.length ? { disabled: tour.disabled } : {}),
    ...(tour.tiles?.length ? { tiles: tour.tiles } : {}),
    ...(tour.materials?.length ? { materials: tour.materials } : {}),
    ...(tour.variants?.length
      ? {
          variants: tour.variants.map((v) => ({ id: v.id, label: v.label, suffix: v.suffix })),
          defaultVariant: tour.defaultVariant,
        }
      : {}),
    ...(tour.floors?.length
      ? {
          floors: tour.floors.map((f) => ({
            id: f.id,
            label: f.label,
            image: f.image,
            rooms: f.rooms.map((r) => ({
              nodeId: r.nodeId,
              x: r4(r.x),
              y: r4(r.y),
              ...(r.label ? { label: r.label } : {}),
            })),
          })),
        }
      : {}),
    nodes: tour.nodes.map((n) => ({
      id: n.id,
      name: n.name,
      panorama: n.panorama,
      ...(n.thumbnail ? { thumbnail: n.thumbnail } : {}),
      ...(n.sphereCorrection ? { sphereCorrection: n.sphereCorrection } : {}),
      ...(n.floor ? { floor: n.floor } : {}),
      ...(n.comment ? { comment: exportComment(n.comment) } : {}),
      ...(n.dimensions?.length ? { dimensions: n.dimensions } : {}),
      ...(n.infos?.length
        ? {
            infos: n.infos.map((i) => ({
              id: i.id,
              yaw: r4(i.yaw),
              pitch: r4(i.pitch),
              ...(i.title ? { title: i.title } : {}),
              ...(i.text ? { text: i.text } : {}),
              ...(i.link ? { link: i.link } : {}),
              ...(i.visibility ? { visibility: i.visibility } : {}),
            })),
          }
        : {}),
      links: n.links.map((l) => ({ nodeId: l.nodeId, yaw: r4(l.yaw), pitch: r4(l.pitch) })),
      ...(n.markers ? { markers: n.markers } : {}),
    })),
  };
  return JSON.stringify(out, null, 2);
}

/** Vyčistí komentár pre export (vynechá prázdne polia). */
function exportComment(c) {
  return {
    enabled: c.enabled,
    mode: c.mode,
    ...(c.audio ? { audio: c.audio } : {}),
    ...(c.text ? { text: c.text } : {}),
  };
}

export function infoSelection(tour, node, light, material, tile) {
  return {
    variants: light,
    materials: material,
    tiles: tile,
    files: withSuffix(node.panorama, panoramaMode(tour, light, material, tile).suffix),
  };
}

export function infoVisible({ visibility }, selection) {
  return !visibility || visibility.values.includes(selection[visibility.by]);
}

export function panoramaMode(tour, light, material, tile) {
  const cladding = (tour?.pairedFinishes || !tour?.disabled?.includes('tiles')) && tour?.tiles.find(t => t.id === tile);
  const lighting = tour?.variants.find(v => v.id === light);
  const surface = (tour?.pairedFinishes || !tour?.disabled?.includes('materials')) && tour?.materials.find(m => m.id === material);
  return { suffix: (lighting?.suffix || '') + (surface?.suffix || '') + (cladding?.suffix || '') };
}

export function hasImage(tour, file) {
  return !!file && (!tour.images || /^(?:https?:|data:|\/)/.test(file) || tour.images.has(file.replace(/^\.\//, '')));
}

export function panoramaFiles(tour) {
  return [...(tour.images || [])].filter(file => !/^samples\//i.test(file) &&
    /\.(webp|png|jpe?g|avif)$/i.test(file)).sort();
}

export function missingNodes(tour) {
  const { suffix } = panoramaMode(tour, ...initialModes(tour));
  return tour.nodes.filter(n => !n.panorama || !hasImage(tour, withSuffix(n.panorama, suffix)));
}

// A selection persists across navigation, so every viewpoint needs the same combination.
export function available(tour, light, material, tile) {
  if (tour.pairedFinishes && (!tour.images || !material || !tile)) return false;
  const { suffix } = panoramaMode(tour, light, material, tile);
  return tour.nodes.every(n => hasImage(tour, withSuffix(n.panorama, suffix)));
}

export function finishPairs(tour, light) {
  return tour.materials.flatMap(m => tour.tiles
    .filter(t => available(tour, light, m.id, t.id))
    .map(t => ({ material: m, tile: t })));
}

export function chooseFinish(pairs, key, id, material, tile) {
  const matches = pairs.filter(p => p[key].id === id);
  return matches.find(p => key === 'material' ? p.tile.id === tile : p.material.id === material)
    || matches[0];
}

export function initialModes(tour) {
  if (tour.pairedFinishes) {
    const pair = finishPairs(tour, tour.defaultVariant)[0];
    return [tour.defaultVariant, pair?.material.id ?? null, pair?.tile.id ?? null];
  }
  const first = key => tour.disabled.includes(key) ? null : tour[key][0]?.id ?? null;
  const preference = [tour.defaultVariant, first('materials'), first('tiles')];
  if (available(tour, ...preference)) return preference;
  return ['variants', 'materials', 'tiles'].map(key =>
    tour.disabled.includes(key) ? null : tour[key].find(m => !m.suffix)?.id ?? null);
}
