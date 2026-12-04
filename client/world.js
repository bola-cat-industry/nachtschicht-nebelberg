import * as THREE from 'three';
import { disposeObject, litMaterial } from './materials.js';
import {
  ROOMS,
  WALLS,
  DOORWAYS,
  STAIRS,
  FLOOR_CUTOUTS,
  WORLD_TERMINALS,
  CCTV_CAMERAS,
  HIDING_SPOTS,
  LIGHT_SWITCHES,
  SCARE_PROPS,
  getFloorFromY,
  getRoomAt,
  getFloorY,
} from '../shared/mapData.js';
import { FLOOR_HEIGHT, WALL_HEIGHT, ITEMS } from '../shared/constants.js';
import {
  createTexturePack,
  makeSignTexture,
  makePaintingTexture,
  makeFloorMapTexture,
} from './textures.js';
import { createEntityContainer, updateEntityVisual } from './avatars.js';
import { buildDecorMeshes } from './decor.js';

export class WorldScene {
  constructor(scene) {
    this.scene = scene;
    this.tex = createTexturePack();
    this.doorMeshes = new Map(); // doorId -> { pivot, panel, isSecret }
    this.roomLights = []; // { light, roomId, floor, baseIntensity }
    this.interactables = []; // Static raycast targets { mesh, kind, id, label }
    this.dynamicGroup = new THREE.Group();
    this.polaroidWallGroup = new THREE.Group();
    this.propMeshes = new Map();
    this.crateMeshes = new Map();
    this.wallSpellMeshes = new Map();
    this.dropMeshes = new Map();
    this.saltMeshes = new Map();
    this.flareMeshes = new Map();
    // Fixed pool of real point lights. Their number never changes, so three.js
    // never recompiles shaders mid-game (each recompile was a visible hitch).
    this.lightPool = [];
    for (let i = 0; i < ROOM_LIGHT_POOL; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 1.4);
      this.scene.add(l);
      this.lightPool.push(l);
    }
    this.oilMeshes = new Map();
    this.projectileMeshes = new Map();
    this.furnaceFires = new Map();
    this.petMeshes = new Map();
    this.trapMeshes = new Map();
    this.civilianMeshes = new Map();
    this.entityMeshes = new Map();
    this.tracers = [];
    this.cctvMarkers = [];
    this.polaroidCount = 0;
    this.exitDoorMesh = null;
    this.exitDoorLight = null;

