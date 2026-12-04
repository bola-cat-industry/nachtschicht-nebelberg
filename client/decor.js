// Builds the generated room furniture (shared/mapData.js DECOR) as one merged
// mesh per floor. One mesh per floor instead of ~150 separate objects keeps the
// number of draw calls low, and floors the player is not on can be hidden.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DECOR } from '../shared/mapData.js';
import { litMaterial } from './materials.js';

const C = {
  wood: 0x5b3a22,
  darkWood: 0x3b2416,
  sheet: 0xd8d2c4,
  metal: 0x8c939a,
  darkMetal: 0x4a4f55,
  green: 0x2f6b2e,
  leaf: 0x3f8f3a,
  soil: 0x3a2616,
  stone: 0x7b7b78,
  red: 0x6b1d1d,
  velvet: 0x5a1b3a,
  white: 0xe8e4da,
  terracotta: 0x9a4f2c,
};

// Each part: [width, height, depth, x, y, z, color, shape]. Coordinates are
// local to the item: x along the wall, z away from the wall, y up from the floor.
const PARTS = {
  wardrobe: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, C.darkWood], [0.04, 1.4, 0.02, 0, 1.1, k.d / 2 + 0.01, C.wood]],
  bed: (k) => [[k.w, 0.35, k.d, 0, 0.25, 0, C.wood], [k.w - 0.1, 0.15, k.d - 0.2, 0, 0.5, 0.05, C.sheet], [k.w, 0.8, 0.1, 0, 0.6, -k.d / 2, C.darkWood], [0.6, 0.12, 0.4, 0, 0.62, -k.d / 2 + 0.35, C.white]],
  armchair: (k) => [[k.w, 0.45, k.d, 0, 0.23, 0, C.velvet], [k.w, 0.55, 0.18, 0, 0.7, -k.d / 2 + 0.09, C.velvet], [0.14, 0.3, k.d, -k.w / 2 + 0.07, 0.55, 0, C.velvet], [0.14, 0.3, k.d, k.w / 2 - 0.07, 0.55, 0, C.velvet]],
  side_table: (k) => [[k.w, 0.06, k.d, 0, k.h, 0, C.wood], [0.08, k.h, 0.08, 0, k.h / 2, 0, C.darkWood]],
  plant: () => [[0.4, 0.45, 0.4, 0, 0.23, 0, C.terracotta], [0.55, 0.8, 0.55, 0, 0.85, 0, C.leaf, 'cone']],
  hospital_bed: (k) => [[k.w, 0.12, k.d, 0, 0.6, 0, C.metal], [k.w - 0.1, 0.14, k.d - 0.1, 0, 0.73, 0, C.white], [0.06, 0.6, 0.06, -k.w / 2 + 0.05, 0.3, -k.d / 2 + 0.05, C.darkMetal], [0.06, 0.6, 0.06, k.w / 2 - 0.05, 0.3, k.d / 2 - 0.05, C.darkMetal], [k.w, 0.5, 0.05, 0, 0.9, -k.d / 2, C.metal]],
  med_cabinet: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, C.white], [k.w - 0.1, 0.04, 0.02, 0, 1.0, k.d / 2 + 0.01, 0x9a1c1c]],
  crate: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, C.wood], [k.w + 0.02, 0.08, k.d + 0.02, 0, k.h * 0.75, 0, C.darkWood]],
  barrel: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, 0x5a3b1f, 'cylinder'], [k.w + 0.04, 0.06, k.d + 0.04, 0, k.h * 0.8, 0, C.darkMetal, 'cylinder']],
  shelf: (k) => [[k.w, 0.06, k.d, 0, 0.3, 0, C.wood], [k.w, 0.06, k.d, 0, 1.0, 0, C.wood], [k.w, 0.06, k.d, 0, 1.7, 0, C.wood], [0.06, k.h, k.d, -k.w / 2, k.h / 2, 0, C.darkWood], [0.06, k.h, k.d, k.w / 2, k.h / 2, 0, C.darkWood], [0.4, 0.3, 0.3, -0.4, 0.48, 0, C.terracotta], [0.5, 0.25, 0.3, 0.3, 1.16, 0, 0x6a6a5a]],
  steel_shelf: (k) => [[k.w, 0.05, k.d, 0, 0.4, 0, C.metal], [k.w, 0.05, k.d, 0, 1.2, 0, C.metal], [k.w, 0.05, k.d, 0, 1.9, 0, C.metal], [0.05, k.h, 0.05, -k.w / 2, k.h / 2, -k.d / 2, C.darkMetal], [0.05, k.h, 0.05, k.w / 2, k.h / 2, k.d / 2, C.darkMetal], [0.6, 0.35, 0.4, 0.2, 0.6, 0, 0x7a4a3a]],
  counter: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, C.metal], [k.w + 0.04, 0.05, k.d + 0.04, 0, k.h, 0, 0xb5bbc0]],
  trunk: (k) => [[k.w, k.h, k.d, 0, k.h / 2, 0, 0x4a2c18], [k.w + 0.02, 0.06, k.d + 0.02, 0, k.h * 0.7, 0, 0xb08a3a]],
  rocking_horse: () => [[0.25, 0.35, 0.8, 0, 0.55, 0, 0x8a5a2a], [0.2, 0.3, 0.25, 0, 0.82, -0.4, 0x8a5a2a], [0.5, 0.06, 1.0, 0, 0.12, 0, C.darkWood]],
  plant_bed: (k) => [[k.w, 0.35, k.d, 0, 0.18, 0, C.darkWood], [k.w - 0.1, 0.05, k.d - 0.1, 0, 0.36, 0, C.soil], [0.4, 0.5, 0.4, -0.55, 0.6, 0, C.leaf, 'cone'], [0.35, 0.4, 0.35, 0.1, 0.55, 0, C.green, 'cone'], [0.45, 0.55, 0.45, 0.65, 0.62, 0, C.leaf, 'cone']],
  planter: () => [[0.5, 0.5, 0.5, 0, 0.25, 0, C.terracotta], [0.12, 0.6, 0.12, 0, 0.8, 0, C.darkWood], [0.6, 0.5, 0.6, 0, 1.2, 0, C.leaf, 'sphere']],
  potting_table: (k) => [[k.w, 0.06, k.d, 0, k.h, 0, C.wood], [0.06, k.h, 0.06, -k.w / 2 + 0.05, k.h / 2, 0, C.darkWood], [0.06, k.h, 0.06, k.w / 2 - 0.05, k.h / 2, 0, C.darkWood], [0.25, 0.25, 0.25, -0.4, k.h + 0.13, 0, C.terracotta], [0.25, 0.25, 0.25, 0.3, k.h + 0.13, 0, C.terracotta], [0.3, 0.3, 0.3, 0.3, k.h + 0.4, 0, C.leaf, 'sphere']],
  gravestone: (k) => [[k.w, k.h - 0.2, k.d, 0, (k.h - 0.2) / 2, 0, C.stone], [k.w, 0.4, k.d, 0, k.h - 0.2, 0, C.stone, 'cylinder-z'], [0.9, 0.04, 1.6, 0, 0.02, 0.9, C.soil]],
  bench: (k) => [[k.w, 0.06, k.d, 0, 0.45, 0, C.wood], [0.06, 0.45, k.d, -k.w / 2 + 0.1, 0.22, 0, C.darkMetal], [0.06, 0.45, k.d, k.w / 2 - 0.1, 0.22, 0, C.darkMetal]],
};

