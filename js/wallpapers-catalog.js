// Keys are pixel widths. Select the same key for the background and its cut-out.
function variants(id, suffix = '') {
  const path = `assets/walls/${id}`;
  return {
    1920: `${path}-1920${suffix}.webp`,
    2560: `${path}-2560${suffix}.webp`,
    3840: `${path}-3840${suffix}.webp`,
  };
}

function scene(id, name, category, mood, { depth, animated } = {}) {
  return {
    id, name, category, mood, dark: true,
    files: variants(id),
    thumb: `assets/walls/${id}-thumb.webp`,
    ...(depth && { fg: variants(id, '-fg') }),
    ...(animated && { animated }),
  };
}

export const WALLPAPERS = [
  scene('basalt-atrium', 'Basalt Atrium', 'Architecture', 'monumental', { depth: true }),
  scene('contour-basin', 'Contour Basin', 'Landscape', 'contemplative', { animated: 'grid-drift' }),
  scene('branch-graph', 'Branch Graph', 'Abstract', 'focused'),
  scene('brushed-alloy', 'Brushed Alloy', 'Materials', 'sculptural'),
  scene('meniscus', 'Meniscus', 'Materials', 'fluid'),
  scene('signal-array', 'Signal Array', 'Technology', 'remote', { depth: true }),
  scene('cold-aisle', 'Cold Aisle', 'Technology', 'cinematic'),
  scene('clerestory', 'Clerestory', 'Architecture', 'still'),
  scene('source-trace', 'Source Trace', 'Abstract', 'quiet'),
  scene('harbor-zero', 'Harbor Zero', 'Cityscape', 'nocturnal', { depth: true }),
  scene('blue-hour-field', 'Blue Hour Field', 'Abstract', 'calm', { animated: 'aurora-drift' }),
  scene('orbital-dock', 'Orbital Dock', 'Technology', 'spacious'),
];

export default WALLPAPERS;
