import * as THREE from 'three';
import { PLAYER_COLORS } from '../shared/constants.js';

function makeNametagSprite(name, y = 2.08) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(12, 6, 232, 34);
  ctx.fillStyle = '#f5e7c9';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.3, 0.25, 1);
  sprite.position.set(0, y, 0);
  return sprite;
}

// Small rat body shown instead of the human while the rat curse is active.
// It keeps a mouth that moves with the voice, so the rat can still talk.
function buildRat(name) {
  const grp = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x8f8478, emissive: 0x1a1410, roughness: 0.9 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xe8a0a8, roughness: 0.8 });
  const black = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), fur);
  body.scale.set(1, 0.8, 1.6);
  body.position.y = 0.14;
  grp.add(body);

  const head = new THREE.Group();
  head.position.set(0, 0.2, -0.27);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur);
  skull.scale.set(1, 0.9, 1.3);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), pink);
  nose.position.set(0, -0.01, -0.13);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 0.02), black);
  mouth.position.set(0, -0.05, -0.1);
  head.add(skull, nose, mouth);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), pink);
    ear.position.set(side * 0.07, 0.09, 0.0);
    ear.rotation.y = side * 0.4;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), black);
    eye.position.set(side * 0.045, 0.03, -0.09);
    head.add(ear, eye);
  }
  grp.add(head);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.45, 6), pink);
  tail.rotation.x = Math.PI / 2 - 0.25;
  tail.position.set(0, 0.1, 0.42);
  grp.add(tail);

  for (const [lx, lz] of [[-0.09, -0.12], [0.09, -0.12], [-0.09, 0.14], [0.09, 0.14]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.05), pink);
    leg.position.set(lx, 0.035, lz);
    grp.add(leg);
  }

  // Invisible, generous hit box so others can aim at the rat with E.
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.7, 1.0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hit.position.y = 0.3;
  hit.userData = { interactKind: 'rat', interactId: null, label: '' };
  grp.add(hit);

  const tag = makeNametagSprite(`${name} (Ratte)`, 0.62);
  grp.add(tag);

  grp.visible = false;
  return { grp, mouth, tail, hit, tag };
}

function buildHatMesh(hatId) {
  const group = new THREE.Group();
  if (hatId === 'cap') {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.25, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e2b45, roughness: 0.8 })
    );
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.03, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x131b2d, roughness: 0.8 })
    );
    brim.position.set(0, -0.05, -0.18);
    group.add(crown, brim);
  } else if (hatId === 'tinfoil') {
    const foil = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.36, 7),
      new THREE.MeshStandardMaterial({ color: 0xcbd5df, metalness: 0.85, roughness: 0.25 })
    );
    foil.position.y = 0.08;
    group.add(foil);
  } else if (hatId === 'cone') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.45, 8),
      new THREE.MeshStandardMaterial({ color: 0xf26722, roughness: 0.6 })
    );
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.04, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xf26722, roughness: 0.6 })
    );
    base.position.y = -0.18;
    cone.position.y = 0.05;
    group.add(cone, base);
  } else if (hatId === 'nurse') {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.18, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 })
    );
    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xc92a2a })
    );
    cross.position.set(0, 0, -0.12);
    group.add(cap, cross);
  } else if (hatId === 'bellhop') {
    const pill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x8f1d22, roughness: 0.65 })
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: 0xd4a938, metalness: 0.5 })
    );
    band.position.y = -0.05;
    group.add(pill, band);
  }
  return group;
}

