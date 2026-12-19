// Local pico tree evaluator. Model: github.com/nenadmarkus/pico, bench/cascades/facefinder (MIT).
let classify;
function unpack(buffer) {
  const view = new DataView(buffer);
  const bytes = new Int8Array(buffer);
  const depth = view.getInt32(8, true);
  const trees = view.getInt32(12, true);
  const leaves = 2 ** depth;
  if (depth !== 6 || trees !== 468 || bytes.length !== 16 + trees * leaves * 8) throw Error('Invalid cascade');
  return (pixels, width, x, y, size) => {
    let score = 0;
    for (let t = 0; t < trees; t++) {
      const base = 16 + t * leaves * 8;
      let branch = 0;
      for (let level = 0; level < depth; level++) {
        const i = base + branch * 4;
        const a = (y + ((bytes[i] * size) >> 8)) * width + x + ((bytes[i+1] * size) >> 8);
        const b = (y + ((bytes[i+2] * size) >> 8)) * width + x + ((bytes[i+3] * size) >> 8);
        branch = 2 * branch + 1 + Number(pixels[a] <= pixels[b]);
      }
      score += view.getFloat32(base + branch * 4, true);
      const threshold = view.getFloat32(base + leaves * 8 - 4, true);
      if (score <= threshold) return 0;
      if (t === trees - 1) return score - threshold;
    }
  };
}

function measure(pixels, width, height) {
  const hits = [];
  let best = 0, diameter = 0;
  const side = Math.min(width, height);
  for (let s = Math.round(side * .16); s <= side; s = Math.ceil(s * 1.09)) {
    const edge = Math.ceil(s / 2);
    const step = Math.max(2, Math.round(s * .065));
    for (let y = edge; y <= height - edge; y += step) {
      for (let x = edge; x <= width - edge; x += step) {
        const weight = classify(pixels, width, x, y, s);
        if (weight > 0) hits.push({ x, y, s, weight });
      }
    }
  }
  for (const center of hits) {
    let count = 0, sum = 0, total = 0;
    for (const h of hits) {
      if (Math.abs(h.x-center.x) > center.s*.2 || Math.abs(h.y-center.y) > center.s*.2 ||
          Math.abs(h.s-center.s) > center.s*.3) continue;
      sum += h.s * h.weight;
      total += h.weight;
      count++;
    }
    if (count >= 3 && total > Math.max(12, best)) {
      best = total;
      diameter = sum / total / side;
    }
  }
  return diameter;
}

self.onmessage = ({ data }) => {
  if (data.model) {
    classify = unpack(data.model);
    self.postMessage('ready');
  } else {
    self.postMessage(measure(data.pixels, data.width, data.height));
  }
};
