// PSV 5 keeps the panorama and its sphere correction in meshContainer.
// Render only that group so even 3D navigation arrows stay out of the JPEG.
export async function capturePhoto(viewer) {
  const { renderer, camera, meshContainer } = viewer.renderer;
  if (!meshContainer || renderer.getContext().isContextLost()) throw new Error('Panorama unavailable');
  const size = renderer.getSize({ set: (width, height) => ({ width, height }) });
  const ratio = renderer.getPixelRatio();
  const scale = 2560 / Math.max(size.width, size.height);
  let snapshot;
  try {
    renderer.setDrawingBufferSize(Math.round(size.width * scale), Math.round(size.height * scale), 1);
    renderer.render(meshContainer, camera);
    // toBlob snapshots synchronously, then encodes asynchronously.
    snapshot = new Promise((resolve, reject) => {
      renderer.domElement.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPEG encoding failed')),
        'image/jpeg', 0.93);
    });
  } finally {
    renderer.setDrawingBufferSize(size.width, size.height, ratio);
    viewer.needsUpdate();
  }
  const blob = await snapshot;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return new File([blob], 'ILUMI_Buresova_Kupelna_' + stamp + '.jpg', { type: blob.type });
}

export async function savePhoto(file) {
  const data = { files: [file] };
  if (matchMedia('(any-pointer: coarse)').matches && navigator.share && navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return true;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      // Some mobile browsers lose user activation while the JPEG is encoding.
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return false;
}
