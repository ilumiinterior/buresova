// Floor arrows point down. Compare horizontal bearings across the 0/2π seam.
export function aimedLink(links, { yaw, pitch }) {
  if (Math.abs(pitch) > 1.4) return null;
  let best = null;
  let distance = Math.PI / 6;
  for (const link of links) {
    const delta = link.yaw - yaw;
    const angle = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
    if (angle < distance) {
      best = link;
      distance = angle;
    }
  }
  return best;
}
