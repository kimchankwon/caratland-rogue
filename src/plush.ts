import * as THREE from 'three';
import { GhostMaterial, PlushMaterial } from './shading';

export const POSES = ['idle', 'walk1', 'walk2', 'jump', 'happy', 'sad'] as const;
export type Pose = (typeof POSES)[number];

const CELL = 512;
const GRID = 72;
const STEP = 2;
const FINE = CELL / STEP;
const ROUNDING = 14;
export const PLUSH_HEIGHT = 2.1;

export interface PlushArt {
  image: HTMLImageElement | HTMLCanvasElement;
  texture: THREE.Texture;
  geometries: Record<Pose, THREE.BufferGeometry>;
}

const cache = new Map<string, Promise<PlushArt>>();

function distanceToEdge(solid: Uint8Array, size: number) {
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = solid[i] ? 1e6 : 0;
  const relax = (index: number, other: number, cost: number) => {
    if (field[other] + cost < field[index]) field[index] = field[other] + cost;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
        field[i] = Math.min(field[i], 1);
        continue;
      }
      relax(i, i - 1, 1);
      relax(i, i - size, 1);
      relax(i, i - size - 1, 1.414);
      relax(i, i - size + 1, 1.414);
    }
  for (let y = size - 2; y > 0; y--)
    for (let x = size - 2; x > 0; x--) {
      const i = y * size + x;
      relax(i, i + 1, 1);
      relax(i, i + size, 1);
      relax(i, i + size + 1, 1.414);
      relax(i, i + size - 1, 1.414);
    }
  return field;
}

function inflate(data: Uint8ClampedArray, stride: number, offsetX: number, offsetY: number) {
  const size = GRID + 1;
  const mask = new Uint8Array(FINE * FINE);
  for (let y = 0; y < FINE; y++)
    for (let x = 0; x < FINE; x++) mask[y * FINE + x] = data[((y * STEP + offsetY) * stride + x * STEP + offsetX) * 4 + 3] > 127 ? 1 : 0;
  const fine = distanceToEdge(mask, FINE);
  const field = new Float32Array(size * size);
  const solid = new Uint8Array(size * size);
  for (let gy = 0; gy < size; gy++)
    for (let gx = 0; gx < size; gx++) {
      const px = Math.min(FINE - 2, (gx / GRID) * FINE);
      const py = Math.min(FINE - 2, (gy / GRID) * FINE);
      const x = Math.floor(px);
      const y = Math.floor(py);
      const at = y * FINE + x;
      const top = fine[at] + (fine[at + 1] - fine[at]) * (px - x);
      const bottom = fine[at + FINE] + (fine[at + FINE + 1] - fine[at + FINE]) * (px - x);
      const i = gy * size + gx;
      field[i] = ((top + (bottom - top) * (py - y)) / FINE) * GRID;
      solid[i] = field[i] > 0 ? 1 : 0;
    }
  let depth: Float32Array = new Float32Array(field.length);
  for (let i = 0; i < field.length; i++) {
    const t = Math.min(field[i], ROUNDING) / ROUNDING;
    depth[i] = Math.sin((t * Math.PI) / 2) * 0.16;
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(depth.length);
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        if (solid[i]) next[i] = (depth[i] * 4 + depth[i - 1] + depth[i + 1] + depth[i - size] + depth[i + size]) / 8;
      }
    depth = next;
  }
  const near = new Uint8Array(size * size);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      for (let dy = -1; dy <= 2 && !near[y * size + x]; dy++)
        for (let dx = -1; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < size && ny < size && solid[ny * size + nx]) near[y * size + x] = 1;
        }
    }
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const atlasW = CELL * 3;
  const atlasH = CELL * 2;
  for (const side of [1, -1]) {
    const start = positions.length / 3;
    for (let gy = 0; gy < size; gy++)
      for (let gx = 0; gx < size; gx++) {
        positions.push(
          (gx / GRID - 0.5) * PLUSH_HEIGHT,
          (1 - gy / GRID) * PLUSH_HEIGHT - 0.03,
          depth[gy * size + gx] * side,
        );
        uvs.push((offsetX + (gx / GRID) * CELL) / atlasW, 1 - (offsetY + (gy / GRID) * CELL) / atlasH);
      }
    for (let gy = 0; gy < GRID; gy++)
      for (let gx = 0; gx < GRID; gx++) {
        const a = gy * size + gx;
        if (!near[a]) continue;
        const v = start + a;
        if (side === 1) indices.push(v, v + size, v + 1, v + 1, v + size, v + size + 1);
        else indices.push(v, v + 1, v + size, v + 1, v + size + 1, v + size);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const TRIES = 3;
const PATIENCE = 15000;

async function fetchImage(name: string) {
  const image = new Image();
  image.src = `${import.meta.env.BASE_URL}chars/${name}.webp`;
  let timer = 0;
  const late = new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error(`${name} took too long`)), PATIENCE); });
  await Promise.race([image.decode(), late]).finally(() => clearTimeout(timer));
  return image;
}