export function createPlayerAvatar(playerData) {
  const root = new THREE.Group();
  const colObj = PLAYER_COLORS.find((c) => c.id === playerData.color) || PLAYER_COLORS[0];
  const bodyMat = new THREE.MeshStandardMaterial({ color: colObj.hex, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.34), bodyMat);
  torso.position.y = 0.96;
  root.add(torso);

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.22), darkMat);
  leftLeg.position.set(-0.14, 0.3, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.22), darkMat);
  rightLeg.position.set(0.14, 0.3, 0);
  root.add(leftLeg, rightLeg);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.44), skinMat);
  headGroup.add(head);

  // Expressive googly eyes (facing -Z)
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  [-0.1, 0.1].forEach((ex) => {
    const ew = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.03), eyeWhite);
    ew.position.set(ex, 0.05, -0.22);
    const pup = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), pupilMat);
    pup.position.set(ex, 0.05, -0.23);
    headGroup.add(ew, pup);
  });

  // Mic-reactive jaw/mouth
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.05, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x220a0a })
  );
  mouth.position.set(0, -0.1, -0.22);
  headGroup.add(mouth);

  // Hat
  const hatMesh = buildHatMesh(playerData.hat);
  hatMesh.position.set(0, 0.26, 0);
  headGroup.add(hatMesh);

  root.add(headGroup);

  // Held flashlight / item arm
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), bodyMat);
  arm.position.set(0.36, 1.0, -0.14);
  arm.rotation.x = Math.PI * 0.35;
  root.add(arm);

  // Remote player flashlight glow cone (cheap SpotLight)
  const flashSpot = new THREE.SpotLight(0xfff0cc, 2.2, 16, Math.PI / 5, 0.55, 1.5);
  flashSpot.position.set(0.36, 1.12, -0.35);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0.36, 1.0, -5.0);
  root.add(flashSpot, spotTarget);
  flashSpot.target = spotTarget;

  // Nametag
  const nametag = makeNametagSprite(playerData.name);
  root.add(nametag);

  const rat = buildRat(playerData.name);
  rat.hit.userData.interactId = playerData.id;
  root.add(rat.grp);

  root.userData = {
    torso,
    leftLeg,
    rightLeg,
    headGroup,
    mouth,
    flashSpot,
    bodyMat,
    skinMat,
    hatId: playerData.hat,
    colorId: playerData.color,
    walkPhase: 0,
    humanParts: [torso, leftLeg, rightLeg, headGroup, arm, nametag],
    nametag,
    rat,
  };

  return root;
}

const FLASH_DEFAULT = new THREE.Color(0xfff0cc);

// fx: fates on this player from the world state (bighead, disco, duckwalk, hideName).
export function updatePlayerAvatar(avatar, state, dt, fx = {}) {
  avatar.position.lerp(new THREE.Vector3(state.x, state.y, state.z), Math.min(1, dt * 14));
  avatar.rotation.y = state.yaw;

  const ud = avatar.userData;
  const isRat = Boolean(state.isRat);
  for (const part of ud.humanParts) part.visible = !isRat;
  ud.rat.grp.visible = isRat;

  // Size spells (giant / tiny) and crouch squish. Rats keep their own size.
  const size = isRat ? 1 : state.size || 1;
  const k = Math.min(1, dt * 8);
  const targetScaleY = size * (state.crouching && !isRat ? 0.68 : 1.0);
  avatar.scale.x += (size - avatar.scale.x) * k;
  avatar.scale.z += (size - avatar.scale.z) * k;
  avatar.scale.y += (targetScaleY - avatar.scale.y) * Math.min(1, dt * 12);

  // Fates: big head, disco flashlight, waddling, hidden name tags (clone shift).
  const headTarget = fx.bighead ? 2.3 : 1;
  const hs = ud.headGroup.scale.x + (headTarget - ud.headGroup.scale.x) * Math.min(1, dt * 6);
  ud.headGroup.scale.setScalar(hs);
  if (fx.disco) ud.flashSpot.color.setHSL((performance.now() * 0.0004 + ud.walkPhase * 0.01) % 1, 1, 0.6);
  else ud.flashSpot.color.copy(FLASH_DEFAULT);
  const movingNow = Math.hypot(avatar.position.x - state.x, avatar.position.z - state.z) > 0.02;
  avatar.rotation.z = fx.duckwalk ? Math.sin(performance.now() * 0.012) * (movingNow ? 0.28 : 0.12) : 0;
  if (fx.hideName) {
    ud.nametag.visible = false;
    ud.rat.tag.visible = false;
  } else {
    ud.rat.tag.visible = true;
  }

  if (isRat) {
    ud.flashSpot.visible = false;
    ud.rat.mouth.scale.y = 1 + (state.voiceLevel || 0) * 5;
    ud.rat.tail.rotation.z = Math.sin(performance.now() * 0.006) * 0.35;
    if (!state.alive) avatar.position.y += Math.sin(performance.now() * 0.005) * 0.05;
    return;
  }

  // Ghost look
  if (!state.alive) {
    ud.bodyMat.transparent = true;
    ud.bodyMat.opacity = 0.38;
    ud.skinMat.transparent = true;
    ud.skinMat.opacity = 0.38;
    ud.flashSpot.visible = false;
    avatar.position.y += Math.sin(performance.now() * 0.005) * 0.08;
  } else {
    ud.bodyMat.transparent = false;
    ud.bodyMat.opacity = 1;
    ud.skinMat.transparent = false;
    ud.skinMat.opacity = 1;
    ud.flashSpot.visible = Boolean(state.flashlightOn);
  }

  // Mic-reactive mouth animation!
  const openAmt = 1 + (state.voiceLevel || 0) * 3.8;
  ud.mouth.scale.y = openAmt;

  // Head pitch
  ud.headGroup.rotation.x = Math.max(-0.5, Math.min(0.5, state.pitch * 0.5));

  // Walk cycle
  const moving = state.sprinting || Math.hypot(avatar.position.x - state.x, avatar.position.z - state.z) > 0.03;
  if (moving) {
    ud.walkPhase += dt * (state.sprinting ? 14 : 9);
    ud.leftLeg.rotation.x = Math.sin(ud.walkPhase) * 0.5;
    ud.rightLeg.rotation.x = -Math.sin(ud.walkPhase) * 0.5;
  } else {
    ud.leftLeg.rotation.x *= 0.8;
    ud.rightLeg.rotation.x *= 0.8;
  }
}

