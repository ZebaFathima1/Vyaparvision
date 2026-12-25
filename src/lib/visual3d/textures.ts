import * as THREE from 'three';

/**
 * Generates a subtle architectural emerald-tinted floor grid texture.
 */
export function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base deep emerald-slate surface
  ctx.fillStyle = '#072721';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural sub-grid
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
  ctx.lineWidth = 1;
  const subStep = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * subStep;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Major perimeter hairline
  ctx.strokeStyle = 'rgba(216, 246, 155, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  // Tiny brass corner crosshairs
  ctx.fillStyle = 'rgba(201, 164, 92, 0.35)';
  ctx.fillRect(0, 0, 10, 2);
  ctx.fillRect(0, 0, 2, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow texture placed flush beneath the stage plinth.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a linear-space brushed metal roughness map for brass collars & inlays.
 */
export function createBrushedRoughnessTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, w, h);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < h; y++) {
    const shade = 44 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  // Linear space for roughness data maps
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp angled floor label plate texture (e.g. "Jan '26", "Jul '26").
 */
export function createLabelPlateTexture(
  text: string,
  accentHex: string,
  maxAnisotropy: number,
  highlight = false
): THREE.CanvasTexture {
  const w = 256;
  const h = 88;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Clean chamfered dark badge plate
  ctx.fillStyle = highlight ? '#0E4D40' : '#082E26';
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 14);
  ctx.fill();

  ctx.strokeStyle = highlight ? accentHex : 'rgba(216, 246, 155, 0.25)';
  ctx.lineWidth = highlight ? 4 : 2;
  ctx.stroke();

  // Accent indicator bar along top edge
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(56, 14, w - 112, 6, 3);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 8, w - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp back-rail INR value scale tick plaque (e.g. "₹2.0L", "₹0", "-₹10k").
 */
export function createScaleTagTexture(
  text: string,
  colorHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 224;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(6, 36, 30, 0.88)';
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 12);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = colorHex;
  ctx.font = '700 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1, w - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle brass-inscribed front title plaque mounted on the plinth bevel.
 */
export function createFrontPlaqueTexture(
  title: string,
  subtitle: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 768;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#062620';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#C9A45C';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#D8F69B';
  ctx.font = '800 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), w / 2, 36);

  ctx.fillStyle = '#A7C4BB';
  ctx.font = '600 21px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, w / 2, 69);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a legend badge plate for the stage edge showing series swatches.
 */
export function createLegendStripTexture(
  items: Array<{ label: string; color: string }>,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 768;
  const h = 72;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(5, 34, 28, 0.90)';
  ctx.beginPath();
  ctx.roundRect(4, 6, w - 8, h - 12, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 164, 92, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const segW = w / Math.max(1, items.length);
  items.forEach((it, idx) => {
    const cx = segW * idx + segW * 0.5;
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.roundRect(cx - 88, h / 2 - 9, 18, 18, 4);
    ctx.fill();

    ctx.fillStyle = '#ECFDF5';
    ctx.font = '700 22px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.label, cx - 60, h / 2 + 1);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
