import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function createConcreteTextures(
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  withTacticalLines = false
): PBRTextureSet {
  const size = 256;
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [heightC, heightCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [metalC, metalCtx] = makeCanvas(size);

  albedoCtx.fillStyle = '#585f66';
  albedoCtx.fillRect(0, 0, size, size);
  heightCtx.fillStyle = '#808080';
  heightCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#dcdcdc';
  roughCtx.fillRect(0, 0, size, size);
  metalCtx.fillStyle = '#080808';
  metalCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 3;
    const v = 68 + Math.floor(Math.random() * 48);
    albedoCtx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    albedoCtx.fillRect(x, y, s, s);

    const hv = 100 + Math.floor(Math.random() * 60);
    heightCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    heightCtx.fillRect(x, y, s, s);

    const rv = 190 + Math.floor(Math.random() * 55);
    roughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    roughCtx.fillRect(x, y, s, s);
  }

  // Subtle grime patches
  for (let i = 0; i < 16; i++) {
    const gx = Math.random() * size;
    const gy = Math.random() * size;
    const gr = 12 + Math.random() * 28;
    const grad = albedoCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, 'rgba(22, 26, 30, 0.24)');
    grad.addColorStop(1, 'rgba(22, 26, 30, 0)');
    albedoCtx.fillStyle = grad;
    albedoCtx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  albedoCtx.strokeStyle = 'rgba(22,26,30,0.72)';
  albedoCtx.lineWidth = 3;
  heightCtx.strokeStyle = '#303030';
  heightCtx.lineWidth = 3;
  for (const pos of [0, size / 2]) {
    albedoCtx.beginPath();
    albedoCtx.moveTo(pos, 0);
    albedoCtx.lineTo(pos, size);
    albedoCtx.moveTo(0, pos);
    albedoCtx.lineTo(size, pos);
    albedoCtx.stroke();

    heightCtx.beginPath();
    heightCtx.moveTo(pos, 0);
    heightCtx.lineTo(pos, size);
    heightCtx.moveTo(0, pos);
    heightCtx.lineTo(size, pos);
    heightCtx.stroke();
  }

  if (withTacticalLines) {
    albedoCtx.fillStyle = 'rgba(218, 165, 32, 0.25)';
    albedoCtx.fillRect(0, 6, size, 5);
    albedoCtx.fillStyle = 'rgba(218, 165, 32, 0.14)';
    albedoCtx.fillRect(0, 14, size, 2);
  }

  const normalC = heightToNormalCanvas(heightC, 2.3);

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, true, maxAnisotropy),
    normalMap: finalizeTexture(normalC, repeatX, repeatY, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughC, repeatX, repeatY, false, maxAnisotropy),
    metalnessMap: finalizeTexture(metalC, repeatX, repeatY, false, maxAnisotropy)
  };
}

export function createMetalTextures(
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): PBRTextureSet {
  const size = 256;
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [heightC, heightCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [metalC, metalCtx] = makeCanvas(size);

  albedoCtx.fillStyle = '#36414d';
  albedoCtx.fillRect(0, 0, size, size);
  heightCtx.fillStyle = '#808080';
  heightCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#787878';
  roughCtx.fillRect(0, 0, size, size);
  metalCtx.fillStyle = '#dcdcdc';
  metalCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const shade = 48 + Math.floor(Math.random() * 24);
    albedoCtx.fillStyle = `rgb(${shade},${shade + 8},${shade + 16})`;
    albedoCtx.fillRect(0, y, size, 1);
  }

  // Diamond-plate industrial tread + rivets
  for (let y = 16; y < size; y += 24) {
    for (let x = 16; x < size; x += 24) {
      heightCtx.fillStyle = '#d4d4d4';
      heightCtx.fillRect(x - 4, y - 1, 8, 2);
      heightCtx.fillRect(x - 1, y - 4, 2, 8);
      roughCtx.fillStyle = '#4e4e4e';
      roughCtx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  // Yellow/black industrial caution stripe edge
  for (let x = 0; x < size; x += 24) {
    albedoCtx.fillStyle = 'rgba(224, 170, 32, 0.32)';
    albedoCtx.fillRect(x, 0, 12, 8);
    albedoCtx.fillStyle = 'rgba(18, 20, 24, 0.45)';
    albedoCtx.fillRect(x + 12, 0, 12, 8);
  }

  const normalC = heightToNormalCanvas(heightC, 2.8);

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, true, maxAnisotropy),
    normalMap: finalizeTexture(normalC, repeatX, repeatY, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughC, repeatX, repeatY, false, maxAnisotropy),
    metalnessMap: finalizeTexture(metalC, repeatX, repeatY, false, maxAnisotropy)
  };
}