/**
 * 6 markante Prozedural-3D-Entitäten
 */
export function createEntityMesh(type) {
  const g = new THREE.Group();

  if (type === 'horcher') {
    // Tall eyeless hound-humanoid with giant flared ears & wide jaw
    const mat = new THREE.MeshStandardMaterial({ color: 0x3b2628, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.5, 7), mat);
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mat);
    head.position.y = 1.82;
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 5), mat);
    earL.position.set(-0.34, 2.02, 0);
    earL.rotation.z = 0.6;
    const earR = earL.clone();
    earR.position.x = 0.34;
    earR.rotation.z = -0.6;
    const jaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.16, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x801a1a })
    );
    jaw.position.set(0, 1.72, -0.2);
    g.add(body, head, earL, earR, jaw);
  } else if (type === 'portier') {
    // Tall shadowed bellhop statue with glowing brass buttons & pale mask
    const coat = new THREE.MeshStandardMaterial({ color: 0x16141a, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.36), coat);
    body.position.y = 0.85;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.44, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xd9d2c5 })
    );
    head.position.y = 1.88;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x691818 })
    );
    cap.position.y = 2.18;
    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.06, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xffd275 })
    );
    eyes.position.set(0, 1.9, -0.18);
    g.add(body, head, cap, eyes);
  } else if (type === 'puppe') {
    // Creepy small porcelain doll with oversized grin
    const dress = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.72, 7),
      new THREE.MeshStandardMaterial({ color: 0x5c2345, roughness: 0.7 })
    );
    dress.position.y = 0.42;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xf2e4dc })
    );
    head.position.y = 0.94;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eyeMat);
    e1.position.set(-0.08, 0.98, -0.22);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    g.add(dress, head, e1, e2);
  } else if (type === 'doppelgaenger') {
    // True skinwalker form: tall gaunt pale creature with split black maw
    const skin = new THREE.MeshStandardMaterial({ color: 0x998e86, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.75, 7), skin);
    body.position.y = 0.92;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), skin);
    head.position.y = 1.98;
    const maw = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.34, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x330000 })
    );
    maw.position.set(0, 1.88, -0.18);
    const eMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eMat);
    e1.position.set(-0.1, 2.06, -0.25);
    const e2 = e1.clone();
    e2.position.x = 0.1;
    g.add(body, head, maw, e1, e2);
  } else if (type === 'kreischer') {
    // Hunched rapid runner with glowing red eyes
    const flesh = new THREE.MeshStandardMaterial({ color: 0x6b2828, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 0.45), flesh);
    body.position.y = 0.65;
    body.rotation.x = 0.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flesh);
    head.position.set(0, 1.25, -0.22);
    const eMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), eMat);
    e1.position.set(-0.08, 1.28, -0.44);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    g.add(body, head, e1, e2);
  } else if (type === 'schlaechter') {
    // Hulking boss with glowing chest weak-point & cleaver
    const suit = new THREE.MeshStandardMaterial({ color: 0x2c4234, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.55, 0.56), suit);
    body.position.y = 0.85;
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5500 })
    );
    heart.position.set(0, 1.05, -0.28);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.44, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x8f7e6e })
    );
    head.position.y = 1.88;
    const cleaver = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.95, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.85 })
    );
    cleaver.position.set(0.54, 1.0, -0.3);
    cleaver.rotation.x = 0.5;
    g.add(body, heart, head, cleaver);
  } else if (type === 'daemon') {
    // Tall horned crimson-black demon summoned by Spellbook!
    const skin = new THREE.MeshStandardMaterial({ color: 0x5c0f16, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 1.85, 8), skin);
    body.position.y = 0.95;
    const chest = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff6600 })
    );
    chest.position.set(0, 1.25, -0.24);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.38), skin);
    head.position.y = 2.08;
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x161214, roughness: 0.6 });
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 6), hornMat);
    hornL.position.set(-0.2, 2.42, 0);
    hornL.rotation.z = 0.45;
    const hornR = hornL.clone();
    hornR.position.x = 0.2;
    hornR.rotation.z = -0.45;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffcc22 });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.04), eyeMat);
    e1.position.set(-0.09, 2.12, -0.2);
    const e2 = e1.clone();
    e2.position.x = 0.09;
    g.add(body, chest, head, hornL, hornR, e1, e2);
  } else {
    // Direktor: towering shadow figure with tall top-hat and glowing red monocle
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b0a0e, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 2.0, 8), mat);
    body.position.y = 1.0;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), mat);
    head.position.y = 2.2;
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 8), mat);
    hatBrim.position.y = 2.45;
    const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.5, 8), mat);
    hatTop.position.y = 2.72;
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.06),
      new THREE.MeshBasicMaterial({ color: 0xff1111 })
    );
    eye.position.set(0.11, 2.22, -0.26);
    g.add(body, head, hatBrim, hatTop, eye);
  }

  return g;
}