/** A plain cushion in every pose, for a character whose picture won't load. */
function standIn() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * 3;
  canvas.height = CELL * 2;
  const context = canvas.getContext('2d')!;
  POSES.forEach((pose, index) => {
    const x = (index % 3) * CELL + CELL / 2;
    const y = Math.floor(index / 3) * CELL + CELL / 2;
    context.fillStyle = '#fff6ef';
    context.strokeStyle = '#242b55';
    context.lineWidth = 12;
    context.beginPath();
    context.ellipse(x, y + 40, 150, 170, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = '#242b55';
    for (const side of [-1, 1]) { context.beginPath(); context.arc(x + side * 52, y, 13, 0, Math.PI * 2); context.fill(); }
    context.beginPath();
    context.arc(x, y + (pose === 'sad' ? 62 : 30), 22, pose === 'sad' ? Math.PI * 1.15 : Math.PI * 0.15, pose === 'sad' ? Math.PI * 1.85 : Math.PI * 0.85);
    context.stroke();
  });
  return canvas;
}

/** One missing picture must never stop the game from starting, so this always gives something to draw. */
async function loadImage(name: string): Promise<PlushArt['image']> {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    try {
      return await fetchImage(name);
    } catch (error) {
      console.warn(`Could not load ${name}, try ${attempt} of ${TRIES}`, error);
      if (attempt < TRIES) await new Promise((resolve) => { setTimeout(resolve, 400 * attempt); });
    }
  }
  return standIn();
}

async function build(id: string): Promise<PlushArt> {
  const image = await loadImage(id);
  const canvas = document.createElement('canvas');
  canvas.width = CELL * 3;
  canvas.height = CELL * 2;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const geometries = {} as Record<Pose, THREE.BufferGeometry>;
  POSES.forEach((pose, index) => {
    geometries[pose] = inflate(data, canvas.width, (index % 3) * CELL, Math.floor(index / 3) * CELL);
  });
  const texture = new THREE.Texture(image);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { image, texture, geometries };
}

export function loadPlush(id: string) {
  let pending = cache.get(id);
  if (!pending) {
    pending = build(id);
    pending.catch(() => cache.delete(id));
    cache.set(id, pending);
  }
  return pending;
}

export function drawPortrait(canvas: HTMLCanvasElement, art: PlushArt, pose: Pose = 'idle') {
  const index = POSES.indexOf(pose);
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(art.image, (index % 3) * CELL, Math.floor(index / 3) * CELL, CELL, CELL, 0, 0, canvas.width, canvas.height);
}

export class PlushFigure {
  readonly root = new THREE.Group();
  readonly body: THREE.Mesh<THREE.BufferGeometry, PlushMaterial>;
  readonly material: PlushMaterial;
  pose: Pose = 'idle';

  constructor(readonly art: PlushArt) {
    this.material = new PlushMaterial(art.texture);
    this.body = new THREE.Mesh(art.geometries.idle, this.material);
    this.root.add(this.body);
  }

  setPose(pose: Pose) {
    if (this.pose === pose) return;
    this.pose = pose;
    this.body.geometry = this.art.geometries[pose];
  }

  dispose() {
    this.root.removeFromParent();
    this.material.dispose();
  }
}

export class GhostTrail {
  private ghosts: { mesh: THREE.Mesh<THREE.BufferGeometry, GhostMaterial>; life: number; span: number }[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene, art: PlushArt, count = 8) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(art.geometries.idle, new GhostMaterial(art.texture));
      mesh.visible = false;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      this.ghosts.push({ mesh, life: 0, span: 1 });
    }
  }

  stamp(figure: PlushFigure, color: [number, number, number], span = 0.3) {
    const ghost = this.ghosts[this.cursor++ % this.ghosts.length];
    figure.root.updateWorldMatrix(true, true);
    ghost.mesh.geometry = figure.body.geometry;
    ghost.mesh.matrix.copy(figure.body.matrixWorld);
    ghost.mesh.matrixWorldNeedsUpdate = true;
    ghost.mesh.material.own.uColor.value.set(...color);
    ghost.mesh.material.own.uBend.value = figure.material.own.uBend.value;
    ghost.life = ghost.span = span;
    ghost.mesh.visible = true;
  }

  update(dt: number) {
    for (const ghost of this.ghosts) {
      if (!ghost.mesh.visible) continue;
      ghost.life -= dt;
      ghost.mesh.material.own.uAlpha.value = Math.max(0, ghost.life / ghost.span) * 0.42;
      if (ghost.life <= 0) ghost.mesh.visible = false;
    }
  }

  dispose() {
    for (const ghost of this.ghosts) {
      ghost.mesh.removeFromParent();
      ghost.mesh.material.dispose();
    }
  }
}
