import * as THREE from 'three';

// Lit material for the whole game. Lambert lighting is much cheaper per pixel
// than the physically based MeshStandardMaterial and fits the PS1 look.
// roughness and metalness are accepted (old call sites pass them) and ignored.
export function litMaterial({ roughness, metalness, ...opts } = {}) {
  return new THREE.MeshLambertMaterial(opts);
}