export function createEntityContainer(type) {
  const container = new THREE.Group();
  const monsterMesh = createEntityMesh(type);
  container.add(monsterMesh);
  container.userData = {
    type,
    monsterMesh,
    disguiseAvatar: null,
    disguiseKey: null,
  };
  return container;
}

export function updateEntityVisual(container, state, dt) {
  container.position.lerp(new THREE.Vector3(state.x, state.y, state.z), Math.min(1, dt * 12));
  container.rotation.y = state.yaw;

  const ud = container.userData;
  const dis = state.disguise;
  const showDisguise = Boolean(dis && !dis.revealed);

  if (showDisguise) {
    const key = `${dis.playerId}:${dis.hat}:${dis.color}`;
    if (ud.disguiseKey !== key) {
      if (ud.disguiseAvatar) container.remove(ud.disguiseAvatar);
      ud.disguiseAvatar = createPlayerAvatar(dis);
      container.add(ud.disguiseAvatar);
      ud.disguiseKey = key;
    }
    ud.monsterMesh.visible = false;
    ud.disguiseAvatar.visible = true;
    const avUd = ud.disguiseAvatar.userData;
    // Animate disguised mouth when playing the eaten friend's voice!
    avUd.mouth.scale.y = state.speaking ? 1 + Math.abs(Math.sin(performance.now() * 0.02)) * 3.5 : 1;
    // Creepy subtle head twitch
    avUd.headGroup.rotation.z = Math.sin(performance.now() * 0.015) > 0.94 ? 0.28 : 0;
  } else {
    if (ud.disguiseAvatar) ud.disguiseAvatar.visible = false;
    ud.monsterMesh.visible = true;
  }
}
