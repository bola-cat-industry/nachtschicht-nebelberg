import * as THREE from 'three';
import {
  PLAYER_EYE_HEIGHT,
  PLAYER_CROUCH_HEIGHT,
  MOVE_SPEED,
  SPRINT_SPEED,
  CROUCH_SPEED,
  GHOST_SPEED,
  HEAVY_SOLO_SPEED,
} from '../shared/constants.js';
import { resolveMovement, getRoomAt, HIDING_SPOTS } from '../shared/mapData.js';

export class PlayerController {
  constructor(camera, scene, soundEngine) {
    this.camera = camera;
    this.sound = soundEngine;
    this.pos = new THREE.Vector3(0, 0, 7);
    this.yaw = Math.PI;
    this.pitch = 0;
    this.keys = new Set();
    this.crouching = false;
    this.flashlightOn = true;
    this.talkingRadio = false;
    this.sensitivity = 0.0022;
    this.headbob = 0;
    this.stepAccum = 0;
    this.locked = false;
    this.recoil = 0;
    this.shakeTime = 0;
    this.currentViewItem = null;
    this.lastHidingSpotId = null;

    // Local player flashlight attached to camera
    this.flashlight = new THREE.SpotLight(0xfff1cf, 3.6, 22, Math.PI / 4.8, 0.48, 1.35);
    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0, 0, -6);
    camera.add(this.flashlight);
    camera.add(this.flashTarget);
    this.flashlight.target = this.flashTarget;

    // Subtle close ambient light
    this.selfGlow = new THREE.PointLight(0x556688, 0.45, 5.5, 1.5);
    camera.add(this.selfGlow);

    // First-person held item / weapon viewmodel
    this.viewmodel = new THREE.Group();
    this.viewmodel.position.set(0.28, -0.24, -0.45);
    camera.add(this.viewmodel);

    this.muzzleFlash = new THREE.PointLight(0xffb844, 0, 6, 1.5);
    this.muzzleFlash.position.set(0.28, -0.18, -0.8);
    camera.add(this.muzzleFlash);