    this.scene.add(this.dynamicGroup);
    this.scene.add(this.polaroidWallGroup);
    this.buildArchitecture();
    this.buildDecorAndTerminals();
    this.decorMeshes = buildDecorMeshes(this.scene);
    this.buildSky();
  }

  // Night sky for the balcony and terrace: a dome of stars and a moon that
  // follows the camera. Indoors, walls and ceilings hide it on their own.
  buildSky() {
    const sky = new THREE.Group();
    const pts = [];
    for (let i = 0; i < 500; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * 0.45 * Math.PI;
      pts.push(Math.cos(u) * Math.sin(v) * 55, Math.cos(v) * 55, Math.sin(u) * Math.sin(v) * 55);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    sky.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 0.22, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf3edd2, fog: false }));
    moon.position.set(-32, 34, 14);
    sky.add(moon);
    sky.renderOrder = -1;
    this.scene.add(sky);
    this.sky = sky;
  }

  // One group per floor for walls, floors, ceilings and doors, so floors the
  // player cannot see are not drawn at all.
  floorLayer(floor) {
    if (!this.floorLayers) this.floorLayers = new Map();
    let g = this.floorLayers.get(floor);
    if (!g) {
      g = new THREE.Group();
      this.scene.add(g);
      this.floorLayers.set(floor, g);
    }
    return g;
  }

  buildArchitecture() {
    // 1. Rooms: Floors & Ceilings (splitting floor slabs around stair cutouts on floors 1 & 2)
    for (const r of ROOMS) {
      const yFloor = getFloorY(r.floor);
      const yCeil = yFloor + WALL_HEIGHT;
      const w = r.x2 - r.x1;
      const d = r.z2 - r.z1;
      const cx = (r.x1 + r.x2) * 0.5;
      const cz = (r.z1 + r.z2) * 0.5;

      const floorMat = litMaterial({
        map: this.tex[`floor_${r.surface}`] || this.tex.floor_wood,
        roughness: r.surface === 'water' ? 0.25 : 0.88,
      });

      const cutouts = FLOOR_CUTOUTS.filter(
        (c) => c.floor === r.floor && c.x1 >= r.x1 - 0.1 && c.x2 <= r.x2 + 0.1 && c.z1 >= r.z1 - 0.1 && c.z2 <= r.z2 + 0.1
      );

      if (cutouts.length === 0) {
        const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.set(cx, yFloor, cz);
        this.floorLayer(r.floor).add(floorMesh);
      } else {
        // Subdivide stair hall floor safely around the stair cutout hole
        const c = cutouts[0];
        const rects = [
          [r.x1, r.z1, c.x1, r.z2],
          [c.x2, r.z1, r.x2, r.z2],
          [c.x1, r.z1, c.x2, c.z1],
          [c.x1, c.z2, c.x2, r.z2],
        ];
        for (const [rx1, rz1, rx2, rz2] of rects) {
          if (rx2 - rx1 < 0.05 || rz2 - rz1 < 0.05) continue;
          const sub = new THREE.Mesh(new THREE.PlaneGeometry(rx2 - rx1, rz2 - rz1), floorMat);
          sub.rotation.x = -Math.PI / 2;
          sub.position.set((rx1 + rx2) * 0.5, yFloor, (rz1 + rz2) * 0.5);
          this.floorLayer(r.floor).add(sub);
        }
      }

      // Ceiling (skip cutout above stairs on floor 0 & 1). Outdoor areas have none.
      const ceilMat = litMaterial({ map: this.tex.ceiling, roughness: 0.95 });
      const upperCutouts = FLOOR_CUTOUTS.filter(
        (c) => c.floor === r.floor + 1 && c.x1 >= r.x1 - 0.1 && c.x2 <= r.x2 + 0.1
      );
      if (r.theme === 'outdoor') {
        // open sky
      } else if (upperCutouts.length === 0) {
        const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
        ceilMesh.rotation.x = Math.PI / 2;
        ceilMesh.position.set(cx, yCeil, cz);
        this.floorLayer(r.floor).add(ceilMesh);
      } else {
        const c = upperCutouts[0];
        const rects = [
          [r.x1, r.z1, c.x1, r.z2],
          [c.x2, r.z1, r.x2, r.z2],
          [c.x1, r.z1, c.x2, c.z1],
          [c.x1, c.z2, c.x2, r.z2],
        ];
        for (const [rx1, rz1, rx2, rz2] of rects) {
          if (rx2 - rx1 < 0.05 || rz2 - rz1 < 0.05) continue;
          const sub = new THREE.Mesh(new THREE.PlaneGeometry(rx2 - rx1, rz2 - rz1), ceilMat);
          sub.rotation.x = Math.PI / 2;
          sub.position.set((rx1 + rx2) * 0.5, yCeil, (rz1 + rz2) * 0.5);
          this.floorLayer(r.floor).add(sub);
        }
      }

      // Room light source. No THREE light per room: the light pool below
      // renders only the nearest few (34 real lights made every pixel slow).
      const light = { position: new THREE.Vector3(cx, yFloor + 3.4, cz), color: new THREE.Color(r.lightColor), intensity: r.lightIntensity };
      this.roomLights.push({
        light,
        roomId: r.id,
        floor: r.floor,
        baseIntensity: r.lightIntensity,
        flickerPhase: Math.random() * 100,
      });

      // Ceiling bulb mesh
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.12, 0.35),
        new THREE.MeshBasicMaterial({ color: r.lightColor })
      );
      bulb.position.set(cx, yCeil - 0.08, cz);
      this.floorLayer(r.floor).add(bulb);
    }

    // 2. Walls
    const wallMats = {};
    const getWallMat = (theme) => {
      if (!wallMats[theme]) {
        wallMats[theme] = litMaterial({
          map: this.tex[`wall_${theme}`] || this.tex.wall_hotel,
          roughness: 0.9,
        });
      }
      return wallMats[theme];
    };

    const railMat = litMaterial({ color: 0x2c2a2e });
    for (const w of WALLS) {
      const lenX = w.x2 - w.x1;
      const lenZ = w.z2 - w.z1;
      // Outdoor edges are a waist-high railing (the collision stays a full wall).
      const h = w.isHeader ? 1.55 : w.railing ? 1.1 : WALL_HEIGHT;
      const yPos = getFloorY(w.floor) + (w.isHeader ? WALL_HEIGHT - h * 0.5 : h * 0.5);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(lenX, h, lenZ), w.railing ? railMat : getWallMat(w.theme));
      mesh.position.set((w.x1 + w.x2) * 0.5, yPos, (w.z1 + w.z2) * 0.5);
      this.floorLayer(w.floor).add(mesh);
    }

    // 3. Stairs
    const stepMat = litMaterial({ map: this.tex.floor_wood, roughness: 0.85 });
    for (const st of STAIRS) {
      const n = st.steps;
      const totalDx = st.x2 - st.x1;
      const stepW = totalDx / n;
      const stepD = st.z2 - st.z1;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const y = st.yAtMin + t * (st.yAtMax - st.yAtMin);
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stepW + 0.04, 0.32, stepD), stepMat);
        stepMesh.position.set(st.x1 + (i + 0.5) * stepW, y - 0.14, (st.z1 + st.z2) * 0.5);
        this.scene.add(stepMesh);
      }
    }

    // 4. Interactive Doors + German Door Plaques
    const doorMat = litMaterial({ map: this.tex.door, roughness: 0.78 });
    const secretMat = litMaterial({ map: this.tex.wall_hotel, roughness: 0.85 });
    const breachCanvas = document.createElement('canvas');
    breachCanvas.width = 128;
    breachCanvas.height = 128;
    const bctx = breachCanvas.getContext('2d');
    bctx.fillStyle = '#3d2420';
    bctx.fillRect(0, 0, 128, 128);
    bctx.fillStyle = '#5c3129';
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * 16;
      for (let col = -16; col < 128; col += 32) {
        bctx.fillRect(col + off + 2, row * 16 + 2, 28, 12);
      }
    }
    bctx.strokeStyle = '#140c0a';
    bctx.lineWidth = 4;
    bctx.beginPath();
    bctx.moveTo(22, 8);
    bctx.lineTo(54, 48);
    bctx.lineTo(38, 86);
    bctx.lineTo(74, 122);
    bctx.moveTo(96, 20);
    bctx.lineTo(68, 64);
    bctx.stroke();
    bctx.fillStyle = '#4a2e16';
    bctx.fillRect(8, 34, 112, 12);
    bctx.fillRect(8, 82, 112, 12);
    const breachTex = new THREE.CanvasTexture(breachCanvas);
    breachTex.colorSpace = THREE.SRGBColorSpace;
    const breachMat = litMaterial({ map: breachTex, roughness: 0.92 });

    const secretRoomIds = new Set(['secret_passage', 'secret_crypt', 'secret_study']);

    for (const d of DOORWAYS) {
      if (d.type === 'open') continue;
      const ra = ROOM_MAP_LOOKUP[d.a];
      const rb = ROOM_MAP_LOOKUP[d.b];
      if (!ra) continue;
      const floorY = getFloorY(ra.floor);
      const doorH = 2.45;

      const pivot = new THREE.Group();
      if (d.axis === 'x') {
        pivot.position.set(d.pos, floorY, d.center - d.width * 0.5);
      } else {
        pivot.position.set(d.center - d.width * 0.5, floorY, d.pos);
      }

      const panelGeo =
        d.axis === 'x'
          ? new THREE.BoxGeometry(0.12, doorH, d.width)
          : new THREE.BoxGeometry(d.width, doorH, 0.12);
      const panelMat =
        d.type === 'secret' ? secretMat : d.type === 'breachable' ? breachMat : doorMat;
      const panel = new THREE.Mesh(panelGeo, panelMat);
      if (d.axis === 'x') {
        panel.position.set(0, doorH * 0.5, d.width * 0.5);
      } else {
        panel.position.set(d.width * 0.5, doorH * 0.5, 0);
      }
      const doorLabel =
        d.type === 'secret'
          ? 'Verdächtige Wand (E)'
          : d.type === 'breachable'
          ? 'Brüchige Ziegelwand (E)'
          : rb && secretRoomIds.has(rb.id)
          ? 'Schwere Stahltür (E)'
          : `${rb ? rb.sign : 'Tür'} (E)`;
      panel.userData = {
        interactKind: 'door',
        interactId: d.id,
        label: doorLabel,
      };
      pivot.add(panel);
      this.floorLayer(ra.floor).add(pivot);
      // Barricade planks, shown while the server says the door is barricaded.
      const planks = new THREE.Group();
      const plankMat = litMaterial({ color: 0x6b4a2a });
      for (const [h, tilt] of [[0.7, 0.25], [1.4, -0.2], [2.0, 0.15]]) {
        const plank = new THREE.Mesh(
          d.axis === 'x' ? new THREE.BoxGeometry(0.08, 0.22, d.width + 0.5) : new THREE.BoxGeometry(d.width + 0.5, 0.22, 0.08),
          plankMat
        );
        plank.position.set(d.axis === 'x' ? d.pos : d.center, floorY + h, d.axis === 'x' ? d.center : d.pos);
        if (d.axis === 'x') plank.rotation.x = tilt;
        else plank.rotation.z = tilt;
        plank.userData = { interactKind: 'door', interactId: d.id, label: 'E: Barrikade einschlagen' };
        planks.add(plank);
      }
      planks.visible = false;
      this.floorLayer(ra.floor).add(planks);
      this.doorMeshes.set(d.id, { pivot, panel, axis: d.axis, targetAngle: 0, planks, baseLabel: doorLabel });
      this.interactables.push(panel);

      // Sign plaque above normal doors (keep secret areas hidden!)
      if (rb && d.type !== 'secret' && d.type !== 'breachable' && !secretRoomIds.has(rb.id)) {
        const signTex = makeSignTexture(rb.sign);
        const signMat = new THREE.MeshBasicMaterial({ map: signTex });
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 0.06), signMat);
        if (d.axis === 'x') {
          sign.rotation.y = Math.PI / 2;
          sign.position.set(d.pos, floorY + 2.78, d.center);
        } else {
          sign.position.set(d.center, floorY + 2.78, d.pos);
        }
        this.floorLayer(ra.floor).add(sign);
      }
    }
  }

  buildDecorAndTerminals() {
    const woodMat = litMaterial({ color: 0x452b18, roughness: 0.85 });
    const metalMat = litMaterial({ color: 0x5c6670, metalness: 0.6, roughness: 0.5 });
    const bedMat = litMaterial({ color: 0xc2cbd1, roughness: 0.85 });

    // Realistic Lobby Reception Desk + Banker's Lamp + Key Rack
    const deskGroup = new THREE.Group();
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.35), woodMat);
    deskTop.position.y = 1.0;
    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.94, 1.15), litMaterial({ color: 0x321d10, roughness: 0.9 }));
    deskBody.position.y = 0.47;
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.35, 8), litMaterial({ color: 0xd4a938, metalness: 0.7 }));
    lampBase.position.set(-2.1, 1.24, 0.1);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 8), litMaterial({ color: 0x1b6636, emissive: 0x0c3318 }));
    lampShade.position.set(-2.1, 1.44, 0.1);
    deskGroup.add(deskBody, deskTop, lampBase, lampShade);
    deskGroup.position.set(0, 0, 2.2);
    this.scene.add(deskGroup);

    // Chandeliers in Lobby, Dining, Ballroom
    const brassMat = litMaterial({ color: 0xc99c38, metalness: 0.75, roughness: 0.3 });
    const candleGlow = new THREE.MeshBasicMaterial({ color: 0xffe49c });
    [
      [0, 3.3, 3.0],
      [-23, 3.3, 2.0],
      [-23, 4.5 + 3.3, -2.0],
    ].forEach(([cx, cy, cz]) => {
      const ch = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6), brassMat);
      rod.position.y = 0.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 12), brassMat);
      ring.rotation.x = Math.PI / 2;
      ch.add(rod, ring);
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        const cnd = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), candleGlow);
        cnd.position.set(Math.cos(ang) * 0.75, 0.12, Math.sin(ang) * 0.75);
        ch.add(cnd);
      }
      ch.position.set(cx, cy, cz);
      this.scene.add(ch);
    });

    // Lobby Floor Map on wall
    const mapPoster = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.3),
      new THREE.MeshBasicMaterial({ map: makeFloorMapTexture() })
    );
    mapPoster.position.set(-5.8, 2.1, 11.75);
    mapPoster.rotation.y = Math.PI;
    this.scene.add(mapPoster);

    // Paintings along OG & Lobby
    const paintingSpots = [
      { pos: [-4, 4.5 + 2.1, -5.8], rotY: 0 },
      { pos: [4, 4.5 + 2.1, -5.8], rotY: 0 },
      { pos: [-22, 4.5 + 2.1, 9.8], rotY: Math.PI },
      { pos: [0, 2.2, -17.8], rotY: 0 },
    ];
    paintingSpots.forEach((ps, i) => {
      const pMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.45),
        new THREE.MeshBasicMaterial({ map: makePaintingTexture(i) })
      );
      pMesh.position.set(...ps.pos);
      pMesh.rotation.y = ps.rotY;
      this.scene.add(pMesh);
    });

    // Realistic 4-legged Dining Tables + Chairs + Candelabras
    for (const z of [-1, 5]) {
      const tbl = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 1.85), woodMat);
      top.position.y = 0.82;
      tbl.add(top);
      [[-2.5, -0.75], [2.5, -0.75], [-2.5, 0.75], [2.5, 0.75]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), woodMat);
        leg.position.set(lx, 0.4, lz);
        tbl.add(leg);
      });
      for (let cx = -1.8; cx <= 1.8; cx += 1.2) {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 0.45), woodMat);
        chair.position.set(cx, 0.24, 1.2);
        tbl.add(chair);
      }
      tbl.position.set(-23, 0, z);
      this.scene.add(tbl);
    }

    // Kitchen Steel Counter & Stove
    const stove = new THREE.Group();
    const stBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 1.1), metalMat);
    stBody.position.y = 0.45;
    stove.add(stBody);
    for (let bx = -1.0; bx <= 1.0; bx += 0.7) {
      const burner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.04, 8),
        new THREE.MeshBasicMaterial({ color: 0xff5522 })
      );
      burner.position.set(bx, 0.92, 0);
      stove.add(burner);
    }
    stove.position.set(-25.5, 0, -16.2);
    this.scene.add(stove);

    // Library Multi-Shelf Bookcases with colored books
    const bookColors = [0x8c2323, 0x23528c, 0x266e3d, 0x9c7b27, 0x57266e];
    for (let bx = -13; bx <= 3; bx += 5.2) {
      const shelf = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 0.55), woodMat);
      frame.position.y = 1.25;
      shelf.add(frame);
      for (let r = 0; r < 3; r++) {
        for (let k = -0.9; k <= 0.9; k += 0.28) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.34, 0.3),
            litMaterial({ color: bookColors[Math.abs(Math.round((k + r) * 5)) % bookColors.length] })
          );
          bk.position.set(k, 0.65 + r * 0.65, 0.22);
          shelf.add(bk);
        }
      }
      shelf.position.set(bx, 4.5, -17.3);
      this.scene.add(shelf);
    }

    // Sanatorium detailed hospital beds + OP surgical lamp
    for (const z of [5.5, 9.5]) {
      const bed = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.1), metalMat);
      frame.position.y = 0.45;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 1.0), bedMat);
      mattress.position.y = 0.62;
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.72), litMaterial({ color: 0xeaf0f2 }));
      pillow.position.set(0.75, 0.76, 0);
      bed.add(frame, mattress, pillow);
      bed.position.set(29.5, 0, z);
      this.scene.add(bed);
    }
    const opTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.1), metalMat);
    opTable.position.set(16, 0.45, -12);
    this.scene.add(opTable);

    // World Interactive Terminals
    for (const t of WORLD_TERMINALS) {
      let mesh;
      if (t.kind === 'vending') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 2.2, 0.9),
          litMaterial({ color: 0x1c4a6b, emissive: 0x0a2538 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 1.1, t.pos[2]);
      } else if (t.kind === 'polaroid_wall') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 2.0, 0.12),
          litMaterial({ color: 0x3b2a1a })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 1.8, t.pos[2]);
      } else if (t.kind === 'shift_board') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 1.6, 0.12),
          litMaterial({ color: 0x1a2e22 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 1.8, t.pos[2]);
      } else if (t.kind === 'cctv') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 1.2, 0.9),
          litMaterial({ color: 0x222c26, emissive: 0x104422 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 0.9, t.pos[2]);
      } else if (t.kind === 'piano') {
        mesh = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.3), litMaterial({ color: 0x171414 }));
        body.position.y = 0.48;
        const keys = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.32), litMaterial({ color: 0xf4efe2 }));
        keys.position.set(0, 0.78, 0.65);
        mesh.add(body, keys);
        mesh.position.set(t.pos[0], t.pos[1], t.pos[2]);
      } else if (t.kind === 'crematorium' || t.kind === 'boiler_furnace' || t.kind === 'garden_furnace') {
        mesh = new THREE.Group();
        const iron = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 2.6, 2.2),
          litMaterial({ color: 0x3b2824, roughness: 0.75, metalness: 0.5 })
        );
        iron.position.y = 1.3;
        const fire = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 1.1, 0.2),
          new THREE.MeshBasicMaterial({ color: t.kind === 'crematorium' ? 0x1a1010 : t.kind === 'garden_furnace' ? 0xff7a1a : 0xff5511 })
        );
        fire.position.set(0, 0.9, 1.06);
        if (t.kind === 'garden_furnace') this.furnaceFires.set(t.id, fire);
        const grate = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.1, 1.0),
          litMaterial({ color: 0x222222, metalness: 0.8 })
        );
        grate.position.set(0, 0.35, 1.45);
        mesh.add(iron, fire, grate);
        mesh.position.set(t.pos[0], t.pos[1], t.pos[2]);
      } else if (t.kind === 'exit_door') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(3.0, 2.8, 0.35),
          litMaterial({ color: 0x541b1b, emissive: 0x220404 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 1.4, t.pos[2]);
        this.exitDoorMesh = mesh;
        this.exitDoorLight = new THREE.PointLight(0x22ff66, 0, 14, 1.4);
        this.exitDoorLight.position.set(0, 2.7, 10.5);
        this.scene.add(this.exitDoorLight);
      } else if (t.kind === 'service_bell') {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.18, 0.14, 10),
          litMaterial({ color: 0xe6be53, metalness: 0.8 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 0.15, t.pos[2]);
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 1.4, 0.5),
          litMaterial({ color: 0x3b4954, emissive: 0x112233 })
        );
        mesh.position.set(t.pos[0], t.pos[1] + 0.9, t.pos[2]);
      }
      mesh.userData = {
        interactKind: 'terminal',
        interactId: t.id,
        label: `${t.label} (E)`,
      };
      this.scene.add(mesh);
      this.interactables.push(mesh);
    }

    // Physical CCTV camera models in ceilings
    for (const cam of CCTV_CAMERAS) {
      const cMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.18, 0.38),
        litMaterial({ color: 0x222222 })
      );
      cMesh.position.set(...cam.pos);
      cMesh.lookAt(...cam.lookAt);
      this.scene.add(cMesh);
    }

    // Hiding Spots (Lockers, Wardrobes, Beds)
    const lockerMat = litMaterial({ color: 0x3b4852, metalness: 0.4, roughness: 0.65 });
    const wardMat = litMaterial({ color: 0x3f2616, roughness: 0.85 });
    const hideBedMat = litMaterial({ color: 0xaab5bd, roughness: 0.8 });
    for (const hs of HIDING_SPOTS) {
      const geo =
        hs.kind === 'bed'
          ? new THREE.BoxGeometry(1.9, 0.72, 1.0)
          : new THREE.BoxGeometry(0.95, 2.25, 0.9);
      const mat = hs.kind === 'bed' ? hideBedMat : hs.kind === 'locker' ? lockerMat : wardMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(hs.pos[0], hs.pos[1] + (hs.kind === 'bed' ? 0.36 : 1.12), hs.pos[2]);
      mesh.userData = {
        interactKind: 'hiding_spot',
        interactId: hs.id,
        label: `Verstecken: ${hs.label} (E)`,
      };
      this.scene.add(mesh);
      this.interactables.push(mesh);
    }

    // Wall Light Switches
    const swMat = litMaterial({ color: 0xe6dec8, emissive: 0x332b11 });
    for (const sw of LIGHT_SWITCHES) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), swMat);
      mesh.position.set(...sw.pos);
      mesh.userData = {
        interactKind: 'light_switch',
        interactId: sw.id,
        label: 'Lichtschalter (E)',
      };
      this.scene.add(mesh);
      this.interactables.push(mesh);
    }

    // Haunted Mirrors, Flickering TVs & Emergency Lockdown Buttons
    for (const sp of SCARE_PROPS) {
      let mesh;
      if (sp.kind === 'lockdown_btn') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.32, 0.24),
          litMaterial({ color: 0xaa1111, emissive: 0x550000 })
        );
      } else if (sp.kind === 'mirror') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 1.5, 0.08),
          litMaterial({ color: 0x99aab5, metalness: 0.9, roughness: 0.15 })
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.55, 0.55),
          litMaterial({ color: 0x2a2f33, emissive: 0x334455 })
        );
      }
      mesh.position.set(...sp.pos);
      mesh.userData = {
        interactKind: 'scare_prop',
        interactId: sp.id,
        label: `${sp.label} (E)`,
      };
      this.scene.add(mesh);
      this.interactables.push(mesh);
    }
  }

  addPolaroidToLobbyWall(photo) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 190;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f2ede2';
      ctx.fillRect(0, 0, 160, 190);
      ctx.drawImage(img, 10, 10, 140, 130);
      ctx.fillStyle = '#222';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(photo.caption.slice(0, 20), 10, 162);
      ctx.font = '10px monospace';
      ctx.fillText(`von ${photo.authorName}`, 10, 178);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.55),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      const col = this.polaroidCount % 5;
      const row = Math.floor(this.polaroidCount / 5) % 3;
      mesh.position.set(0.3 + col * 0.56, 2.35 - row * 0.62, -5.32);
      mesh.rotation.z = (Math.random() - 0.5) * 0.15;
      this.polaroidWallGroup.add(mesh);
      this.polaroidCount++;
    };
    img.src = photo.dataUrl;
  }

  syncWorldState(state, playerPos, isCctvMode, dt) {
    // 1. Update door rotations smoothly
    if (state.doors) {
      for (const [did, dState] of Object.entries(state.doors)) {
        const entry = this.doorMeshes.get(did);
        if (!entry) continue;
        const target = dState.open ? Math.PI * 0.48 : 0;
        entry.pivot.rotation.y += (target - entry.pivot.rotation.y) * Math.min(1, dt * 10);
        const barricaded = dState.barricade > 0;
        if (entry.planks.visible !== barricaded) {
          entry.planks.visible = barricaded;
          if (barricaded) this.interactables.push(...entry.planks.children);
          else this.interactables = this.interactables.filter((o) => !entry.planks.children.includes(o));
        }
        const label = barricaded ? `E: Barrikade einschlagen (noch ${dState.barricade})` : entry.baseLabel;
        entry.panel.userData.label = label;
        for (const pl of entry.planks.children) pl.userData.label = label;
      }
    }

    // 2. Optimize lights by current floor, power state, manual light switches, alarm & PINK NIGHTMARE!
    const curFloor = getFloorFromY(playerPos.y);
    const t = performance.now() * 0.004;
    const alarmFlash = state.alarmActive && Math.sin(performance.now() * 0.012) > 0;
    const isPink = Boolean(state.pinkNightmare);
    this.scene.fog.color.setHex(isPink ? 0x3d092b : 0x050608);
    this.scene.background.setHex(isPink ? 0x3d092b : 0x050608);

    if (this.exitDoorMesh && this.exitDoorLight) {
      if (state.exitUnlocked) {
        this.exitDoorMesh.material.color.setHex(0x1f8a44);
        this.exitDoorMesh.material.emissive.setHex(0x16a34a);
        this.exitDoorLight.intensity = 2.6 + Math.sin(t * 2.5) * 1.1;
        this.exitDoorMesh.userData.label = 'AUSGANG OFFEN — FLIEHEN! (E)';
      } else {
        this.exitDoorMesh.material.color.setHex(0x541b1b);
        this.exitDoorMesh.material.emissive.setHex(0x220404);
        this.exitDoorLight.intensity = 0;
        this.exitDoorMesh.userData.label = 'Haupteingang (Not-Verriegelung) (E)';
      }
    }

    for (const rl of this.roomLights) {
      const sameFloor = isCctvMode || Math.abs(rl.floor - curFloor) <= 0;
      const manualOff = state.manualLightsOff && state.manualLightsOff[rl.roomId];
      const powerDown = state.globalBlackout || manualOff || (state.roomPower && (state.roomPower[rl.roomId] || 0) > 0);
      if (!sameFloor) {
        rl.light.intensity = 0;
      } else if (isPink) {
        rl.light.color.setHex(Math.sin(t * 2 + rl.flickerPhase) > 0 ? 0xff4fd8 : 0xff99e6);
        rl.light.intensity = 1.75;
      } else if (alarmFlash) {
        rl.light.color.setHex(0xff2222);
        rl.light.intensity = 1.6;
      } else if (powerDown) {
        rl.light.intensity = 0.03;
      } else {
        const roomDef = ROOM_MAP_LOOKUP[rl.roomId];
        if (roomDef) rl.light.color.setHex(roomDef.lightColor);
        const flick = Math.sin(t + rl.flickerPhase) > 0.96 ? 0.35 : 1.0;
        rl.light.intensity = rl.baseIntensity * flick;
      }
    }

    this.assignLightPool(playerPos, curFloor, isCctvMode, state);
    if (this.sky) this.sky.position.set(playerPos.x, playerPos.y, playerPos.z);
    // Draw only what can be seen: the current floor, plus the floors above and
    // below while standing in a stairwell (you look through the stair opening).
    const here = getRoomAt(playerPos.x, playerPos.y, playerPos.z);
    const inStairs = !here || here.id.startsWith('stair_');
    const showFloor = (floor) => isCctvMode || floor === curFloor || (inStairs && Math.abs(floor - curFloor) === 1);
    for (const [floor, mesh] of this.decorMeshes) mesh.visible = showFloor(floor);
    for (const [floor, group] of this.floorLayers) group.visible = showFloor(floor);

    // 3. Sync Quest Props
    const seenProps = new Set();
    for (const pr of state.props || []) {
      seenProps.add(pr.id);
      let mesh = this.propMeshes.get(pr.id);
      if (!mesh) {
        mesh = this.createPropMesh(pr);
        this.dynamicGroup.add(mesh);
        this.propMeshes.set(pr.id, mesh);
      }
      mesh.position.set(pr.pos.x, pr.pos.y, pr.pos.z);
      mesh.userData = { interactKind: 'prop', interactId: pr.id, label: `${pr.label} (E)` };
      mesh.visible = !pr.cctvOnly || isCctvMode;
      if (pr.kind === 'anomaly_orb' || pr.kind === 'cctv_sigil') {
        mesh.rotation.y += dt * 1.8;
      }
    }
    for (const [pid, mesh] of this.propMeshes.entries()) {
      if (!seenProps.has(pid)) {
        this.dynamicGroup.remove(mesh);
        this.propMeshes.delete(pid);
      }
    }

    // 4. Sync Dropped Items (realistic multi-part 3D silhouettes!)
    const seenDrops = new Set();
    for (const di of state.droppedItems || []) {
      seenDrops.add(di.id);
      let mesh = this.dropMeshes.get(di.id);
      if (!mesh) {
        mesh = this.createDroppedItemMesh(di.itemId);
        this.dynamicGroup.add(mesh);
        this.dropMeshes.set(di.id, mesh);
      }
      mesh.position.set(di.x, di.y + 0.08, di.z);
      mesh.rotation.y += dt * 0.9;
      const itemName = ITEMS[di.itemId]?.name || di.itemId;
      mesh.userData = { interactKind: 'dropped_item', interactId: di.id, label: `Aufheben: ${itemName} (E)` };
    }
    for (const [id, mesh] of this.dropMeshes.entries()) {
      if (!seenDrops.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.dropMeshes.delete(id);
      }
    }

    // 5. Sync Salt Patches
    const seenSalts = new Set();
    for (const sp of state.saltPatches || []) {
      seenSalts.add(sp.id);
      if (!this.saltMeshes.has(sp.id)) {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.72, 0.04, 10),
          new THREE.MeshBasicMaterial({ color: 0xf4f7fa })
        );
        mesh.position.set(sp.x, sp.y, sp.z);
        this.dynamicGroup.add(mesh);
        this.saltMeshes.set(sp.id, mesh);
      }
    }
    for (const [id, mesh] of this.saltMeshes.entries()) {
      if (!seenSalts.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.saltMeshes.delete(id);
      }
    }

    // 6. Sync Supply Crates & Weapon Cabinets
    const seenCrates = new Set();
    for (const cr of state.crates || []) {
      seenCrates.add(cr.id);
      let mesh = this.crateMeshes.get(cr.id);
      if (!mesh) {
        const isCab = cr.kind === 'weapon_cabinet';
        mesh = new THREE.Mesh(
          isCab ? new THREE.BoxGeometry(0.85, 1.5, 0.55) : new THREE.BoxGeometry(0.85, 0.85, 0.85),
          litMaterial({
            color: isCab ? 0x6b1d1d : 0x6e4d2c,
            emissive: isCab ? 0x220404 : 0x000000,
            roughness: 0.75,
          })
        );
        mesh.position.set(cr.pos[0], cr.pos[1] + (isCab ? 0.75 : 0.42), cr.pos[2]);
        mesh.userData = { interactKind: 'crate', interactId: cr.id, label: `Aufbrechen: ${cr.label} (E)` };
        this.dynamicGroup.add(mesh);
        this.crateMeshes.set(cr.id, mesh);
      }
    }
    for (const [id, mesh] of this.crateMeshes.entries()) {
      if (!seenCrates.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.crateMeshes.delete(id);
      }
    }

    // 6b. Wall inscriptions (rare strong spells). Only the code name is shown.
    const seenWalls = new Set();
    for (const w of state.wallSpells || []) {
      seenWalls.add(w.id);
      let mesh = this.wallSpellMeshes.get(w.id);
      if (!mesh) {
        mesh = makeWallInscription(w);
        this.dynamicGroup.add(mesh);
        this.wallSpellMeshes.set(w.id, mesh);
      }
      mesh.material.opacity = 0.72 + Math.sin(performance.now() * 0.0025 + mesh.userData.phase) * 0.22;
    }
    for (const [id, mesh] of this.wallSpellMeshes.entries()) {
      if (!seenWalls.has(id)) {
        this.dynamicGroup.remove(mesh);
        mesh.material.map?.dispose();
        mesh.material.dispose();
        this.wallSpellMeshes.delete(id);
      }
    }

    // 7. Sync Flares & Oil Puddles
    const seenFlares = new Set();
    for (const fl of state.flares || []) {
      seenFlares.add(fl.id);
      if (!this.flareMeshes.has(fl.id)) {
        const grp = new THREE.Group();
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.28, 6),
          new THREE.MeshBasicMaterial({ color: 0xff3333 })
        );
        // Flares glow via the light pool (see assignLightPool), not their own light.
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff5544 }));
        glow.position.y = 0.16;
        grp.add(stick, glow);
        grp.position.set(fl.x, fl.y, fl.z);
        this.dynamicGroup.add(grp);
        this.flareMeshes.set(fl.id, grp);
      }
    }
    for (const [id, grp] of this.flareMeshes.entries()) {
      if (!seenFlares.has(id)) {
        this.dynamicGroup.remove(grp);
        this.flareMeshes.delete(id);
      }
    }

    const seenOil = new Set();
    for (const op of state.oilPuddles || []) {
      seenOil.add(op.id);
      if (!this.oilMeshes.has(op.id)) {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.0, 0.03, 12),
          litMaterial({ color: 0x111216, roughness: 0.15, metalness: 0.6 })
        );
        mesh.position.set(op.x, op.y, op.z);
        this.dynamicGroup.add(mesh);
        this.oilMeshes.set(op.id, mesh);
      }
    }
    for (const [id, mesh] of this.oilMeshes.entries()) {
      if (!seenOil.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.oilMeshes.delete(id);
      }
    }

    // 8. Sync Panicked Hotel Guests (waving arms!)
    const seenCivs = new Set();
    for (const civ of state.civilians || []) {
      seenCivs.add(civ.id);
      let grp = this.civilianMeshes.get(civ.id);
      if (!grp) {
        grp = this.createCivilianMesh(civ);
        this.dynamicGroup.add(grp);
        this.civilianMeshes.set(civ.id, grp);
      }
      grp.position.set(civ.x, civ.y, civ.z);
      grp.rotation.y = civ.yaw;
      const wave = Math.sin(performance.now() * 0.012) * 0.8 + 2.2;
      if (grp.userData.armL) grp.userData.armL.rotation.z = wave;
      if (grp.userData.armR) grp.userData.armR.rotation.z = -wave;
      if (grp.userData.hitBox) {
        grp.userData.hitBox.userData = {
          interactKind: 'civilian',
          interactId: civ.id,
          label: `Retten: ${civ.name} (E) — NICHT SCHIESSEN!`,
        };
      }
    }
    for (const [id, grp] of this.civilianMeshes.entries()) {
      if (!seenCivs.has(id)) {
        this.dynamicGroup.remove(grp);
        this.civilianMeshes.delete(id);
      }
    }

    // 8a0. The dog.
    const seenPets = new Set();
    for (const pet of state.pets || []) {
      seenPets.add(pet.id);
      let mesh = this.petMeshes.get(pet.id);
      if (!mesh) {
        mesh = makeDog(pet);
        this.dynamicGroup.add(mesh);
        this.petMeshes.set(pet.id, mesh);
        mesh.position.set(pet.x, pet.y, pet.z);
      }
      updateDog(mesh, pet, dt);
    }
    for (const [id, mesh] of this.petMeshes.entries()) {
      if (!seenPets.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.petMeshes.delete(id);
      }
    }

    // 8a. Which furnace still burns: the cold one goes dark.
    for (const [id, fire] of this.furnaceFires) fire.material.color.setHex(id === state.activeFurnace ? 0xff7a1a : 0x1a1210);

    // 8a2. Traps. Armed bear traps can be disarmed with E.
    const seenTraps = new Set();
    for (const tr of state.traps || []) {
      seenTraps.add(tr.id);
      let mesh = this.trapMeshes.get(tr.id);
      if (!mesh) {
        mesh = tr.kind === 'bear' ? makeBearTrap() : makeTrapdoor();
        mesh.position.set(tr.x, tr.y + 0.02, tr.z);
        // Every part reports which trap it belongs to when you press E on it.
        mesh.traverse((o) => {
          if (o.userData.interactKind) o.userData.interactId = tr.id;
        });
        this.dynamicGroup.add(mesh);
        this.trapMeshes.set(tr.id, mesh);
      }
      const ud = mesh.userData;
      if (ud.armed !== tr.armed) {
        ud.armed = tr.armed;
        ud.setArmed(tr.armed);
      }
      // Night porter: armed traps glow red (seen through the dark, not through walls).
      if (!ud.glow) {
        ud.glow = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.62, 20),
          new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85, fog: false })
        );
        ud.glow.rotation.x = -Math.PI / 2;
        ud.glow.position.y = 0.04;
        mesh.add(ud.glow);
      }
      ud.glow.visible = Boolean(this.trapGlow && tr.armed);
    }
    for (const [id, mesh] of this.trapMeshes.entries()) {
      if (!seenTraps.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.trapMeshes.delete(id);
      }
    }

    // 8b. Thrown weapons. Moved forward every frame with their velocity, so they
    // fly smoothly between the 20 server updates per second.
    const seenProj = new Set();
    for (const pr of state.projectiles || []) {
      seenProj.add(pr.id);
      let mesh = this.projectileMeshes.get(pr.id);
      if (!mesh) {
        mesh = makeProjectileMesh(pr.kind);
        this.dynamicGroup.add(mesh);
        this.projectileMeshes.set(pr.id, mesh);
      }
      if (mesh.userData.lastState !== pr) {
        mesh.userData.lastState = pr;
        mesh.position.set(pr.x, pr.y, pr.z);
      } else {
        mesh.position.x += pr.vx * dt;
        mesh.position.z += pr.vz * dt;
      }
      mesh.rotation.x += dt * 14;
      mesh.rotation.y = Math.atan2(pr.vx, pr.vz);
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!seenProj.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }

    // 9. Sync Entities (with Doppelgänger friend disguise support!)
    const seenEnts = new Set();
    for (const e of state.entities || []) {
      seenEnts.add(e.id);
      let container = this.entityMeshes.get(e.id);
      if (!container) {
        container = createEntityContainer(e.type);
        this.dynamicGroup.add(container);
        this.entityMeshes.set(e.id, container);
      }
      updateEntityVisual(container, e, dt);
    }
    for (const [id, mesh] of this.entityMeshes.entries()) {
      if (!seenEnts.has(id)) {
        this.dynamicGroup.remove(mesh);
        disposeObject(mesh);
        this.entityMeshes.delete(id);
      }
    }

    // Decay bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].ttl -= dt;
      if (this.tracers[i].ttl <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers.splice(i, 1);
      }
    }
  }

  createCivilianMesh() {
    const grp = new THREE.Group();
    const robeMat = litMaterial({ color: 0xe6d4a8, roughness: 0.85 });
    const skinMat = litMaterial({ color: 0xedc8a8, roughness: 0.8 });
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.85, 0.55),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.y = 0.95;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.34), robeMat);
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
    head.position.y = 1.56;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), robeMat);
    armL.position.set(-0.34, 1.28, 0);
    const armR = armL.clone();
    armR.position.x = 0.34;
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      new THREE.MeshBasicMaterial({ color: 0x55ff99 })
    );
    marker.position.y = 2.08;
    grp.add(hitBox, body, head, armL, armR, marker);
    grp.userData = { hitBox, armL, armR };
    return grp;
  }

  spawnTracer(ox, oy, oz, dx, dy, dz, len = 18, color = 0xffe488) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ox, oy, oz),
      new THREE.Vector3(ox + dx * len, oy + dy * len, oz + dz * len),
    ]);
    const mat = new THREE.LineBasicMaterial({ color });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, ttl: 0.08 });
  }

  createDroppedItemMesh(itemId) {
    const g = new THREE.Group();
    const metal = litMaterial({ color: 0x3a3f47, metalness: 0.75, roughness: 0.35 });
    const wood = litMaterial({ color: 0x633b1e, roughness: 0.85 });

    if (itemId === 'pistol' || itemId === 'flare_gun') {
      const col = itemId === 'flare_gun' ? 0xcc2b2b : 0x3a3f47;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), litMaterial({ color: col, metalness: 0.6 }));
      bar.position.y = 0.08;
      const grp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.09), wood);
      grp.position.set(0, 0.01, 0.1);
      g.add(bar, grp);
    } else if (itemId === 'shotgun') {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 6), metal);
      bar.rotation.x = Math.PI / 2;
      bar.position.y = 0.08;
      const stk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.32), wood);
      stk.position.set(0, 0.04, 0.25);
      g.add(bar, stk);
    } else if (itemId === 'axe') {
      const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), wood);
      hdl.rotation.z = Math.PI / 2;
      hdl.position.y = 0.06;
      const bld = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.2), litMaterial({ color: 0xb82828, metalness: 0.6 }));
      bld.position.set(0.24, 0.06, 0.06);
      g.add(hdl, bld);
    } else if (itemId === 'spellbook_chaos' || itemId === 'spellbook_cursed') {
      const col = itemId === 'spellbook_cursed' ? 0x6b121b : 0x451c78;
      const cov = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.42), litMaterial({ color: col, emissive: 0x240836 }));
      cov.position.y = 0.06;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: itemId === 'spellbook_cursed' ? 0xff4455 : 0xd175ff }));
      orb.position.y = 0.18;
      g.add(cov, orb);
    } else if (itemId === 'medkit') {
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.28), litMaterial({ color: 0xf0f4f5 }));
      bx.position.y = 0.07;
      const cr1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0xd92626 }));
      cr1.position.y = 0.15;
      const cr2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.16), new THREE.MeshBasicMaterial({ color: 0xd92626 }));
      cr2.position.y = 0.15;
      g.add(bx, cr1, cr2);
    } else if (itemId === 'gas_can' || itemId === 'lighter_fuel') {
      const can = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.34, 0.18),
        litMaterial({ color: itemId === 'gas_can' ? 0xc22323 : 0xd68924 })
      );
      can.position.y = 0.17;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6), metal);
      cap.position.set(0.06, 0.36, 0);
      g.add(can, cap);
    } else if (itemId === 'blood_chalice' || itemId === 'cursed_trophy') {
      const gold = litMaterial({ color: 0xe3b84c, metalness: 0.85, roughness: 0.25 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.18, 8), gold);
      stem.position.y = 0.09;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.05, 0.16, 8), gold);
      cup.position.y = 0.24;
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 8), new THREE.MeshBasicMaterial({ color: 0xb80814 }));
      liq.position.y = 0.31;
      g.add(stem, cup, liq);
    } else if (itemId === 'crypt_key') {
      const gold = litMaterial({ color: 0xd4a446, metalness: 0.8, emissive: 0x332200 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 10), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.08, -0.1);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.26), gold);
      shaft.position.set(0, 0.08, 0.08);
      g.add(ring, shaft);
    } else if (itemId === 'soul_pouch') {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), litMaterial({ color: 0x5cd9a6, emissive: 0x11442a }));
      bag.position.y = 0.14;
      g.add(bag);
    } else {
      const bx = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.18, 0.28),
        litMaterial({ color: 0xe3b84c, emissive: 0x332200 })
      );
      bx.position.y = 0.09;
      g.add(bx);
    }
    return g;
  }

  createPropMesh(pr) {
    if (pr.kind === 'ectoplasm') {
      return new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 0.05, 8),
        new THREE.MeshBasicMaterial({ color: 0x45f57a })
      );
    }
    if (pr.kind === 'anomaly_orb' || pr.kind === 'cctv_sigil') {
      return new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42),
        new THREE.MeshBasicMaterial({ color: pr.cctvOnly ? 0x22ff99 : 0x99ccff, wireframe: true })
      );
    }
    if (pr.kind === 'heavy_relic') {
      if (pr.isCorpse) {
        const grp = new THREE.Group();
        const coffin = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.45, 2.0),
          litMaterial({ color: 0x3d2417, roughness: 0.9 })
        );
        coffin.position.y = 0.22;
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.25, 1.35),
          litMaterial({ color: 0x8a8275, roughness: 0.95 })
        );
        body.position.y = 0.5;
        const skull = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 8),
          litMaterial({ color: 0xd4cbb8 })
        );
        skull.position.set(0, 0.58, -0.78);
        grp.add(coffin, body, skull);
        return grp;
      }
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 0.65), litMaterial({ color: 0x6b4724, roughness: 0.8 }));
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.7), litMaterial({ color: 0xd4a63d, metalness: 0.7 }));
      trim.position.y = 0.52;
      grp.add(base, trim);
      return grp;
    }
    if (pr.kind === 'clue_note') {
      const grp = new THREE.Group();
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.42), new THREE.MeshBasicMaterial({ color: 0xf5ecd5 }));
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), new THREE.MeshBasicMaterial({ color: 0xa81818 }));
      seal.position.set(0.08, 0.02, 0.12);
      grp.add(paper, seal);
      return grp;
    }
    if (pr.kind === 'pink_vinyl') {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.45), litMaterial({ color: 0xff66cc }));
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), new THREE.MeshBasicMaterial({ color: 0xffb3e6 }));
      disc.position.y = 0.11;
      grp.add(box, disc);
      return grp;
    }
    if (pr.kind === 'secret_duck') {
      const grp = new THREE.Group();
      const yell = litMaterial({ color: 0xffd500, emissive: 0x332200 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), yell);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), yell);
      head.position.set(0, 0.16, -0.08);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.1), new THREE.MeshBasicMaterial({ color: 0xff6600 }));
      beak.position.set(0, 0.15, -0.18);
      grp.add(body, head, beak);
      return grp;
    }
    if (pr.kind === 'infected_node') {
      return new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45),
        litMaterial({ color: 0xb82538, emissive: 0x440812 })
      );
    }
    if (pr.kind === 'distress_beacon') {
      return new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.9, 0.4),
        litMaterial({ color: 0xd9942b, emissive: 0x442200 })
      );
    }
    const colMap = {
      rot: 0xd93838,
      blau: 0x3b78e7,
      gelb: 0xf0c93d,
    };
    const color = colMap[pr.colorTag] || 0xd4a446;
    return new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      litMaterial({ color, emissive: 0x241908 })
    );
  }

  // Gives the pool lights to the brightest nearby sources on this floor:
  // room lamps and burning flares. Everything else stays dark.
  assignLightPool(playerPos, curFloor, isCctvMode, state) {
    const cands = [];
    for (const rl of this.roomLights) {
      if (rl.light.intensity <= 0.01) continue;
      if (!isCctvMode && rl.floor !== curFloor) continue;
      const d = rl.light.position.distanceTo(playerPos);
      cands.push({ pos: rl.light.position, color: rl.light.color, intensity: rl.light.intensity, distance: 16, score: d });
    }
    for (const fl of state.flares || []) {
      const pos = FLARE_TMP.set(fl.x, fl.y + 0.3, fl.z);
      const d = pos.distanceTo(playerPos);
      if (d < 22) cands.push({ pos: pos.clone(), color: FLARE_COLOR, intensity: 3.5, distance: 12, score: d - 6 });
    }
    cands.sort((a, b) => a.score - b.score);
    for (let i = 0; i < this.lightPool.length; i++) {
      const l = this.lightPool[i];
      const c = cands[i];
      if (!c) {
        l.intensity = 0;
        continue;
      }
      l.position.copy(c.pos);
      l.color.copy(c.color);
      l.intensity = c.intensity;
      l.distance = c.distance;
    }
  }

  getAllInteractables() {
    const civTargets = [];
    for (const grp of this.civilianMeshes.values()) {
      if (grp.userData.hitBox) civTargets.push(grp.userData.hitBox);
    }
    return [
      ...this.interactables,
      ...this.crateMeshes.values(),
      ...this.wallSpellMeshes.values(),
      ...[...this.petMeshes.values()].map((m) => m.userData.hit),
      ...[...this.trapMeshes.values()].filter((m) => m.userData.interactKind && m.userData.armed),
      ...this.propMeshes.values(),
      ...this.dropMeshes.values(),
      ...civTargets,
    ];
  }
}

