async function copyAssets(source, destination) {
  for await (const entry of source.values()) {
    if (entry.name.startsWith('.')) continue;
    if (entry.kind === 'directory') {
      await copyAssets(entry, await destination.getDirectoryHandle(entry.name, { create: true }));
    } else if (/\.(webp|png|jpe?g|avif|gif|svg|mp3|wav|mp4|pdf|json)$/i.test(entry.name)) {
      const file = await entry.getFile();
      const target = await destination.getFileHandle(entry.name, { create: true });
      const writer = await target.createWritable();
      await writer.write(file);
      await writer.close();
    }
  }
}

export async function copyTour(root, src, name) {
  if (root.name === 'public') root = await root.getDirectoryHandle('tours');
  const folder = /^\/?tours\/([^/]+)\/tour\.json$/.exec(src)?.[1];
  if (!folder || root.name !== 'tours') throw Error('Vyber priečinok public/tours s pôvodnou prehliadkou.');
  if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('Použi iba písmená bez diakritiky, čísla, - alebo _.');
  const source = await root.getDirectoryHandle(folder).catch(() => {
    throw Error('V zvolenom priečinku chýba pôvodná prehliadka ' + folder + '.');
  });
  const config = await (await source.getFileHandle('tour.json')).getFile();
  if (!Array.isArray(JSON.parse(await config.text()).nodes)) throw Error('Chýbajú panorámy v tour.json.');
  const destination = await root.getDirectoryHandle(name, { create: true });
  if (!(await destination.keys().next()).done) throw Error('Priečinok už obsahuje súbory. Zvoľ nový názov alebo prázdny priečinok.');
  await copyAssets(source, destination);
  return 'tours/' + name + '/tour.json';
}