    scene.add(camera);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 3.6;
  }

  reset(x, y, z, yaw = Math.PI) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.pitch = 0;
  }

  triggerRecoil(amount = 0.14, withFlash = true) {
    this.recoil = Math.max(this.recoil, amount);
    if (withFlash) {
      this.muzzleFlash.intensity = 5.0;
    }
  }

  triggerShake(dur = 0.35) {
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  syncViewmodel(itemId) {
    if (this.currentViewItem === itemId) return;
    this.currentViewItem = itemId;
    this.viewmodel.clear();
    if (!itemId) return;

    const metal = new THREE.MeshStandardMaterial({ color: 0x30343b, metalness: 0.7, roughness: 0.35 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.85 });

    if (itemId === 'pistol') {
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.28), metal);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.07), wood);
      grip.position.set(0, -0.07, 0.08);
      grip.rotation.x = 0.22;
      this.viewmodel.add(barrel, grip);
    } else if (itemId === 'shotgun') {
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.56), metal);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.24), wood);
      stock.position.set(0, -0.04, 0.26);
      this.viewmodel.add(barrel, stock);
    } else if (itemId === 'flare_gun') {
      const barrel = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.07, 0.26),
        new THREE.MeshStandardMaterial({ color: 0xcc3322, roughness: 0.6 })
      );
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.07), metal);
      grip.position.set(0, -0.07, 0.08);
      this.viewmodel.add(barrel, grip);
    } else if (itemId === 'taser') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.32),
        new THREE.MeshStandardMaterial({ color: 0xd4a62a })
      );
      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.03, 0.05),
        new THREE.MeshBasicMaterial({ color: 0x66e0ff })
      );
      tip.position.z = -0.17;
      this.viewmodel.add(body, tip);
    } else if (itemId === 'axe') {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.05), wood);
      handle.rotation.x = -0.35;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.18), metal);
      blade.position.set(0, 0.18, -0.12);
      this.viewmodel.add(handle, blade);
    } else if (itemId === 'polaroid') {
      const cam = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.14, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x222226 })
      );
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), metal);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = -0.08;
      this.viewmodel.add(cam, lens);
    } else if (itemId === 'cursed_box' || itemId === 'gas_can' || itemId === 'blood_chalice') {
      const col = itemId === 'gas_can' ? 0xb82222 : itemId === 'blood_chalice' ? 0xd4aa3b : 0x5c2e6e;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.18, 0.16),
        new THREE.MeshStandardMaterial({ color: col, emissive: 0x220808 })
      );
      this.viewmodel.add(box);
    } else if (itemId === 'spellbook_chaos' || itemId === 'spellbook_cursed') {
      const coverCol = itemId === 'spellbook_cursed' ? 0x5c1118 : 0x3b1e5e;
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.03, 0.19),
        new THREE.MeshStandardMaterial({ color: coverCol, roughness: 0.7 })
      );
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(0.21, 0.035, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xefe3c8 })
      );
      pages.position.y = 0.015;
      const rune = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.035),
        new THREE.MeshBasicMaterial({ color: itemId === 'spellbook_cursed' ? 0xff4466 : 0xc266ff })
      );
      rune.position.set(0, 0.07, 0);
      this.viewmodel.add(cover, pages, rune);
      this.viewmodel.rotation.x = 0.25;
    } else if (itemId === 'ugly_baby') {
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x62734d, roughness: 0.9 })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xd9c2aa, roughness: 0.85 })
      );
      head.position.set(0, 0.15, 0);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eyeL.position.set(-0.04, 0.17, 0.075);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eyeR.position.set(0.035, 0.14, 0.08);
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.02), new THREE.MeshBasicMaterial({ color: 0xf7f2d0 }));
      tooth.position.set(-0.015, 0.09, 0.085);
      this.viewmodel.add(cloth, head, eyeL, eyeR, tooth);
    } else {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.24, 8), metal);
      cyl.rotation.x = Math.PI / 2;
      this.viewmodel.add(cyl);
    }
  }

  onMouseMove(dx, dy, localState = null) {
    this.yaw -= dx * this.sensitivity;
    this.pitch = Math.max(-1.38, Math.min(1.38, this.pitch - dy * this.sensitivity));
    if (localState?.hidingSpotId) {
      const hs = HIDING_SPOTS.find((h) => h.id === localState.hidingSpotId);
      if (hs) {
        let diff = this.yaw - hs.peekYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        diff = Math.max(-0.55, Math.min(0.55, diff));
        this.yaw = hs.peekYaw + diff;
      }
    }
  }

  getMoveInput() {
    let f = 0;
    let r = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) f += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) f -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) r += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) r -= 1;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const crouch = this.keys.has('ControlLeft') || this.keys.has('KeyC');
    this.crouching = crouch;
    return { f, r, sprint, crouch };
  }

  getAimRay() {
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    return {
      ox: this.camera.position.x,
      oy: this.camera.position.y,
      oz: this.camera.position.z,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
    };
  }

  update(dt, localState, doorsState, isBlockedUi) {
    if (!localState) return { f: 0, r: 0, sprint: false, crouch: false };

    const activeSlot = localState.slots?.[localState.activeSlot];
    this.syncViewmodel(localState.alive && !localState.hidingSpotId ? activeSlot?.itemId || null : null);
    this.viewmodel.visible = localState.alive && !localState.hidingSpotId && !localState.isRat;

    // Decay recoil & muzzle flash
    this.recoil = Math.max(0, this.recoil - dt * 1.4);
    this.muzzleFlash.intensity = Math.max(0, this.muzzleFlash.intensity - dt * 48);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    // If hiding inside locker/wardrobe/bed, snap smoothly inside spot & align peek orientation on entry
    if (localState.hidingSpotId) {
      if (this.lastHidingSpotId !== localState.hidingSpotId) {
        const hs = HIDING_SPOTS.find((h) => h.id === localState.hidingSpotId);
        if (hs) {
          this.yaw = hs.peekYaw;
          this.pitch = 0;
        }
        this.lastHidingSpotId = localState.hidingSpotId;
      }
      this.pos.set(localState.x, localState.y, localState.z);
      this.camera.position.set(this.pos.x, this.pos.y + 1.45, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.flashlight.intensity = 0;
      return { f: 0, r: 0, sprint: false, crouch: false };
    }
    this.lastHidingSpotId = null;

    const serverPos = new THREE.Vector3(localState.x, localState.y, localState.z);
    if (this.pos.distanceTo(serverPos) > 1.8) {
      this.pos.copy(serverPos);
    } else {
      this.pos.lerp(serverPos, Math.min(1, dt * 6));
    }

    const rawInp = isBlockedUi ? { f: 0, r: 0, sprint: false, crouch: false } : this.getMoveInput();
    const inverted = (localState.invertSec || 0) > 0;
    const inp = inverted ? { ...rawInp, f: -rawInp.f, r: -rawInp.r } : rawInp;
    const moving = Math.abs(inp.f) > 0.05 || Math.abs(inp.r) > 0.05;
    if (moving) {
      let spd = MOVE_SPEED;
      if (!localState.alive) spd = GHOST_SPEED;
      else if (localState.carryingHeavyId) spd = HEAVY_SOLO_SPEED;
      else if (inp.crouch) spd = CROUCH_SPEED;
      else if (inp.sprint && localState.stamina > 5) spd = SPRINT_SPEED;
      if ((localState.slowSec || 0) > 0) spd *= 0.52;
      if (localState.speedBoost) spd *= 1.65;
      if (localState.isRat && localState.alive) spd *= 1.2;

      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dirX = -sin * inp.f + cos * inp.r;
      const dirZ = -cos * inp.f - sin * inp.r;
      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = this.pos.x + (dirX / len) * spd * dt;
      const nz = this.pos.z + (dirZ / len) * spd * dt;

      const res = resolveMovement(
        this.pos.x,
        this.pos.y,
        this.pos.z,
        nx,
        nz,
        localState.alive ? doorsState : {},
        localState.alive ? 0.36 : 0.25
      );
      this.pos.set(res.x, res.y, res.z);

      this.headbob += dt * (inp.sprint ? 14 : 9);
      this.stepAccum += dt * spd;
      if (localState.alive && this.stepAccum > 2.2) {
        this.stepAccum = 0;
        const rm = getRoomAt(this.pos.x, this.pos.y, this.pos.z);
        this.sound.playFootstep(rm ? rm.surface : 'wood', inp.sprint);
      }
    } else {
      this.headbob *= 0.85;
    }

    // Rats look at the world from just above the floor, giants from up high.
    const eyeH = localState.isRat
      ? 0.24
      : (inp.crouch ? PLAYER_CROUCH_HEIGHT : PLAYER_EYE_HEIGHT) * Math.min(1.4, localState.size || 1);
    const bobY = moving && localState.alive ? Math.sin(this.headbob) * 0.045 : 0;
    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.08 : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.08 : 0;

    this.camera.position.set(this.pos.x + shakeX, this.pos.y + eyeH + bobY + shakeY, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch + this.recoil * 0.18;

    // Viewmodel sway + recoil kickback
    this.viewmodel.position.set(
      0.28 + Math.cos(this.headbob * 0.5) * 0.012,
      -0.24 + Math.sin(this.headbob) * 0.014,
      -0.45 + this.recoil * 0.28
    );
    this.viewmodel.rotation.x = this.recoil * 0.9;

    const isTurbo = activeSlot?.itemId === 'turbo_lamp';
    const hasLightBattery =
      !activeSlot ||
      (activeSlot.itemId !== 'flashlight' && activeSlot.itemId !== 'turbo_lamp') ||
      activeSlot.battery > 0;

    if (!localState.alive) {
      this.flashlight.intensity = 0;
      this.selfGlow.color.setHex(0x66ccee);
      this.selfGlow.intensity = 1.4;
      this.selfGlow.distance = 12;
    } else {
      this.selfGlow.color.setHex(0x556688);
      this.selfGlow.intensity = 0.45;
      this.selfGlow.distance = 5.5;
      const flicker = activeSlot && activeSlot.battery < 18 && Math.random() < 0.08 ? 0.2 : 1.0;
      this.flashlight.intensity =
        this.flashlightOn && hasLightBattery ? (isTurbo ? 5.6 : 3.6) * flicker : 0;
      this.flashlight.distance = isTurbo ? 30 : 22;
    }

    return rawInp;
  }

  raycastInteractable(interactables) {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const hits = this.raycaster.intersectObjects(interactables, true);
    for (const h of hits) {
      let obj = h.object;
      while (obj) {
        if (obj.visible === false) break;
        if (obj.userData && obj.userData.interactKind) {
          return obj.userData;
        }
        obj = obj.parent;
      }
    }
    return null;
  }
}
