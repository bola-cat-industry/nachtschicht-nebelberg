import * as THREE from 'three';

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTexturePack() {
  const cache = {};

  // 1. Wall textures by theme
  const buildWall = (base, accent, pattern) => {
    const c = createCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 128, 128);

    // Subtle grime & plaster texture
    for (let i = 0; i < 620; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(Math.floor(Math.random() * 128), Math.floor(Math.random() * 128), 2, 2);
    }

    if (pattern === 'hotel') {
      ctx.fillStyle = accent;
      for (let x = 0; x < 128; x += 16) {
        ctx.fillRect(x, 0, 3, 88);
        ctx.fillRect(x + 7, 12, 2, 10);
      }
      // Wainscoting wood trim
      ctx.fillStyle = '#2d1c14';
      ctx.fillRect(0, 88, 128, 40);
      ctx.fillStyle = '#1d110b';
      ctx.fillRect(0, 88, 128, 4);
      ctx.strokeStyle = '#3e271c';
      ctx.strokeRect(4, 96, 56, 26);
      ctx.strokeRect(68, 96, 56, 26);
    } else if (pattern === 'sanatorium') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      for (let y = 0; y < 128; y += 16) {
        for (let x = 0; x < 128; x += 16) {
          ctx.strokeRect(x + 0.5, y + 0.5, 16, 16);
        }
      }
      ctx.fillStyle = 'rgba(35,55,48,0.38)';
      ctx.fillRect(0, 92, 128, 36);
    } else if (pattern === 'basement') {
      ctx.strokeStyle = '#1c2023';
      ctx.lineWidth = 2;
      for (let y = 0; y < 128; y += 16) {
        const off = (y / 16) % 2 === 0 ? 0 : 16;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y);
        ctx.stroke();
        for (let x = off; x < 128; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 16);
          ctx.stroke();
        }
      }
    } else if (pattern === 'utility') {
      ctx.fillStyle = '#d4a32c';
      ctx.fillRect(0, 100, 128, 28);
      ctx.fillStyle = '#181818';
      for (let x = -32; x < 160; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 100);
        ctx.lineTo(x + 16, 100);
        ctx.lineTo(x + 32, 128);
        ctx.lineTo(x + 16, 128);
        ctx.closePath();
        ctx.fill();
      }
    } else if (pattern === 'wood') {
      ctx.fillStyle = accent;
      for (let x = 0; x < 128; x += 16) {
        ctx.fillRect(x, 0, 2, 128);
      }
    } else if (pattern === 'freezer') {
      ctx.strokeStyle = '#607f91';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 120, 120);
      ctx.fillStyle = 'rgba(200,240,255,0.12)';
      ctx.fillRect(14, 14, 100, 100);
    }

    return makeTex(c, 1, 1);
  };

  cache.wall_hotel = buildWall('#4d2424', '#3b1818', 'hotel');
  cache.wall_sanatorium = buildWall('#6b857e', '#4b635d', 'sanatorium');
  cache.wall_kitchen = buildWall('#8f999b', '#697275', 'sanatorium');
  cache.wall_freezer = buildWall('#4f6a7a', '#607f91', 'freezer');
  cache.wall_basement = buildWall('#3a3e42', '#26292c', 'basement');
  cache.wall_utility = buildWall('#474c4f', '#2e3336', 'utility');
  cache.wall_attic = buildWall('#4a3423', '#302014', 'wood');
  cache.wall_garden = buildWall('#2f4a35', '#1f3324', 'sanatorium');

  // 2. Floor textures
  const buildFloor = (surface) => {
    const c = createCanvas(64, 64);
    const ctx = c.getContext('2d');
    if (surface === 'carpet') {
      ctx.fillStyle = '#5c1a1b';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#732425';
      for (let y = 0; y < 64; y += 16) {
        for (let x = 0; x < 64; x += 16) {
          ctx.fillRect(x + 4, y + 4, 8, 8);
        }
      }
    } else if (surface === 'wood') {
      ctx.fillStyle = '#4f331d';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#362111';
      for (let y = 0; y < 64; y += 8) {
        ctx.fillRect(0, y, 64, 1);
      }
    } else if (surface === 'tile') {
      for (let y = 0; y < 64; y += 16) {
        for (let x = 0; x < 64; x += 16) {
          ctx.fillStyle = ((x + y) / 16) % 2 === 0 ? '#8c948f' : '#57615c';
          ctx.fillRect(x, y, 16, 16);
        }
      }
    } else if (surface === 'water') {
      ctx.fillStyle = '#1c343d';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(130,210,240,0.18)';
      for (let i = 0; i < 20; i++) {
        ctx.fillRect(Math.random() * 54, Math.random() * 60, 10, 2);
      }
    } else {
      ctx.fillStyle = '#363b40';
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = '#202428';
      ctx.strokeRect(1, 1, 30, 30);
      ctx.strokeRect(33, 33, 30, 30);
    }
    return makeTex(c, 4, 4);
  };

  cache.floor_carpet = buildFloor('carpet');
  cache.floor_wood = buildFloor('wood');
  cache.floor_tile = buildFloor('tile');
  cache.floor_metal = buildFloor('metal');
  cache.floor_water = buildFloor('water');

  // Ceiling
  const ceilC = createCanvas(64, 64);
  const ceilCtx = ceilC.getContext('2d');
  ceilCtx.fillStyle = '#272422';
  ceilCtx.fillRect(0, 0, 64, 64);
  ceilCtx.strokeStyle = '#1b1817';
  ceilCtx.strokeRect(0, 0, 32, 32);
  ceilCtx.strokeRect(32, 32, 32, 32);
  cache.ceiling = makeTex(ceilC, 4, 4);

  // Door wood
  const doorC = createCanvas(64, 128);
  const dctx = doorC.getContext('2d');
  dctx.fillStyle = '#472a18';
  dctx.fillRect(0, 0, 64, 128);
  dctx.strokeStyle = '#2a160b';
  dctx.lineWidth = 4;
  dctx.strokeRect(8, 10, 48, 48);
  dctx.strokeRect(8, 68, 48, 50);
  dctx.fillStyle = '#d4aa4c';
  dctx.fillRect(50, 62, 6, 8);
  cache.door = makeTex(doorC, 1, 1);

  return cache;
}

