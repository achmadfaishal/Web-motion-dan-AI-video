/* Turns a cut-out photo (transparent background) into a relief that catches light.
   Depth comes from the outline: the further a point is from the edge, the more it bulges,
   plus a rounder head and a nose. The result is 1 unit tall and centred on its box. */
import * as THREE from './vendor/three.min.js';

const CELL = 5;                                         // photo pixels per grid cell
const BULGE = 24;                                       // half thickness of the body, in cells
const HEAD = { x: 405, y: 118, rx: 92, ry: 112, up: 7 }; // in photo pixels, `up` in cells
const NOSE = { x: 398, y: 124, r: 13, up: 4 };

export async function makePerson(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const gw = Math.ceil(W / CELL) + 1, gh = Math.ceil(H / CELL) + 1;

  const c = document.createElement('canvas');
  c.width = gw; c.height = gh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W / CELL, H / CELL);
  const px = g.getImageData(0, 0, gw, gh).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && px[(y * gw + x) * 4 + 3] > 100;

  // Distance to the outline, two sweeps
  const far = new Float32Array(gw * gh);
  const at = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh ? 0 : far[y * gw + x]);
  let x0 = gw, x1 = 0, y0 = gh, y1 = 0;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!solid(x, y)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    far[y * gw + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
    const i = y * gw + x;
    if (far[i]) far[i] = Math.min(far[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }

  // Distance to depth, then smooth
  let depth = far.map((d) => BULGE * Math.sqrt(1 - (1 - Math.min(d, BULGE) / BULGE) ** 2));
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float32Array(depth.length);
    for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
      let s = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += depth[(y + j) * gw + x + i];
      next[y * gw + x] = s / 9;
    }
    depth = next;
  }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const X = x * CELL, Y = y * CELL, i = y * gw + x;
    const h = 1 - ((X - HEAD.x) / HEAD.rx) ** 2 - ((Y - HEAD.y) / HEAD.ry) ** 2;
    if (h > 0) depth[i] += HEAD.up * Math.sqrt(h) * Math.min(1, far[i] / 6);
    depth[i] += NOSE.up * Math.exp(-(((X - NOSE.x) ** 2 + (Y - NOSE.y) ** 2) / (2 * NOSE.r ** 2)));
  }

  // Grid mesh, only where there is a person
  const tall = (y1 - y0) * CELL, cx = ((x0 + x1) / 2) * CELL, cy = ((y0 + y1) / 2) * CELL;
  const ids = new Int32Array(gw * gh).fill(-1), pos = [], uv = [], index = [];
  const near = (x, y) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (solid(x + i, y + j)) return true; return false; };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!near(x, y)) continue;
    ids[y * gw + x] = pos.length / 3;
    pos.push((x * CELL - cx) / tall, (cy - y * CELL) / tall, (depth[y * gw + x] * CELL) / tall);
    uv.push((x * CELL) / W, 1 - (y * CELL) / H);
  }
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    const a = ids[y * gw + x], b = ids[y * gw + x + 1], d = ids[(y + 1) * gw + x], e = ids[(y + 1) * gw + x + 1];
    if (a < 0 || b < 0 || d < 0 || e < 0) continue;
    index.push(a, d, b, b, d, e);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const map = new THREE.Texture(img);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const material = new THREE.MeshLambertMaterial({ map, color: '#6e6e6e', emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.6, envMap: null, reflectivity: 0, alphaToCoverage: true });

  const group = new THREE.Group();
  const body = new THREE.Mesh(geometry, material);
  group.add(body);

  // Simple shape for the pointer to hit
  const target = new THREE.Mesh(new THREE.PlaneGeometry(((x1 - x0) * CELL * 0.72) / tall, 0.98), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.z = 0.03;
  group.add(target);

  return { group, target };
}