const ROOM_MAP_LOOKUP = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
const ROOM_LIGHT_POOL = 6;

// The dog: a scruffy brown mutt with a wagging tail and a name tag that shows its mood.
function makeDog(pet) {
  const grp = new THREE.Group();
  // A little self-glow so the dog does not vanish in dark rooms.
  const fur = litMaterial({ color: 0x9a6a42, emissive: 0x2a1a0e });
  const dark = litMaterial({ color: 0x4a2e18, emissive: 0x140c06 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.8), fur);
  body.position.y = 0.48;
  const head = new THREE.Group();
  head.position.set(0, 0.72, -0.48);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.3), fur);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.2), dark);
  snout.position.set(0, -0.05, -0.2);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.04), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  nose.position.set(0, -0.01, -0.31);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), dark);
  earL.position.set(-0.15, 0.06, 0.02);
  const earR = earL.clone();
  earR.position.x = 0.15;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), eyeMat);
  e1.position.set(-0.08, 0.05, -0.16);
  const e2 = e1.clone();
  e2.position.x = 0.08;
  head.add(skull, snout, nose, earL, earR, e1, e2);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.32), dark);
  tail.position.set(0, 0.6, 0.48);
  tail.rotation.x = -0.6;
  grp.add(body, head, tail);
  const legs = [];
  for (const [x, z] of [[-0.12, -0.3], [0.12, -0.3], [-0.12, 0.3], [0.12, 0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), dark);
    leg.position.set(x, 0.16, z);
    grp.add(leg);
    legs.push(leg);
  }
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 1.2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.y = 0.45;
  hit.userData = { interactKind: 'dog', interactId: pet.id, label: `E: ${pet.name}` };
  grp.add(hit);
  grp.userData = { tail, head, legs, hit, phase: 0, tagKey: '' };
  return grp;
}

