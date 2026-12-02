import * as THREE from 'three';

// Lit material for the whole game. Lambert lighting is much cheaper per pixel
// than the physically based MeshStandardMaterial and fits the PS1 look.
// roughness and metalness are accepted (old call sites pass them) and ignored.
export function litMaterial({ roughness, metalness, ...opts } = {}) {
  return new THREE.MeshLambertMaterial(opts);
}

// Frees the GPU memory of an object that was removed from the scene for good.
// Without this every rebuilt player figure stayed in memory until the tab closed.
export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
  });
}