export function createCorrugatedContainerTextures(
  baseHex: string,
  maxAnisotropy = 4
): PBRTextureSet {
  const size = 256;
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [heightC, heightCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [metalC, metalCtx] = makeCanvas(size);

  albedoCtx.fillStyle = baseHex;
  albedoCtx.fillRect(0, 0, size, size);
  heightCtx.fillStyle = '#7f7f7f';
  heightCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#929292';
  roughCtx.fillRect(0, 0, size, size);
  metalCtx.fillStyle = '#b4b4b4';
  metalCtx.fillRect(0, 0, size, size);

  // Corrugated vertical steel ribs
  for (let x = 0; x < size; x += 16) {
    albedoCtx.fillStyle = 'rgba(0,0,0,0.22)';
    albedoCtx.fillRect(x, 0, 6, size);
    albedoCtx.fillStyle = 'rgba(255,255,255,0.08)';
    albedoCtx.fillRect(x + 6, 0, 4, size);

    heightCtx.fillStyle = '#484848';
    heightCtx.fillRect(x, 0, 6, size);
    heightCtx.fillStyle = '#cbcbcb';
    heightCtx.fillRect(x + 6, 0, 8, size);
  }

  // Structural steel frame + military stencil mark
  albedoCtx.strokeStyle = 'rgba(20,24,28,0.65)';
  albedoCtx.lineWidth = 14;
  albedoCtx.strokeRect(7, 7, size - 14, size - 14);

  albedoCtx.fillStyle = 'rgba(235, 210, 140, 0.55)';
  albedoCtx.font = 'bold 20px monospace';
  albedoCtx.fillText('USMC-09', 26, 48);
  albedoCtx.fillRect(26, 56, 78, 3);

  const normalC = heightToNormalCanvas(heightC, 3.2);

  return {
    map: finalizeTexture(albedoC, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalC, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughC, 1, 1, false, maxAnisotropy),
    metalnessMap: finalizeTexture(metalC, 1, 1, false, maxAnisotropy)
  };
}

export function createCrateTextures(maxAnisotropy = 4): PBRTextureSet {
  const size = 256;
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [heightC, heightCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [metalC, metalCtx] = makeCanvas(size);

  // Military olive-drab & tan supply crate
  albedoCtx.fillStyle = '#535b43';
  albedoCtx.fillRect(0, 0, size, size);
  heightCtx.fillStyle = '#888888';
  heightCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#c8c8c8';
  roughCtx.fillRect(0, 0, size, size);
  metalCtx.fillStyle = '#222222';
  metalCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const y = Math.random() * size;
    albedoCtx.fillStyle = `rgba(28,32,20,${0.09 + Math.random() * 0.14})`;
    albedoCtx.fillRect(0, y, size, 2);
  }

  albedoCtx.strokeStyle = '#262b26';
  albedoCtx.lineWidth = 18;
  albedoCtx.strokeRect(9, 9, size - 18, size - 18);

  heightCtx.strokeStyle = '#d4d4d4';
  heightCtx.lineWidth = 18;
  heightCtx.strokeRect(9, 9, size - 18, size - 18);

  metalCtx.strokeStyle = '#d0d0d0';
  metalCtx.lineWidth = 18;
  metalCtx.strokeRect(9, 9, size - 18, size - 18);

  roughCtx.strokeStyle = '#606060';
  roughCtx.lineWidth = 18;
  roughCtx.strokeRect(9, 9, size - 18, size - 18);

  // Military cross-brace & stencil
  albedoCtx.beginPath();
  albedoCtx.moveTo(18, 18);
  albedoCtx.lineTo(size - 18, size - 18);
  albedoCtx.stroke();

  albedoCtx.fillStyle = 'rgba(235, 200, 95, 0.72)';
  albedoCtx.font = 'bold 18px monospace';
  albedoCtx.fillText('AMMO 5.56', 64, 134);

  const normalC = heightToNormalCanvas(heightC, 2.5);

  return {
    map: finalizeTexture(albedoC, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalC, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughC, 1, 1, false, maxAnisotropy),
    metalnessMap: finalizeTexture(metalC, 1, 1, false, maxAnisotropy)
  };
}

export function createMilitaryCamoTextures(
  variant: 'allied' | 'hostile',
  maxAnisotropy = 4
): PBRTextureSet {
  const size = 256;
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [heightC, heightCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [metalC, metalCtx] = makeCanvas(size);

  const palette =
    variant === 'allied'
      ? ['#47543e', '#323b2c', '#63684c', '#252922'] // Woodland / Tactical Olive Camo
      : ['#36393e', '#5e5344', '#232629', '#706350']; // Spec-Ops Urban / Arid Camo

  albedoCtx.fillStyle = palette[0];
  albedoCtx.fillRect(0, 0, size, size);
  heightCtx.fillStyle = '#808080';
  heightCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#dadada';
  roughCtx.fillRect(0, 0, size, size);
  metalCtx.fillStyle = '#0a0a0a';
  metalCtx.fillRect(0, 0, size, size);

  // Digital pixel camouflage blocks (deterministic pattern)
  let seed = variant === 'allied' ? 1337 : 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const color = palette[Math.floor(rand() * palette.length)];
    const x = Math.floor(rand() * 32) * 8;
    const y = Math.floor(rand() * 32) * 8;
    const w = (1 + Math.floor(rand() * 4)) * 8;
    const h = (1 + Math.floor(rand() * 2)) * 8;
    albedoCtx.fillStyle = color;
    albedoCtx.fillRect(x, y, w, h);
  }

  // Ripstop fabric micro-weave in height/roughness
  heightCtx.fillStyle = '#929292';
  for (let y = 0; y < size; y += 4) {
    heightCtx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 4) {
    heightCtx.fillRect(x, 0, 1, size);
  }

  const normalC = heightToNormalCanvas(heightC, 1.8);

  return {
    map: finalizeTexture(albedoC, 2, 2, true, maxAnisotropy),
    normalMap: finalizeTexture(normalC, 2, 2, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughC, 2, 2, false, maxAnisotropy),
    metalnessMap: finalizeTexture(metalC, 2, 2, false, maxAnisotropy)
  };
}