function updateDog(mesh, pet, dt) {
  const ud = mesh.userData;
  const before = mesh.position.clone();
  mesh.position.lerp(new THREE.Vector3(pet.x, pet.y, pet.z), Math.min(1, dt * 10));
  mesh.rotation.y = pet.yaw;
  const moving = before.distanceTo(mesh.position) > 0.005;
  ud.phase += dt * (moving ? 16 : 0);
  ud.legs.forEach((l, i) => (l.rotation.x = moving ? Math.sin(ud.phase + (i % 2) * Math.PI) * 0.6 : 0));
  // Wagging when happy, tail down when hungry, stiff and shaking when angry.
  const t = performance.now() * 0.001;
  ud.tail.rotation.y = pet.mood === 'happy' ? Math.sin(t * 18) * 0.6 : 0;
  ud.tail.rotation.x = pet.mood === 'hungry' ? 0.5 : -0.6;
  ud.head.position.x = pet.mood === 'angry' ? Math.sin(t * 40) * 0.02 : 0;
  const key = `${pet.name}:${pet.mood}`;
  if (ud.tagKey !== key) {
    ud.tagKey = key;
    if (ud.tag) mesh.remove(ud.tag);
    const moodText = pet.mood === 'angry' ? ' (sauer!)' : pet.mood === 'hungry' ? ' (hungrig)' : '';
    ud.tag = makeTextSprite(`${pet.name}${moodText}`, pet.mood === 'angry' ? '#ff8a7a' : '#f5e7c9');
    ud.tag.position.y = 1.25;
    mesh.add(ud.tag);
  }
}