function partGeometry([w, h, d, , , , , shape]) {
  if (shape === 'cone') return new THREE.ConeGeometry(w / 2, h, 6);
  if (shape === 'sphere') return new THREE.SphereGeometry(w / 2, 6, 5);
  if (shape === 'cylinder') return new THREE.CylinderGeometry(w / 2, w / 2, h, 8);
  if (shape === 'cylinder-z') {
    const g = new THREE.CylinderGeometry(w / 2, w / 2, d, 8, 1, false, 0, Math.PI);
    g.rotateX(Math.PI / 2);
    g.rotateZ(Math.PI / 2);
    return g;
  }
  return new THREE.BoxGeometry(w, h, d);
}

const tmpColor = new THREE.Color();
const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export function buildDecorMeshes(scene) {
  const perFloor = new Map();
  for (const item of DECOR) {
    const k = { w: Math.max(item.x2 - item.x1, item.z2 - item.z1), d: Math.min(item.x2 - item.x1, item.z2 - item.z1), h: item.h };
    // Rotated items: the long side is along the wall.
    if (item.kind === 'bed' || item.kind === 'hospital_bed' || item.kind === 'rocking_horse') {
      const alongX = Math.abs(Math.sin(item.rotY)) < 0.5;
      k.w = alongX ? item.x2 - item.x1 : item.z2 - item.z1;
      k.d = alongX ? item.z2 - item.z1 : item.x2 - item.x1;
    }
    const cx = (item.x1 + item.x2) / 2;
    const cz = (item.z1 + item.z2) / 2;
    tmpQuat.setFromAxisAngle(UP, item.rotY);
    for (const part of (PARTS[item.kind] || PARTS.crate)(k)) {
      const g = partGeometry(part);
      g.translate(part[3], part[4], part[5]);
      tmpMatrix.compose(new THREE.Vector3(cx, item.y, cz), tmpQuat, new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(tmpMatrix);
      const geo = g.index ? g.toNonIndexed() : g;
      tmpColor.setHex(part[6]);
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) colors.set([tmpColor.r, tmpColor.g, tmpColor.b], i);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.deleteAttribute('uv');
      if (!perFloor.has(item.floor)) perFloor.set(item.floor, []);
      perFloor.get(item.floor).push(geo);
    }
  }
  const material = litMaterial({ vertexColors: true });
  const meshes = new Map();
  for (const [floor, geos] of perFloor) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, material);
    scene.add(mesh);
    meshes.set(floor, mesh);
  }
  return meshes;
}