export function makeSignTexture(label, bgColor = '#1c1712', fgColor = '#f2d99d') {
  const c = createCanvas(256, 64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fgColor;
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34);
  return makeTex(c, 1, 1);
}

export function makePaintingTexture(seed = 1) {
  const c = createCanvas(96, 128);
  const ctx = c.getContext('2d');
  // Frame
  ctx.fillStyle = '#4a3118';
  ctx.fillRect(0, 0, 96, 128);
  ctx.fillStyle = '#12151f';
  ctx.fillRect(10, 10, 76, 108);

  if (seed % 4 === 0) {
    // Blood moon
    ctx.fillStyle = '#a82222';
    ctx.beginPath();
    ctx.arc(48, 44, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#07080d';
    ctx.fillRect(10, 82, 76, 36);
  } else if (seed % 4 === 1) {
    // Spooky portrait silhouette
    ctx.fillStyle = '#2d3345';
    ctx.beginPath();
    ctx.arc(48, 48, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(28, 68, 40, 48);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(41, 45, 4, 4);
    ctx.fillRect(52, 45, 4, 4);
  } else if (seed % 4 === 2) {
    // Golden key on dark velvet
    ctx.fillStyle = '#d4a63d';
    ctx.beginPath();
    ctx.arc(48, 42, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(45, 52, 6, 40);
    ctx.fillRect(45, 80, 14, 5);
  } else {
    // Broken clock
    ctx.strokeStyle = '#c9b897';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(48, 64, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, 64);
    ctx.lineTo(48, 45);
    ctx.moveTo(48, 64);
    ctx.lineTo(64, 70);
    ctx.stroke();
  }
  return makeTex(c, 1, 1);
}

export function makeFloorMapTexture() {
  const c = createCanvas(512, 384);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1a16';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#c8b27c';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 372);

  ctx.fillStyle = '#f2d99d';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('HAUS NEBELBERG · LAGEPLAN', 24, 34);

  ctx.font = '14px monospace';
  ctx.fillStyle = '#d9cbb0';
  const lines = [
    'ERDGESCHOSS (EG):',
    '  MITTE: Lobby & Rezeption (Ausgang im Süden)',
    '  WESTEN: Sicherheit (CCTV) | Speisesaal | Küche | Kühlhaus',
    '  OSTEN: Apotheke | Sanatorium | Station A & B | OP-Saal',
    '',
    '  GANZ WESTEN: Wintergarten | Gewächshaus | Friedhof | Gärtnerhaus',
    'KELLER (UG - über West/Ost-Treppe):',
    '  Heizungskeller | Wäscherei | Stromzentrale | Leichenkühlraum',
    'OBERGESCHOSS & DACHBODEN (OG - über West/Ost-Treppe):',
    '  Zimmer 101-102 | Suite 13 | Ballsaal | Bibliothek | Glockenturm',
    '',
    'TIPP: Mit TAB Schicht-Tafel öffnen! Mit E interagieren!',
  ];
  lines.forEach((ln, i) => {
    ctx.fillText(ln, 24, 72 + i * 24);
  });

  return makeTex(c, 1, 1);
}