function makeTextSprite(text, color = '#f5e7c9') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(12, 6, 232, 34);
  ctx.fillStyle = color;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 20), 128, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(1.1, 0.21, 1);
  return sprite;
}

// Bear trap: two jaw rings on a plate. Armed = open and flat, sprung = jaws up.
function makeBearTrap() {
  const grp = new THREE.Group();
  const steel = litMaterial({ color: 0x5c5e62 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 10), litMaterial({ color: 0x3a2a1a }));
  grp.add(plate);
  const jaws = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.z = 0;
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), steel);
    jaw.rotation.x = -Math.PI / 2;
    jaw.rotation.z = side > 0 ? 0 : Math.PI;
    pivot.add(jaw);
    for (let i = 0; i < 5; i++) {
      const a = (i / 4) * Math.PI;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 4), steel);
      tooth.position.set(Math.cos(a) * 0.3, 0.04, side * Math.sin(a) * 0.3);
      pivot.add(tooth);
    }
    grp.add(pivot);
    jaws.push({ pivot, side });
  }
  grp.userData = {
    interactKind: 'trap',
    label: 'E: Bärenfalle entschärfen (+10 Trinkgeld)',
    setArmed(armed) {
      for (const j of jaws) j.pivot.rotation.x = armed ? 0 : j.side * -1.35;
    },
  };
  grp.traverse((o) => {
    if (o !== grp) o.userData = { interactKind: 'trap', label: grp.userData.label };
  });
  return grp;
}

// Trapdoor: a slightly different wooden square. Once used it hangs open.
function makeTrapdoor() {
  const grp = new THREE.Group();
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 1.2), litMaterial({ color: 0x4a3220 }));
  lid.position.y = 0.01;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.015;
  hole.visible = false;
  const hinge = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.06), litMaterial({ color: 0x2b2b2b }));
  hinge.position.set(0, 0.03, -0.6);
  grp.add(lid, hole, hinge);
  grp.userData = {
    setArmed(armed) {
      lid.visible = armed;
      hole.visible = !armed;
    },
  };
  return grp;
}

// Geometry and material are shared per kind: monsters throw a lot, and a new
// geometry per throw used to pile up in GPU memory.
const PROJECTILE_PARTS = new Map();
function makeProjectileMesh(kind) {
  if (!PROJECTILE_PARTS.has(kind)) {
    const parts =
      kind === 'suitcase' ? [new THREE.BoxGeometry(0.5, 0.36, 0.16), litMaterial({ color: 0x6b3f1d })]
      : kind === 'scissors' ? [new THREE.BoxGeometry(0.05, 0.05, 0.34), new THREE.MeshBasicMaterial({ color: 0xdde2e8 })]
      : kind === 'cleaver' ? [new THREE.BoxGeometry(0.05, 0.32, 0.5), new THREE.MeshBasicMaterial({ color: 0xc9ced4 })]
      : kind === 'bottle' ? [new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0x2d8a3e })]
      : [new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff6a00 })];
    PROJECTILE_PARTS.set(kind, parts);
  }
  const [geo, mat] = PROJECTILE_PARTS.get(kind);
  return new THREE.Mesh(geo, mat);
}
const FLARE_COLOR = new THREE.Color(0xff3322);
const FLARE_TMP = new THREE.Vector3();

// Blood-red scrawl on a wall. Shows the code name, never what the spell does.
function makeWallInscription(w) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 40, 40, 0.9)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#c4161c';

  const words = w.codename.split(' ');
  const lines = [];
  let line = '';
  ctx.font = 'bold 40px Georgia, serif';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 460 && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const startY = 128 - ((lines.length - 1) * 46) / 2;
  lines.slice(0, 4).forEach((l, i) => {
    ctx.save();
    ctx.translate(256, startY + i * 46);
    ctx.rotate((Math.random() - 0.5) * 0.05);
    ctx.fillText(l, 0, 0);
    ctx.restore();
  });
  // A few drips under the letters.
  ctx.shadowBlur = 0;
  for (let i = 0; i < 7; i++) {
    const x = 60 + Math.random() * 392;
    const y = startY + (lines.length - 1) * 46 + 18;
    ctx.fillRect(x, y, 3, 12 + Math.random() * 40);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.8),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false })
  );
  mesh.position.set(w.pos[0], w.pos[1], w.pos[2]);
  mesh.rotation.y = w.rotY;
  mesh.userData = {
    interactKind: 'wall_spell',
    interactId: w.id,
    label: `E: Inschrift laut vorlesen: »${w.codename}«`,
    phase: Math.random() * 6,
  };
  return mesh;
}
