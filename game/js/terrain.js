/* terrain.js — ARUNIKA SKIES v2 world: procedural Nusantara archipelago.
   Islands, volcano, sea, runway, rings, beacons, storm front, villages,
   forests, sky dome, sun + shadows, birds, clouds. Deterministic seed.
   One job: build the world and answer groundHeight(x, z). */
(function () {
  'use strict';

  // --- deterministic RNG (mulberry32) -------------------------------------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20261126);

  // --- islands: [x, z, radius, height] ------------------------------------
  // The first six are v1's, values unchanged so flight physics and the
  // ring course behave exactly as before. Three new ones join them.
  const ISLANDS = [
    { x: 0,    z: 0,    r: 620, h: 64,  name: 'Pulau Arunika' },   // home island + runway
    { x: -950, z: 420,  r: 420, h: 52,  name: 'Pulau Ombak' },
    { x: 780,  z: -640, r: 380, h: 58,  name: 'Pulau Senja' },
    { x: -620, z: -980, r: 330, h: 44,  name: 'Pulau Kabut' },
    { x: 1150, z: 560,  r: 300, h: 40,  name: 'Pulau Karang' },
    { x: 240,  z: 1150, r: 260, h: 36,  name: 'Pulau Hijau' },
    { x: -1400, z: -300, r: 420, h: 132, name: 'Pulau Api' },      // volcano
    { x: 1350, z: -1200, r: 260, h: 30, name: 'Pulau Lagun' },
    { x: -350, z: 1550, r: 220, h: 26,  name: 'Pulau Batu' },
  ];
  const VOLCANO = ISLANDS[6];

  // Runway 09: flat strip on Pulau Arunika, along +X, centre (40, 90).
  const RUNWAY = { x: 40, z: 90, len: 320, w: 26, y: 9.5, heading: 90 };

  // Storm front: dark cell over the sea between Arunika and Pulau Ombak.
  const STORM = { x: -500, z: 250, r: 280 };
  const STORM_GATES = [
    { x: -620, y: 82,  z: 120 },
    { x: -470, y: 102, z: 300 },
    { x: -350, y: 86,  z: 180 },
    { x: -560, y: 112, z: 430 },
  ];
  // Survey gates ringing the volcano crater (crater rim ~132 m).
  const VOLCANO_GATES = [
    { x: -1400, y: 168, z: -520 },
    { x: -1215, y: 162, z: -300 },
    { x: -1400, y: 172, z: -80 },
  ];
  // Canyon Run: four low gates threading the strait between Pulau Arunika
  // and Pulau Karang, plus a green refuel ring on the racing line.
  const CANYON_GATES = [
    { x: 520, y: 30, z: 160 },
    { x: 680, y: 34, z: 260 },
    { x: 830, y: 28, z: 360 },
    { x: 960, y: 32, z: 460 },
  ];
  const REFUEL_RING = { x: 755, y: 31, z: 310 };
  // Supply-drop target on Pulau Hijau.
  const DROP_ZONE = { x: 240, z: 1150, r: 30 };

  // River: summit highlands -> south-east coast, flowing downhill all the
  // way (heights checked against groundHeight: 61 -> 53 -> 32 -> 23 -> 4).
  const RIVER_POINTS = [[40, -80], [150, -40], [220, 80], [260, 220], [300, 360], [330, 520]];
  function distToRiver(x, z) {
    let best = 1e9;
    for (let i = 0; i < RIVER_POINTS.length - 1; i++) {
      const ax = RIVER_POINTS[i][0], az = RIVER_POINTS[i][1];
      const bx = RIVER_POINTS[i + 1][0], bz = RIVER_POINTS[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const len2 = dx * dx + dz * dz || 1;
      let tt = ((x - ax) * dx + (z - az) * dz) / len2;
      tt = Math.max(0, Math.min(1, tt));
      best = Math.min(best, Math.hypot(x - (ax + tt * dx), z - (az + tt * dz)));
    }
    return best;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  // Small value-noise bumps so terrain is not a perfect cone.
  function noise2(x, z) {
    const xi = Math.floor(x / 90), zi = Math.floor(z / 90);
    const xf = x / 90 - xi, zf = z / 90 - zi;
    function h(ix, iz) {
      const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
      return s - Math.floor(s);
    }
    const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
    const u = smooth(xf), v = smooth(zf);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }

  function groundHeight(x, z) {
    let h = -6; // sea floor
    for (const isl of ISLANDS) {
      const dx = (x - isl.x) / isl.r, dz = (z - isl.z) / isl.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1) {
        const fall = Math.cos(Math.min(1, Math.sqrt(d2)) * Math.PI * 0.5);
        h = Math.max(h, -6 + (isl.h + 6) * fall * fall);
      }
    }
    if (h > 0) h += noise2(x, z) * 3.5 * Math.min(1, h / 20);
    // Volcano crater: a bowl scooped out of the summit.
    const vdx = (x - VOLCANO.x) / VOLCANO.r, vdz = (z - VOLCANO.z) / VOLCANO.r;
    const vd2 = vdx * vdx + vdz * vdz;
    if (vd2 < 0.09) h -= 26 * smooth(1 - vd2 / 0.09);
    // Flatten a wide corridor around the runway so the strip and its final
    // approach sit on a gentle plateau instead of behind a hill.
    const rx = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.len / 2, 0);
    const rz = Math.max(Math.abs(z - RUNWAY.z) - RUNWAY.w / 2, 0);
    const rDist = Math.hypot(rx, rz);
    if (rDist < 280) {
      const k = smooth(1 - rDist / 280);
      h = h * (1 - k) + RUNWAY.y * k;
    }
    // Kota Arunika plateau: flat ground for the city grid + streets east of
    // the airfield. Feathered 50 m so it never lifts the runway strip.
    const cxp = Math.max(Math.abs(x - 385) - 135, 0);
    const czp = Math.max(Math.abs(z - 40) - 115, 0);
    const cDist = Math.hypot(cxp, czp);
    if (cDist < 50) {
      const k = smooth(1 - cDist / 50);
      h = h * (1 - k) + 12 * k;
    }
    return h;
  }

  function terrainColor(h, x, z) {
    // Volcano rock + ash above 60 m on Pulau Api, else sand -> grass -> forest.
    const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (dv < VOLCANO.r * 0.55 && h > 55) return [0.16, 0.14, 0.13];   // dark lava rock
    if (dv < VOLCANO.r * 0.75 && h > 40) return [0.38, 0.30, 0.24];   // ash slope
    if (h < 1.5) return [0.87, 0.78, 0.55];       // beach sand
    if (h < 14)  return [0.34, 0.64, 0.30];       // lowland green
    if (h < 34)  return [0.20, 0.52, 0.26];       // forest
    return [0.38, 0.44, 0.32];                    // high mossy green
  }

  // --- animated world bits, updated by updateWorld() ------------------------
  const animated = { clouds: null, smoke: null, birds: [], seaTex: null, sun: null, sunTarget: null, beamPivot: null };

  function buildTerrain(scene) {
    const SIZE = 3600, SEG = 160;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = groundHeight(x, z);
      pos.setY(i, h);
      // Slope from finite differences: steep ground reads as exposed rock
      // (cliffs on the volcano flanks and the canyon strait).
      const slope = Math.hypot(groundHeight(x + 22, z) - groundHeight(x - 22, z), groundHeight(x, z + 22) - groundHeight(x, z - 22)) / 44;
      let c = terrainColor(h, x, z);
      const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
      if (slope > 0.55 && h > 2 && dv > VOLCANO.r * 0.75) c = [0.40, 0.36, 0.33]; // cliff rock
      // Large-scale patchiness: warm olive-green mottling so the grass is
      // never flat plastic.
      const patch = noise2(x * 0.008 + 7.3, z * 0.008 + 2.9) * 0.5 + 0.5;
      const mixK = (h > 2 && h < 34) ? patch * 0.45 : 0;
      const olive = [0.52, 0.58, 0.26];
      c = [c[0] * (1 - mixK) + olive[0] * mixK, c[1] * (1 - mixK) + olive[1] * mixK, c[2] * (1 - mixK) + olive[2] * mixK];
      const n = 0.90 + noise2(x * 2.7, z * 2.7) * 0.10;
      colors[i * 3] = c[0] * n; colors[i * 3 + 1] = c[1] * n; colors[i * 3 + 2] = c[2] * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Sea: deep blue-teal with a real depth gradient — bright turquoise in
    // the shallows over the shelf, deep blue offshore (vertex colours from
    // groundHeight). The speckle texture doubles as a moving bump map for
    // wave sparkle, and a long additive sun-path streak catches the low sun.
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#155a80'; cx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      cx.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,170,0.05)' : 'rgba(0,20,50,0.07)';
      cx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    animated.seaTex = tex;
    const seaGeo = new THREE.PlaneGeometry(7000, 7000, 96, 96);
    seaGeo.rotateX(-Math.PI / 2);
    const seaPos = seaGeo.attributes.position;
    const seaCols = new Float32Array(seaPos.count * 3);
    for (let i = 0; i < seaPos.count; i++) {
      const x = seaPos.getX(i), z = seaPos.getZ(i);
      const gh = groundHeight(x, z);
      // gh ~0 at the waterline, -6 on the deep floor.
      const t = Math.max(0, Math.min(1, (gh + 6) / 6)); // 0 deep -> 1 shallow
      const deep = [0.05, 0.23, 0.43], shal = [0.16, 0.68, 0.60];
      seaCols[i * 3] = deep[0] + (shal[0] - deep[0]) * t;
      seaCols[i * 3 + 1] = deep[1] + (shal[1] - deep[1]) * t;
      seaCols[i * 3 + 2] = deep[2] + (shal[2] - deep[2]) * t;
    }
    seaGeo.setAttribute('color', new THREE.BufferAttribute(seaCols, 3));
    const sea = new THREE.Mesh(
      seaGeo,
      new THREE.MeshPhongMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.95, shininess: 140, specular: 0xffc890, bumpMap: tex, bumpScale: 0.6 })
    );
    sea.rotation.x = 0; // geometry already rotated
    sea.position.y = 0;
    sea.name = 'sea';
    sea.receiveShadow = true;
    scene.add(sea);
    // Sun-path: an elongated additive glitter streak on the water toward
    // the low sun (east), fading along its length.
    const spcv = document.createElement('canvas');
    spcv.width = 256; spcv.height = 64;
    const spx = spcv.getContext('2d');
    const spg = spx.createLinearGradient(0, 0, 256, 0);
    spg.addColorStop(0, 'rgba(255,190,110,0)');
    spg.addColorStop(0.55, 'rgba(255,190,110,0.55)');
    spg.addColorStop(1, 'rgba(255,220,150,0.9)');
    spx.fillStyle = spg; spx.fillRect(0, 0, 256, 64);
    const spg2 = spx.createLinearGradient(0, 0, 0, 64);
    spg2.addColorStop(0, 'rgba(0,0,0,1)');
    spg2.addColorStop(0.5, 'rgba(0,0,0,0)');
    spg2.addColorStop(1, 'rgba(0,0,0,1)');
    spx.globalCompositeOperation = 'destination-out';
    spx.fillStyle = spg2; spx.fillRect(0, 0, 256, 64);
    spx.globalCompositeOperation = 'source-over';
    const sunPath = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 300),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spcv), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sunPath.rotation.x = -Math.PI / 2;
    sunPath.rotation.z = -0.43; // align with the sun azimuth (2800, 1300)
    sunPath.position.set(1500, 0.4, 700);
    scene.add(sunPath);
    animated.sunPath = sunPath;

    // Beach foam: soft noise-textured surf, not a stiff plastic ring — two
    // bands per island, the outer one fainter.
    const foamCv = document.createElement('canvas');
    foamCv.width = 128; foamCv.height = 128;
    const fcx = foamCv.getContext('2d');
    fcx.fillStyle = '#000'; fcx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) {
      const bx = rng() * 128, by = rng() * 128, br = 3 + rng() * 12;
      const fg2 = fcx.createRadialGradient(bx, by, 1, bx, by, br);
      fg2.addColorStop(0, 'rgba(255,255,255,0.8)');
      fg2.addColorStop(1, 'rgba(255,255,255,0)');
      fcx.fillStyle = fg2;
      fcx.beginPath(); fcx.arc(bx, by, br, 0, Math.PI * 2); fcx.fill();
    }
    const foamTex = new THREE.CanvasTexture(foamCv);
    foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping;
    foamTex.repeat.set(6, 1);
    for (const isl of ISLANDS) {
      // True waterline (Opus): groundHeight gives h = -6 + (isl.h+6)·fall²,
      // so h = 0 at fall² = 6/(isl.h+6) — about 0.81r for a 64 m island,
      // NOT at r. The old 0.97–1.13 rings floated ~120 m offshore.
      const wl = (2 / Math.PI) * Math.acos(Math.sqrt(6 / (isl.h + 6)));
      for (const [r0, r1, op] of [[wl - 0.06, wl + 0.02, 0.4], [wl + 0.02, wl + 0.10, 0.2]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(isl.r * r0, isl.r * r1, 56),
          new THREE.MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: op, alphaMap: foamTex, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(isl.x, 0.35, isl.z);
        scene.add(ring);
      }
    }
  }

  function buildRunway(scene) {
    const g = new THREE.Group();
    g.name = 'runway';
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(RUNWAY.len, 1.2, RUNWAY.w),
      new THREE.MeshLambertMaterial({ color: 0x2c2f33 })
    );
    strip.position.set(RUNWAY.x, RUNWAY.y, RUNWAY.z);
    strip.receiveShadow = true;
    g.add(strip);
    // Centre dashes + threshold bars (white boxes, slightly above strip).
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5 });
    for (let d = -130; d <= 130; d += 40) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 2.2), dashMat);
      dash.position.set(RUNWAY.x + d, RUNWAY.y + 0.8, RUNWAY.z);
      g.add(dash);
    }
    for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, RUNWAY.w - 6), dashMat);
      bar.position.set(RUNWAY.x + s * 148, RUNWAY.y + 0.8, RUNWAY.z);
      g.add(bar);
    }
    // "09" numerals as simple block bars.
    const numMat = new THREE.MeshBasicMaterial({ color: 0xffbe50 });
    const n09 = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 3), numMat);
    n09.position.set(RUNWAY.x - 120, RUNWAY.y + 0.8, RUNWAY.z);
    g.add(n09);
    // Approach lights: small amber posts at the east end.
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffbe50 });
    for (let i = -2; i <= 2; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), lightMat);
      l.position.set(RUNWAY.x + RUNWAY.len / 2 + 26, RUNWAY.y + 2, RUNWAY.z + i * 7);
      g.add(l);
    }
    // Windsocks + a tiny control tower beside the strip.
    const sock = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9, 8),
      new THREE.MeshLambertMaterial({ color: 0xff7a2c }));
    sock.rotation.z = -Math.PI / 2;
    sock.position.set(RUNWAY.x - 60, RUNWAY.y + 9, RUNWAY.z + 24);
    g.add(sock);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 6),
      new THREE.MeshLambertMaterial({ color: 0xdddddd }));
    pole.position.set(RUNWAY.x - 60, RUNWAY.y + 4.5, RUNWAY.z + 24);
    g.add(pole);
    const tower = new THREE.Group();
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 10),
      new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
    tBase.position.y = 13;
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 14),
      new THREE.MeshLambertMaterial({ color: 0x2b6cb0 }));
    tTop.position.y = 29;
    tower.add(tBase, tTop);
    tower.position.set(RUNWAY.x - 30, RUNWAY.y, RUNWAY.z - 34);
    g.add(tower);
    scene.add(g);
  }

  // Golden rings for the Ring Run mission; positions fixed so screenshots repeat.
  const RING_COURSE = [
    { x: 320,  y: 70,  z: 60 },
    { x: 620,  y: 85,  z: -260 },
    { x: 420,  y: 95,  z: -720 },
    { x: -120, y: 80,  z: -880 },
    { x: -620, y: 70,  z: -420 },
    { x: -420, y: 60,  z: 120 },
  ];
  const BEACONS = [
    { x: -950, z: 420,  name: 'Pulau Ombak' },
    { x: 780,  z: -640, name: 'Pulau Senja' },
    { x: 240,  z: 1150, name: 'Pulau Hijau' },
  ];

  // Face a gate along its course: toward the next gate — or, for the LAST
  // gate, straight on past it (arr[i]-arr[i-1]), never back at gate 0
  // (QA P1: the old (i+1)%length made every final gate face backwards).
  function faceTarget(arr, i) {
    const p = arr[i];
    if (i < arr.length - 1) return arr[i + 1];
    const prev = arr[i - 1];
    return { x: 2 * p.x - prev.x, y: 2 * p.y - prev.y, z: 2 * p.z - prev.z };
  }

  function buildRings(scene) {
    const group = new THREE.Group();
    group.name = 'rings';
    const geo = new THREE.TorusGeometry(18, 1.6, 12, 40);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffbe50, emissive: 0xa86e00, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.3,
    });
    RING_COURSE.forEach((p, i) => {
      const ring = new THREE.Mesh(geo, mat);
      ring.position.set(p.x, p.y, p.z);
      ring.userData.index = i;
      // Face along the course direction (toward next ring).
      const nxt = faceTarget(RING_COURSE, i);
      ring.lookAt(nxt.x, nxt.y, nxt.z);
      group.add(ring);
    });
    scene.add(group);
    return group;
  }

  function ringMesh(geo, mat, p, faceTo) {
    const ring = new THREE.Mesh(geo, mat);
    ring.position.set(p.x, p.y, p.z);
    if (faceTo) ring.lookAt(faceTo.x, faceTo.y, faceTo.z);
    return ring;
  }

  function buildStormGates(scene) {
    const group = new THREE.Group();
    group.name = 'storm-gates';
    const geo = new THREE.TorusGeometry(16, 1.5, 12, 36);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x9fb4ff, emissive: 0x2233aa, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.35,
    });
    STORM_GATES.forEach((p, i) => {
      const nxt = faceTarget(STORM_GATES, i);
      group.add(ringMesh(geo, mat, p, nxt));
    });
    scene.add(group);
    return group;
  }

  function buildVolcanoGates(scene) {
    const group = new THREE.Group();
    group.name = 'volcano-gates';
    const geo = new THREE.TorusGeometry(16, 1.5, 12, 36);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff7a4d, emissive: 0xaa2200, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.35,
    });
    VOLCANO_GATES.forEach((p, i) => {
      const nxt = faceTarget(VOLCANO_GATES, i);
      group.add(ringMesh(geo, mat, p, nxt));
    });
    scene.add(group);
    return group;
  }

  function buildBeacons(scene) {
    const group = new THREE.Group();
    group.name = 'beacons';
    const geo = new THREE.CylinderGeometry(3, 5, 90, 12, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x37d6c8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false,
    });
    BEACONS.forEach((b) => {
      const beam = new THREE.Mesh(geo, mat);
      const gy = groundHeight(b.x, b.z);
      beam.position.set(b.x, gy + 45, b.z);
      group.add(beam);
      const base = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x37d6c8 }));
      base.position.set(b.x, gy + 3, b.z);
      group.add(base);
    });
    scene.add(group);
    return group;
  }

  function buildDropZone(scene) {
    const group = new THREE.Group();
    group.name = 'dropzone';
    const gy = groundHeight(DROP_ZONE.x, DROP_ZONE.z);
    // Big white X on the ground + a tall orange smoke column to find it.
    const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 4), barMat);
      bar.position.set(DROP_ZONE.x, gy + 0.6, DROP_ZONE.z);
      bar.rotation.y = a;
      group.add(bar);
    }
    // Drop beacon: a thin translucent column — visible from afar, never a wall.
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xff7a2c, transparent: true, opacity: 0.18, depthWrite: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.5, 120, 10, 1, true), smokeMat);
    col.position.set(DROP_ZONE.x, gy + 60, DROP_ZONE.z);
    group.add(col);
    scene.add(group);
    return group;
  }

  // Soft-edged cloud puff texture: several overlapping blobs, then a
  // vertical golden-hour grade baked in (warm lit top -> cool shadowed
  // belly) so every puff reads 3D instead of flat white.
  function cloudTexture(kind) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    const cx = cv.getContext('2d');
    const blobs = kind === 'storm'
      ? [[70, 78, 62], [128, 62, 78], [186, 80, 60], [110, 92, 66], [160, 96, 52]]
      : [[64, 80, 58], [128, 58, 74], [192, 82, 56], [104, 92, 62], [156, 94, 50]];
    for (const [bx, by, br] of blobs) {
      const g = cx.createRadialGradient(bx, by, 2, bx, by, br);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(bx, by, br, 0, Math.PI * 2); cx.fill();
    }
    // Golden-hour grade: warm gold on top, soft blue-violet underneath
    // (never brown/black — Neon: clouds must stay cream, not charcoal).
    cx.globalCompositeOperation = 'source-atop';
    const grade = cx.createLinearGradient(0, 0, 0, 128);
    if (kind === 'storm') {
      grade.addColorStop(0, '#9a9ab8'); grade.addColorStop(0.55, '#5a5a78'); grade.addColorStop(1, '#2e2e48');
    } else {
      grade.addColorStop(0, '#ffedbe'); grade.addColorStop(0.45, '#f7c98f'); grade.addColorStop(1, '#9a8ab0');
    }
    cx.fillStyle = grade; cx.fillRect(0, 0, 256, 128);
    cx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(cv);
    return tex;
  }
  // Wispy high cirrus streak texture: long, thin, faint.
  function cirrusTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const cx = cv.getContext('2d');
    for (let i = 0; i < 7; i++) {
      const bx = 20 + rng() * 216, by = 14 + rng() * 36, br = 26 + rng() * 30;
      const g = cx.createRadialGradient(bx, by, 1, bx, by, br);
      g.addColorStop(0, 'rgba(255,236,200,0.5)');
      g.addColorStop(1, 'rgba(255,236,200,0)');
      cx.fillStyle = g;
      cx.save(); cx.translate(bx, by); cx.scale(2.2, 0.45); cx.translate(-bx, -by);
      cx.beginPath(); cx.arc(bx, by, br, 0, Math.PI * 2); cx.fill();
      cx.restore();
    }
    return new THREE.CanvasTexture(cv);
  }

  function buildClouds(scene) {
    // Layered sprite clouds (billboards, not flat shaded spheres): one
    // cumulus = 4-5 overlapping soft sprites, so the silhouette is lumpy
    // and organic from every angle. Sprites always face the camera and cost
    // one cheap draw call each — no heavy geometry, 60fps safe.
    const group = new THREE.Group();
    group.name = 'clouds';
    const puffTex = cloudTexture('cumulus');
    const stormTex = cloudTexture('storm');
    const cirrusTex = cirrusTexture();
    function puffCloud(tex, cx0, cy, cz0, scale, opacity, drift) {
      const cl = new THREE.Group();
      const puffs = [
        [0, 0, 1.0, 0.95], [-0.55, -0.06, 0.62, 0.85], [0.55, -0.05, 0.66, 0.85],
        [-0.18, 0.16, 0.55, 0.9], [0.22, 0.14, 0.5, 0.9],
      ];
      for (const [ox, oy, s, op] of puffs) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, opacity: op * opacity, depthWrite: false, fog: true,
        }));
        sp.position.set(ox * scale, oy * scale * 0.5, (rng() - 0.5) * scale * 0.2);
        sp.scale.set(scale * s, scale * s * 0.42, 1);
        cl.add(sp);
      }
      cl.position.set(cx0, cy, cz0);
      cl.userData.drift = drift;
      group.add(cl);
      return cl;
    }
    // Cumulus: three depth layers — near (low, big), mid, far (high, small)
    // so the sky reads layered, not one row of puffs on the horizon.
    const scenic = [
      [450, 210, -350, 170], [150, 240, -700, 150], [-700, 200, -500, 180],
      [900, 230, 300, 160], [-200, 260, 800, 150], [-1100, 220, 700, 170],
    ];
    for (const [sx, sy, sz, ss] of scenic) puffCloud(puffTex, sx, sy, sz, ss, 0.95, 1.5 + rng() * 2);
    for (let i = 0; i < 12; i++) {
      const layer = i % 3;
      const y = layer === 0 ? 150 + rng() * 50 : layer === 1 ? 210 + rng() * 60 : 280 + rng() * 50;
      const s = layer === 0 ? 130 + rng() * 60 : layer === 1 ? 100 + rng() * 50 : 70 + rng() * 40;
      puffCloud(puffTex, (rng() - 0.5) * 3200, y, (rng() - 0.5) * 3200, s, 0.9, 1.5 + rng() * 2.5);
    }
    // Cirrus: thin golden streaks high up, slow drift.
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cirrusTex, transparent: true, opacity: 0.32 + rng() * 0.18, depthWrite: false, fog: true,
      }));
      sp.position.set((rng() - 0.5) * 3400, 430 + rng() * 160, (rng() - 0.5) * 3400);
      sp.scale.set(320 + rng() * 220, 20 + rng() * 14, 1);
      sp.userData.drift = 0.5 + rng() * 0.5;
      group.add(sp);
    }
    // Storm cell: a tight knot of dark-based puffs over the storm zone —
    // clearly cloud-shaped with a tidy dark gradient, never a dirty blob.
    for (let i = 0; i < 9; i++) {
      const cl = puffCloud(stormTex, STORM.x + (rng() - 0.5) * 380, 130 + rng() * 70, STORM.z + (rng() - 0.5) * 380, 130 + rng() * 70, 0.95, 0);
      cl.userData.drift = 0;
    }
    // Faint lightning inside the storm cell: a soft additive flash sprite.
    const flashCv = document.createElement('canvas');
    flashCv.width = 128; flashCv.height = 128;
    const fx = flashCv.getContext('2d');
    const fg = fx.createRadialGradient(64, 64, 2, 64, 64, 64);
    fg.addColorStop(0, 'rgba(220,230,255,0.9)');
    fg.addColorStop(0.5, 'rgba(160,180,255,0.35)');
    fg.addColorStop(1, 'rgba(160,180,255,0)');
    fx.fillStyle = fg; fx.fillRect(0, 0, 128, 128);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(flashCv), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    flash.position.set(STORM.x, 170, STORM.z);
    flash.scale.set(420, 260, 1);
    group.add(flash);
    animated.stormFlash = flash;
    animated.stormFlashT = 3;
    scene.add(group);
    animated.clouds = group;
    return group;
  }

  // Wind sway state for the canopies (trunks never move — roots fixed,
  // tips move; two frequencies: slow sway + fast flutter, TIME-based).
  const treeSway = [];
  const swayDummy = new THREE.Object3D();

  function buildVegetation(scene) {
    // Natural forest, three species, organic clusters with gaps — never a
    // grid, never two identical trees side by side. Per-tree: random height,
    // canopy stretch, yaw, and tint. Density mask keeps the runway, the
    // city, the river, the terraces, the plantation and the hamlet clear.
    const inClear = (x, z) => {
      if (x > -450 && x < 260 && Math.abs(z - RUNWAY.z) < 130) return true; // airfield
      if (x > 240 && x < 530 && z > -80 && z < 150) return true;           // Kota Arunika
      if (distToRiver(x, z) < 16) return true;                              // river banks
      if (x > 60 && x < 200 && z > 200 && z < 360) return true;            // rice terraces (south)
      if (x > 180 && x < 330 && z > -320 && z < -200) return true;         // rice terraces (north)
      if (x > -100 && x < 100 && z > 320 && z < 440) return true;          // plantation
      if (x > -160 && x < 160 && z > -500 && z < -360) return true;        // hamlet
      if (Math.hypot(x - DROP_ZONE.x, z - DROP_ZONE.z) < 60) return true;
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 0.7) return true;
      return false;
    };
    // Cluster centres: dense groves with natural gaps between them.
    const clusters = [];
    let guard = 0;
    while (clusters.length < 14 && guard++ < 2000) {
      const x = (rng() - 0.5) * 3000, z = (rng() - 0.5) * 3000;
      const h = groundHeight(x, z);
      if (h < 2 || h > 34 || inClear(x, z)) continue;
      clusters.push({ x, z, r: 45 + rng() * 55, n: 26 + Math.floor(rng() * 20) });
    }
    const trees = []; // {x,z,h,s,ry,sy,species,phase}
    for (const c of clusters) {
      for (let i = 0; i < c.n; i++) {
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * c.r;
        const x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
        const h = groundHeight(x, z);
        if (h < 2 || h > 34 || inClear(x, z)) continue;
        trees.push({ x, z, h, s: 0.7 + rng() * 0.9, ry: rng() * Math.PI * 2, sy: 0.8 + rng() * 0.5, species: rng(), phase: rng() * Math.PI * 2 });
      }
    }
    // Scattered singles between the groves.
    guard = 0;
    while (trees.length < 620 && guard++ < 20000) {
      const x = (rng() - 0.5) * 3400, z = (rng() - 0.5) * 3400;
      const h = groundHeight(x, z);
      if (h < 2 || h > 34 || inClear(x, z)) continue;
      trees.push({ x, z, h, s: 0.7 + rng() * 0.9, ry: rng() * Math.PI * 2, sy: 0.8 + rng() * 0.5, species: rng(), phase: rng() * Math.PI * 2 });
    }
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    function scatterCanopy(geo, mat, list, trunkH, canY, tints) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.h + canY * p.s, p.z);
        dummy.rotation.set(0, p.ry, 0);
        dummy.scale.set(p.s, p.s * p.sy, p.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        tint.setHex(tints[Math.floor(rng() * tints.length)]);
        tint.offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.08);
        mesh.setColorAt(i, tint);
      });
      mesh.castShadow = true;
      scene.add(mesh);
      treeSway.push({ mesh, list, trunkH, canY });
      return mesh;
    }
    // Species split: ~45% pine (cone), ~35% broadleaf (sphere blob),
    // ~20% palm (tall thin trunk + flattened crown).
    const pines = trees.filter((t) => t.species < 0.45);
    const broad = trees.filter((t) => t.species >= 0.45 && t.species < 0.8);
    const palms = trees.filter((t) => t.species >= 0.8);
    // Trunks: one instanced mesh for pines+broadleaf, one thin tall for palms.
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 3.2, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length + broad.length);
    [...pines, ...broad].forEach((p, i) => {
      dummy.position.set(p.x, p.h + 1.6 * p.s, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
    });
    trunks.castShadow = true;
    scene.add(trunks);
    const palmTrunkGeo = new THREE.CylinderGeometry(0.28, 0.5, 7.5, 6);
    const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, Math.max(1, palms.length));
    palms.forEach((p, i) => {
      dummy.position.set(p.x, p.h + 3.7 * p.s, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      palmTrunks.setMatrixAt(i, dummy.matrix);
    });
    palmTrunks.count = palms.length;
    palmTrunks.castShadow = true;
    scene.add(palmTrunks);
    // Canopies shade as volumes: stacked pine tiers / round tropical
    // crowns / palm crowns, with warm olive-green hue variation per tree,
    // so no two read the same.
    scatterCanopy(new THREE.ConeGeometry(3.6, 5.5, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), pines, 3.2, 5.6, [0x2a6b2a, 0x3a6b2f, 0x4a6b2a, 0x2f5c28]);
    scatterCanopy(new THREE.ConeGeometry(2.8, 4.5, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), pines, 3.2, 8.6, [0x2a6b2a, 0x3a6b2f, 0x4a6b2a, 0x2f5c28]);
    scatterCanopy(new THREE.ConeGeometry(1.9, 4, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), pines, 3.2, 11.2, [0x2a6b2a, 0x3a6b2f, 0x4a6b2a, 0x2f5c28]);
    scatterCanopy(new THREE.SphereGeometry(4.2, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), broad, 3.2, 6.4, [0x3a7a33, 0x4a8f2f, 0x5a8a35, 0x6b8a2f]);
    scatterCanopy(new THREE.SphereGeometry(3.6, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), palms, 7.5, 8.0, [0x3f9a3a, 0x55a83e, 0x6b9a35]);
    // Undergrowth: low shrubs hugging the ground under/near the trees.
    const shrubGeo = new THREE.SphereGeometry(1.6, 8, 6);
    const shrubMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const shrubs = [];
    guard = 0;
    while (shrubs.length < 260 && guard++ < 8000) {
      const t = trees[Math.floor(rng() * trees.length)];
      const x = t.x + (rng() - 0.5) * 26, z = t.z + (rng() - 0.5) * 26;
      const h = groundHeight(x, z);
      if (h < 2 || h > 34 || inClear(x, z)) continue;
      shrubs.push({ x, z, h, s: 0.6 + rng() * 0.9, ry: rng() * Math.PI * 2 });
    }
    const shrubMesh = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubs.length);
    shrubs.forEach((p, i) => {
      dummy.position.set(p.x, p.h + 0.7 * p.s, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.s * 1.4, p.s * 0.55, p.s * 1.4);
      dummy.updateMatrix();
      shrubMesh.setMatrixAt(i, dummy.matrix);
      tint.setHex([0x245c26, 0x2f6b2a, 0x3a7a30][i % 3]);
      shrubMesh.setColorAt(i, tint);
    });
    scene.add(shrubMesh);
  }

  function buildCanyonGates(scene) {
    // Canyon Run gates (violet) + the green refuel ring on the racing line.
    const group = new THREE.Group();
    group.name = 'canyon-gates';
    const geo = new THREE.TorusGeometry(16, 1.5, 12, 36);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xc084fc, emissive: 0x7a2fd0, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.35,
    });
    const gates = [];
    CANYON_GATES.forEach((p, i) => {
      const nxt = faceTarget(CANYON_GATES, i);
      const ring = ringMesh(geo, mat, p, nxt);
      group.add(ring);
      gates.push(ring);
    });
    const refuel = new THREE.Mesh(new THREE.TorusGeometry(20, 1.8, 12, 40),
      new THREE.MeshStandardMaterial({
        color: 0x37d67a, emissive: 0x0a5a2a, emissiveIntensity: 1.0, metalness: 0.6, roughness: 0.35,
      }));
    refuel.position.set(REFUEL_RING.x, REFUEL_RING.y, REFUEL_RING.z);
    refuel.lookAt(CANYON_GATES[3].x, CANYON_GATES[3].y, CANYON_GATES[3].z);
    group.add(refuel);
    // Canyon cliffs: jagged rock spires flanking the racing line, so the
    // gates thread a real strait instead of floating over open sea.
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x4a4038 });
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const bx = 520 + t * 440, bz = 160 + t * 300;
      const side = i % 2 ? 1 : -1;
      const ox = bx + side * (60 + rng() * 50) * 0.7;
      const oz = bz - side * (60 + rng() * 50) * 0.7;
      const rh = 35 + rng() * 45;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(14 + rng() * 10, rh, 6), rockMat);
      spire.position.set(ox, rh / 2 - 2, oz);
      spire.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI, (rng() - 0.5) * 0.2);
      spire.castShadow = true;
      group.add(spire);
    }
    group.userData.gates = gates;
    group.userData.refuel = refuel;
    scene.add(group);
    return group;
  }

  function buildCity(scene) {
    // Kota Arunika, rebuilt natural: three facade variants (different wall
    // colour, window grid and lit ratio — never one texture for every
    // building), per-building w/d/h/rotation variation, a stepped organic
    // skyline, a diagonal avenue + plaza, sidewalks, pocket parks, and roof
    // props (AC units, water tanks, antennas, sloped roofs). A footprint
    // buffer (jittered grid + min spacing) keeps buildings from touching.
    // Roofs stay plain dark slabs (material array: +Y/-Y never get windows).
    function makeFacade(base, rows, cols, litRatio, winW, winH) {
      const fc = document.createElement('canvas');
      fc.width = 128; fc.height = 256;
      const fx = fc.getContext('2d');
      fx.fillStyle = base; fx.fillRect(0, 0, 128, 256);
      fx.fillStyle = 'rgba(255,255,255,0.08)'; fx.fillRect(0, 0, 128, 8); // parapet
      const ec = document.createElement('canvas');
      ec.width = 128; ec.height = 256;
      const ex = ec.getContext('2d');
      ex.fillStyle = '#000000'; ex.fillRect(0, 0, 128, 256);
      const gapX = (128 - cols * winW) / (cols + 1), gapY = (256 - 14 - rows * winH) / (rows + 1);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const wx = gapX + col * (winW + gapX), wy = 14 + gapY + row * (winH + gapY);
          const lit = rng() < litRatio;
          fx.fillStyle = lit ? '#ffd97a' : '#14161c';
          fx.fillRect(wx, wy, winW, winH);
          if (lit) { ex.fillStyle = '#ffca6a'; ex.fillRect(wx, wy, winW, winH); }
        }
      }
      return { map: new THREE.CanvasTexture(fc), emissiveMap: new THREE.CanvasTexture(ec) };
    }
    const variants = [
      makeFacade('#8a5a40', 9, 5, 0.25, 13, 15), // terracotta
      makeFacade('#c9b896', 7, 4, 0.22, 16, 18), // cream
      makeFacade('#5f6a72', 8, 4, 0.28, 11, 14), // concrete grey
    ];
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x33363d, roughness: 0.95, metalness: 0.05 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const tints = [0xffffff, 0xffe0b8, 0xffd0a0, 0xe8c8a0, 0xd8b89a, 0xc8d8e8];
    const dummy = new THREE.Object3D();
    // Concrete base slab under the whole grid: buildings sit on plaza
    // concrete, never sunk straight into sloped grass.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(300, 0.6, 250),
      new THREE.MeshLambertMaterial({ color: 0x8a8578 }));
    slab.position.set(385, 11.8, 40);
    slab.receiveShadow = true;
    scene.add(slab);
    // Streets first (so plots can dodge them): 2 N-S, 2 E-W, 1 diagonal
    // avenue, and a plaza at the avenue / street crossing.
    const streetMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2e });
    const walkMat = new THREE.MeshLambertMaterial({ color: 0x55555c });
    function strip(w, d, x, z, ry) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), streetMat);
      st.position.set(x, 12.3, z); st.rotation.y = ry || 0; st.receiveShadow = true;
      scene.add(st);
    }
    strip(8, 180, 340, 40, 0); strip(8, 180, 440, 40, 0);
    strip(220, 8, 385, -10, 0); strip(220, 8, 385, 90, 0);
    strip(10, 220, 385, 40, 0.14); // diagonal avenue, slightly curved feel
    for (const sx of [340, 440]) for (const off of [-10.5, 10.5]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(3, 0.35, 180), walkMat);
      sw.position.set(sx + off, 12.25, 40); sw.receiveShadow = true; scene.add(sw);
    }
    for (const sz of [-10, 90]) for (const off of [-10.5, 10.5]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(220, 0.35, 3), walkMat);
      sw.position.set(385, 12.25, sz + off); sw.receiveShadow = true; scene.add(sw);
    }
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(38, 0.35, 38),
      new THREE.MeshLambertMaterial({ color: 0x8a7a5c }));
    plaza.position.set(290, 12.25, 40); plaza.receiveShadow = true; scene.add(plaza);
    // Pocket parks: green squares with a few broadleaf trees, no buildings.
    const parkSpots = [[310, 110], [470, -40]];
    const parkMat = new THREE.MeshLambertMaterial({ color: 0x2a6b2f });
    for (const [px, pz] of parkSpots) {
      const pk = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 26), parkMat);
      pk.position.set(px, 12.2, pz); pk.receiveShadow = true; scene.add(pk);
      for (let i = 0; i < 3; i++) {
        const tx = px + (rng() - 0.5) * 18, tz = pz + (rng() - 0.5) * 18;
        const th = groundHeight(tx, tz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3, 6),
          new THREE.MeshLambertMaterial({ color: 0x6b4a2f }));
        trunk.position.set(tx, th + 1.5, tz); scene.add(trunk);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(3.4, 8, 6),
          new THREE.MeshLambertMaterial({ color: 0x2f7a33 }));
        crown.position.set(tx, th + 5.2, tz); crown.scale.y = 0.8; scene.add(crown);
      }
    }
    // Street trees: deliberate rows along the sidewalks, never in the road.
    const streetTreeSpots = [];
    for (const sz of [-24, 104]) for (let k = 0; k < 5; k++) streetTreeSpots.push([300 + k * 42, sz]);
    for (const sx of [326, 454]) for (let k = 0; k < 4; k++) streetTreeSpots.push([sx, -40 + k * 52]);
    for (const [tx, tz] of streetTreeSpots) {
      const th = groundHeight(tx, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.6, 6),
        new THREE.MeshLambertMaterial({ color: 0x6b4a2f }));
      trunk.position.set(tx, th + 1.3, tz); scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(2.8 + rng() * 0.8, 8, 6),
        new THREE.MeshLambertMaterial({ color: [0x3a7a33, 0x4a8f2f, 0x5a8a35][Math.floor(rng() * 3)] }));
      crown.position.set(tx, th + 4.6, tz); crown.scale.y = 0.85; scene.add(crown);
    }
    // Buildings: jittered grid, footprint buffer (min 26 m spacing), some
    // plots left empty for air. Per building: w/d/h + slight yaw.
    const placed = [[], [], []]; // per facade variant
    const tops = []; // {x,z,topY,w,d,ry} for roof props
    function tryPlace(x, z, w, d, ht, ry) {
      if (Math.abs(x - 340) < 11 || Math.abs(x - 440) < 11) return false;
      if (Math.abs(z - -10) < 11 || Math.abs(z - 90) < 11) return false;
      // Diagonal avenue: distance to the line through (385,40), dir (0.139,0.99).
      if (Math.abs((x - 385) * 0.99 - (z - 40) * 0.139) < 10) return false;
      if (Math.hypot(x - 290, z - 40) < 26) return false; // plaza
      for (const [tx, tz] of streetTreeSpots) if (Math.hypot(x - tx, z - tz) < 9) return false;
      for (const [px, pz] of parkSpots) if (Math.hypot(x - px, z - pz) < 18) return false;
      const h = groundHeight(x, z);
      if (h < 2 || h > 45) return false;
      const v = placed[0].length + placed[1].length + placed[2].length;
      placed[v % 3].push({ x, z, h, w, d, ht, ry });
      tops.push({ x, z, topY: h + ht - 1, w, d, ry });
      return true;
    }
    for (let gx = 0; gx < 9; gx++) {
      for (let gz = 0; gz < 8; gz++) {
        if (rng() < 0.14) continue; // empty plot: air + setback variety
        const x = 260 + gx * 28 + (rng() - 0.5) * 10;
        const z = -65 + gz * 28 + (rng() - 0.5) * 10;
        const w = 9 + rng() * 9, d = 9 + rng() * 9, ht = 9 + rng() * 26;
        tryPlace(x, z, w, d, ht, (rng() - 0.5) * 0.2);
      }
    }
    // Six towers: taller, varied, one with a spire antenna.
    const towers = [[310, -40], [380, 20], [430, 120], [480, -40], [350, 110], [500, 70]];
    towers.forEach(([tx, tz], i) => {
      const h = groundHeight(tx, tz);
      const ht = 36 + rng() * 22;
      const v = placed[0].length + placed[1].length + placed[2].length;
      placed[v % 3].push({ x: tx, z: tz, h, w: 12 + rng() * 4, d: 12 + rng() * 4, ht, ry: (rng() - 0.5) * 0.1 });
      tops.push({ x: tx, z: tz, topY: h + ht - 1, w: 14, d: 14, ry: 0, tower: i === 0 });
    });
    variants.forEach((v, vi) => {
      const list = placed[vi];
      if (!list.length) return;
      const mat = new THREE.MeshStandardMaterial({
        map: v.map, emissiveMap: v.emissiveMap, emissive: 0xffc978,
        emissiveIntensity: 0.9, roughness: 0.9, metalness: 0.05,
      });
      const mesh = new THREE.InstancedMesh(geo, [mat, mat, roofMat, roofMat, mat, mat], list.length);
      list.forEach((b, i) => {
        dummy.position.set(b.x, b.h + b.ht / 2 - 1, b.z);
        dummy.rotation.set(0, b.ry, 0);
        dummy.scale.set(b.w, b.ht, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, new THREE.Color(tints[(i + vi) % tints.length]));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'city-' + vi;
      scene.add(mesh);
    });
    // Roof props: AC boxes, water tanks, antennas, sloped roof panels.
    function propMesh(geoProp, matProp, items, place) {
      if (!items.length) return;
      const m = new THREE.InstancedMesh(geoProp, matProp, items.length);
      items.forEach((it, i) => { place(it, i); m.setMatrixAt(i, dummy.matrix); });
      scene.add(m);
    }
    const acItems = [], tankItems = [], antItems = [], slopeItems = [];
    tops.forEach((t) => {
      const r = rng();
      if (r < 0.4) acItems.push(t);
      else if (r < 0.62) tankItems.push(t);
      else if (r < 0.76) antItems.push(t);
      else if (r < 0.9) slopeItems.push(t);
    });
    propMesh(new THREE.BoxGeometry(2.4, 1, 1.8),
      new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }), acItems, (t) => {
        dummy.position.set(t.x + (rng() - 0.5) * (t.w - 3), t.topY + 0.6, t.z + (rng() - 0.5) * (t.d - 3));
        dummy.rotation.set(0, t.ry, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      });
    propMesh(new THREE.CylinderGeometry(1.2, 1.2, 2.6, 10),
      new THREE.MeshLambertMaterial({ color: 0x3a4048 }), tankItems, (t) => {
        dummy.position.set(t.x + (rng() - 0.5) * (t.w - 3), t.topY + 1.4, t.z + (rng() - 0.5) * (t.d - 3));
        dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      });
    propMesh(new THREE.CylinderGeometry(0.1, 0.16, 7, 6),
      new THREE.MeshLambertMaterial({ color: 0x666666 }), antItems, (t) => {
        dummy.position.set(t.x, t.topY + 3.5, t.z);
        dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      });
    propMesh(new THREE.BoxGeometry(1, 0.4, 1),
      new THREE.MeshLambertMaterial({ color: 0x7a3a2a }), slopeItems, (t) => {
        dummy.position.set(t.x, t.topY + 0.7, t.z);
        dummy.rotation.set(0.32, t.ry, 0); dummy.scale.set(t.w * 0.9, 1, t.d * 0.9); dummy.updateMatrix();
      });
    // Spire antenna on the tallest tower.
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 16, 6),
      new THREE.MeshLambertMaterial({ color: 0x888888 }));
    const tall = tops.filter((t) => t.tower)[0];
    if (tall) { spire.position.set(tall.x, tall.topY + 8, tall.z); scene.add(spire); }
  }

  function buildRiver(scene) {
    // Flowing river (world-from-data): follows the steepest-descent line
    // from the summit highlands to the south-east coast, widening downstream
    // (6 m upstream -> 12 m at the sea). The ribbon hugs the terrain; a
    // scrolling streak texture + high specular read as flowing, sunlit water.
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#2a7a8a'; cx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) {
      cx.strokeStyle = 'rgba(255,240,200,' + (0.08 + rng() * 0.14) + ')';
      cx.lineWidth = 1 + rng() * 2;
      const x0 = rng() * 128, y0 = rng() * 128;
      cx.beginPath(); cx.moveTo(x0, y0);
      cx.lineTo(x0 + (rng() - 0.5) * 24, y0 + 30 + rng() * 30);
      cx.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    animated.riverTex = tex;
    const pts = RIVER_POINTS.map(([x, z]) => ({ x, z, y: Math.max(groundHeight(x, z), 0.6) + 0.35 }));
    const positions = [], uvs = [], indices = [];
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const w = 3 + (i / (pts.length - 1)) * 3;
      positions.push(p.x - dz * w, p.y, p.z + dx * w, p.x + dz * w, p.y, p.z - dx * w);
      if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      uvs.push(0, dist / 40, 1, dist / 40);
      if (i > 0) { const a = (i - 1) * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({
      map: tex, transparent: true, opacity: 0.92, shininess: 140, specular: 0xffe0b0,
    }));
    mesh.name = 'river';
    scene.add(mesh);
  }

  function buildRiceTerraces(scene) {
    // Terraced paddies on two hillsides: stepped plots descending the slope,
    // each with a dark rim and a reflective water top (or young green crop)
    // that catches the low sun.
    const group = new THREE.Group();
    group.name = 'terraces';
    const rimMat = new THREE.MeshLambertMaterial({ color: 0x4a5a2a });
    const waterMat = new THREE.MeshPhongMaterial({ color: 0x2f8a96, shininess: 140, specular: 0xffd9a0, transparent: true, opacity: 0.9 });
    const cropMat = new THREE.MeshLambertMaterial({ color: 0x4fae3a });
    function patch(x0, z0, x1, z1, rows, cols) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cxp = x0 + (c + 0.5) * (x1 - x0) / cols + (rng() - 0.5) * 4;
          const czp = z0 + (r + 0.5) * (z1 - z0) / rows + (rng() - 0.5) * 4;
          const h = groundHeight(cxp, czp);
          if (h < 3) continue;
          const w = (x1 - x0) / cols * 0.82, d = (z1 - z0) / rows * 0.82;
          const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), rimMat);
          rim.position.set(cxp, h + 0.4, czp);
          rim.rotation.y = (rng() - 0.5) * 0.1;
          group.add(rim);
          const top = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, d - 2),
            rng() < 0.5 ? waterMat : cropMat);
          top.rotation.x = -Math.PI / 2;
          top.rotation.z = (rng() - 0.5) * 0.1;
          top.position.set(cxp, h + 1.15, czp);
          group.add(top);
        }
      }
    }
    patch(60, 200, 200, 360, 5, 4);    // south slope, west of the river
    patch(180, -320, 330, -200, 4, 4); // north slope, right of the city shot
    scene.add(group);
  }

  function buildPlantation(scene) {
    // Palm plantation in neat rows north of the fishing village.
    const group = new THREE.Group();
    group.name = 'plantation';
    const rows = 5, cols = 8;
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.45, 6.5, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
    const crownGeo = new THREE.SphereGeometry(3, 8, 6);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0x4a9a3a });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, rows * cols);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, rows * cols);
    const dummy = new THREE.Object3D();
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = -80 + c * 22 + (rng() - 0.5) * 4, z = 330 + r * 22 + (rng() - 0.5) * 4;
        const h = groundHeight(x, z);
        dummy.position.set(x, h + 3.2, z); dummy.rotation.set(0, rng() * 6, 0);
        dummy.scale.setScalar(0.9 + rng() * 0.3); dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h + 7, z); dummy.scale.set(1, 0.55, 1); dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
        i++;
      }
    }
    trunks.count = crowns.count = i;
    group.add(trunks, crowns);
    scene.add(group);
  }

  function buildHamlet(scene) {
    // Second fishing hamlet on the north coast: 8 houses + 2 boats at shore.
    const group = new THREE.Group();
    group.name = 'hamlet';
    const wallCols = [0xe8dcc8, 0xf2e6d0, 0xdfe8e2, 0xf0d9c0];
    const roofCols = [0xc0392b, 0x2b6cb0, 0xd97706, 0x7a4a21];
    let placed = 0, guard = 0;
    while (placed < 8 && guard++ < 300) {
      const x = -140 + rng() * 280, z = -480 + rng() * 100;
      const h = groundHeight(x, z);
      if (h < 1.5 || h > 12) continue;
      if (distToRiver(x, z) < 20) continue;
      const house = new THREE.Group();
      const w = 7 + rng() * 4, d = 6 + rng() * 3, ht = 4 + rng() * 2;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, ht, d),
        new THREE.MeshLambertMaterial({ color: wallCols[placed % wallCols.length] }));
      walls.position.y = ht / 2;
      walls.castShadow = true;
      house.add(walls);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.4, 4),
        new THREE.MeshLambertMaterial({ color: roofCols[placed % roofCols.length] }));
      roof.position.y = ht + 1.7;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      house.add(roof);
      house.position.set(x, h, z);
      house.rotation.y = rng() * Math.PI;
      group.add(house);
      placed++;
    }
    for (let i = 0; i < 2; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 3.2),
        new THREE.MeshLambertMaterial({ color: [0x2b6cb0, 0xd97706][i] }));
      hull.position.y = 0.6;
      boat.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6.5, 6),
        new THREE.MeshLambertMaterial({ color: 0xdddddd }));
      mast.position.y = 4.2;
      boat.add(mast);
      boat.position.set(-80 + i * 90, 0.4, -520);
      boat.rotation.y = 0.5 + i;
      group.add(boat);
    }
    scene.add(group);
  }

  function buildSeaBoats(scene) {
    // Sailing boats out at sea, bobbing gently (animated in updateWorld).
    const group = new THREE.Group();
    group.name = 'sea-boats';
    const spots = [[-600, 750], [-300, 900], [500, 800], [1000, -150]];
    const boats = [];
    spots.forEach(([bx, bz], i) => {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(11, 2, 3.4),
        new THREE.MeshLambertMaterial({ color: [0xc0392b, 0x2b6cb0, 0xe8e2d4, 0xd97706][i] }));
      hull.position.y = 0.6;
      boat.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 7, 6),
        new THREE.MeshLambertMaterial({ color: 0xdddddd }));
      mast.position.y = 4.5;
      boat.add(mast);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 5.5),
        new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      sail.position.set(1.6, 4.6, 0);
      boat.add(sail);
      boat.position.set(bx, 0.4, bz);
      boat.rotation.y = rng() * Math.PI * 2;
      boat.userData.phase = rng() * Math.PI * 2;
      group.add(boat);
      boats.push(boat);
    });
    animated.seaBoats = boats;
    scene.add(group);
  }

  function buildLighthouse(scene) {
    // Mercusuar Pulau Karang: striped tower + rotating beam (fake light,
    // no extra PointLight — the beam cone + emissive lamp carry it).
    const group = new THREE.Group();
    group.name = 'lighthouse';
    const kx = 1150, kz = 560;
    const gy = groundHeight(kx, kz);
    const sc = document.createElement('canvas');
    sc.width = 64; sc.height = 256;
    const sx = sc.getContext('2d');
    for (let i = 0; i < 6; i++) {
      sx.fillStyle = i % 2 ? '#c0392b' : '#f5f0e6';
      sx.fillRect(0, i * 43, 64, 43);
    }
    const stripeTex = new THREE.CanvasTexture(sc);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 6.5, 42, 12),
      new THREE.MeshLambertMaterial({ map: stripeTex })
    );
    tower.position.set(kx, gy + 21, kz);
    tower.castShadow = true;
    group.add(tower);
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 2.5, 12),
      new THREE.MeshLambertMaterial({ color: 0x222222 }));
    gallery.position.set(kx, gy + 43, kz);
    group.add(gallery);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 6, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
    lamp.position.set(kx, gy + 47, kz);
    group.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.5, 4, 10),
      new THREE.MeshLambertMaterial({ color: 0x222222 }));
    cap.position.set(kx, gy + 52, kz);
    group.add(cap);
    // Rotating beam: two opposite additive cones on a pivot at the lamp.
    const pivot = new THREE.Group();
    pivot.position.set(kx, gy + 47, kz);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe9a0, transparent: true, opacity: 0.20,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    for (const dir of [1, -1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(16, 260, 12, 1, true), beamMat);
      cone.rotation.z = dir * Math.PI / 2;
      cone.position.x = dir * 130;
      pivot.add(cone);
    }
    group.add(pivot);
    animated.beamPivot = pivot;
    scene.add(group);
    return group;
  }

  function buildVillage(scene) {
    // Fishing village on Pulau Arunika's south coast + harbour with boats.
    const group = new THREE.Group();
    group.name = 'village';
    const wallCols = [0xe8dcc8, 0xf2e6d0, 0xdfe8e2, 0xf0d9c0];
    const roofCols = [0xc0392b, 0x2b6cb0, 0xd97706, 0x7a4a21];
    let placed = 0, guard = 0;
    while (placed < 16 && guard++ < 400) {
      const x = -280 + rng() * 560, z = 380 + rng() * 140;
      const h = groundHeight(x, z);
      if (h < 1.5 || h > 12) continue;
      if (distToRiver(x, z) < 20) continue;
      const house = new THREE.Group();
      const w = 7 + rng() * 4, d = 6 + rng() * 3, ht = 4 + rng() * 2;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, ht, d),
        new THREE.MeshLambertMaterial({ color: wallCols[placed % wallCols.length] }));
      walls.position.y = ht / 2;
      walls.castShadow = true;
      house.add(walls);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.4, 4),
        new THREE.MeshLambertMaterial({ color: roofCols[placed % roofCols.length] }));
      roof.position.y = ht + 1.7;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      house.add(roof);
      house.position.set(x, h, z);
      house.rotation.y = rng() * Math.PI;
      group.add(house);
      placed++;
    }
    // Pier + six boats in the bay + container stacks at the quay.
    const pier = new THREE.Mesh(new THREE.BoxGeometry(60, 1.2, 6),
      new THREE.MeshLambertMaterial({ color: 0x8a6a45 }));
    pier.position.set(60, 1.2, 470);
    group.add(pier);
    for (let i = 0; i < 6; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(11, 2, 3.4),
        new THREE.MeshLambertMaterial({ color: [0xc0392b, 0x2b6cb0, 0xe8e2d4, 0xd97706, 0x1f6b2e, 0x7a4a21][i] }));
      hull.position.y = 0.6;
      boat.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 7, 6),
        new THREE.MeshLambertMaterial({ color: 0xdddddd }));
      mast.position.y = 4.5;
      boat.add(mast);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 5.5),
        new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      sail.position.set(1.6, 4.6, 0);
      boat.add(sail);
      boat.position.set(-90 + i * 55, 0.4, 495 + (i % 2) * 22);
      boat.rotation.y = 0.4 + i * 0.5;
      group.add(boat);
    }
    const contCols = [0xc0392b, 0x2b6cb0, 0xd97706, 0x1f6b2e];
    for (let i = 0; i < 6; i++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(9, 3.2, 3.2),
        new THREE.MeshLambertMaterial({ color: contCols[i % contCols.length] }));
      box.position.set(120 + (i % 3) * 11, 2.2 + Math.floor(i / 3) * 3.4, 480 + (i % 2) * 6);
      box.castShadow = true;
      group.add(box);
    }
    scene.add(group);
  }

  function buildVolcanoFx(scene) {
    // Pulau Api ERUPTING, not just smoking: a pulsing lava lake in the
    // crater, glowing lava ribbons running down the flanks, a thick ash
    // column, flying embers, and a warm point light + glow sprite so the
    // whole summit lights up against the dusk sky. Emissive + light
    // particles only — no heavy simulation, 60fps safe.
    const group = new THREE.Group();
    group.name = 'volcano-fx';
    const rimY = groundHeight(VOLCANO.x, VOLCANO.z) + 4;
    // Jagged caldera rim: dark volcanic rock spikes ringing the crater —
    // no flat floating donut. Cracked basalt colour, varied heights.
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x2a2320 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      const rr = 56 + rng() * 16;
      const rx = VOLCANO.x + Math.cos(a) * rr, rz = VOLCANO.z + Math.sin(a) * rr;
      const rh = 8 + rng() * 14;
      const rock = new THREE.Mesh(new THREE.ConeGeometry(6 + rng() * 6, rh, 5), rockMat);
      rock.position.set(rx, rimY + rh / 2 - 4, rz);
      rock.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
      group.add(rock);
    }
    // Dark crater bowl under the rim.
    const bowl = new THREE.Mesh(new THREE.CircleGeometry(56, 28),
      new THREE.MeshLambertMaterial({ color: 0x241c18 }));
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.set(VOLCANO.x, rimY - 3, VOLCANO.z);
    group.add(bowl);
    // Lava lake INSIDE the crater: radial glow gradient — white-yellow hot
    // centre -> orange -> cold black crust at the rim.
    const lcv2 = document.createElement('canvas');
    lcv2.width = 256; lcv2.height = 256;
    const lcx = lcv2.getContext('2d');
    const lg = lcx.createRadialGradient(128, 128, 4, 128, 128, 128);
    lg.addColorStop(0, '#fff7cc');
    lg.addColorStop(0.3, '#ffb03a');
    lg.addColorStop(0.6, '#ff6a00');
    lg.addColorStop(0.85, '#3a0a00');
    lg.addColorStop(1, '#120402');
    lcx.fillStyle = lg; lcx.fillRect(0, 0, 256, 256);
    const lakeMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lcv2) });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(30, 28), lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(VOLCANO.x, rimY - 12, VOLCANO.z);
    group.add(lake);
    animated.lavaLakeMat = null; // gradient texture carries the glow now
    // Bubbling blobs on the lake surface.
    animated.lavaBubbles = [];
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(2.2 + rng() * 2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb03a }));
      const a = rng() * Math.PI * 2, rr = rng() * 20;
      b.position.set(VOLCANO.x + Math.cos(a) * rr, rimY - 11, VOLCANO.z + Math.sin(a) * rr);
      b.scale.y = 0.6;
      b.userData.phase = rng() * Math.PI * 2;
      group.add(b);
      animated.lavaBubbles.push(b);
    }
    // Glowing lava spots on the upper flank so the volcano reads as live.
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e });
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2, rr = 40 + rng() * 55;
      const lx = VOLCANO.x + Math.cos(a) * rr, lz = VOLCANO.z + Math.sin(a) * rr;
      const spot = new THREE.Mesh(new THREE.SphereGeometry(3 + rng() * 3, 8, 8), lavaMat);
      spot.position.set(lx, groundHeight(lx, lz) + 2, lz);
      spot.scale.y = 0.4;
      group.add(spot);
    }
    // Lava flows: three glowing ribbons down the flanks, scrolling texture
    // for the flow animation, reaching the foot of the mountain.
    const lcv = document.createElement('canvas');
    lcv.width = 64; lcv.height = 128;
    const lx2 = lcv.getContext('2d');
    lx2.fillStyle = '#7a1500'; lx2.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 26; i++) {
      lx2.strokeStyle = ['#ff6a00', '#ffb03a', '#ff3a00'][i % 3];
      lx2.globalAlpha = 0.5 + rng() * 0.5;
      lx2.lineWidth = 2 + rng() * 4;
      const x0 = 8 + rng() * 48;
      lx2.beginPath(); lx2.moveTo(x0, 0);
      lx2.lineTo(x0 + (rng() - 0.5) * 14, 128);
      lx2.stroke();
    }
    lx2.globalAlpha = 1;
    const lavaTex = new THREE.CanvasTexture(lcv);
    lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
    lavaTex.repeat.set(1, 3);
    animated.lavaTex = lavaTex;
    const flowMat = new THREE.MeshBasicMaterial({ map: lavaTex, transparent: true, opacity: 0.96 });
    const flowDirs = [0.15, 1.1]; // 2 thin crack-flows: NE (toward home), SE
    flowDirs.forEach((ang, fi) => {
      const pts = [];
      for (let s = 0; s <= 8; s++) {
        const r = 55 + s * 32;
        const meander = Math.sin(s * 0.9 + fi * 2.1) * 14;
        const px = VOLCANO.x + Math.cos(ang) * r - Math.sin(ang) * meander;
        const pz = VOLCANO.z + Math.sin(ang) * r + Math.cos(ang) * meander;
        pts.push({ x: px, z: pz, y: groundHeight(px, pz) + 0.7 });
      }
      const positions = [], uvs = [], indices = [];
      pts.forEach((p, i) => {
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        let dx = next.x - prev.x, dz = next.z - prev.z;
        const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
        const w = 1.5 + (i / (pts.length - 1)) * 1.5; // thin crack, widens slightly downhill
        positions.push(p.x - dz * w, p.y, p.z + dx * w, p.x + dz * w, p.y, p.z - dx * w);
        uvs.push(0, i / 2, 1, i / 2);
        if (i > 0) { const a = (i - 1) * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      });
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g2.setIndex(indices);
      g2.computeVertexNormals();
      group.add(new THREE.Mesh(g2, flowMat));
    });
    // Warm light from the crater + a big additive glow sprite: the lava
    // lights the rock around it, dramatic against the dusk sky.
    const lavaLight = new THREE.PointLight(0xff7a2c, 900, 1000, 1.6);
    lavaLight.position.set(VOLCANO.x, rimY + 40, VOLCANO.z);
    group.add(lavaLight);
    animated.lavaLight = lavaLight;
    const gcv = document.createElement('canvas');
    gcv.width = 128; gcv.height = 128;
    const gx = gcv.getContext('2d');
    const gg = gx.createRadialGradient(64, 64, 2, 64, 64, 64);
    gg.addColorStop(0, 'rgba(255,150,50,0.85)');
    gg.addColorStop(0.5, 'rgba(255,90,20,0.3)');
    gg.addColorStop(1, 'rgba(255,90,20,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(gcv), transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.position.set(VOLCANO.x, rimY + 20, VOLCANO.z);
    glow.scale.set(300, 220, 1);
    group.add(glow);
    animated.lavaGlow = glow;
    // Eruption column: bigger, thicker smoke + a separate dark ash plume.
    function smokePoints(n, size, color, opacity, speed, spreadBase) {
      const pos = new Float32Array(n * 3);
      const seeds = [];
      for (let i = 0; i < n; i++) {
        seeds.push({ a: rng() * Math.PI * 2, r: rng() * 26, y: rng() * 150, s: speed * (0.7 + rng() * 0.6) });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const scv = document.createElement('canvas');
      scv.width = 64; scv.height = 64;
      const sx = scv.getContext('2d');
      const sg = sx.createRadialGradient(32, 32, 2, 32, 32, 32);
      sg.addColorStop(0, 'rgba(255,255,255,0.85)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      sx.fillStyle = sg; sx.fillRect(0, 0, 64, 64);
      const mat = new THREE.PointsMaterial({ color, size, map: new THREE.CanvasTexture(scv), transparent: true, opacity, sizeAttenuation: true, depthWrite: false });
      const points = new THREE.Points(geo, mat);
      points.userData.seeds = seeds;
      points.userData.baseY = rimY;
      points.userData.spreadBase = spreadBase;
      group.add(points);
      return points;
    }
    animated.smoke = smokePoints(130, 22, 0x9a938c, 0.65, 8, 26);
    animated.ash = smokePoints(40, 11, 0x3a3340, 0.7, 16, 14);
    // Flying embers: bright sparks arcing out of the crater.
    const EN = 50;
    const epos = new Float32Array(EN * 3);
    const eseeds = [];
    for (let i = 0; i < EN; i++) {
      eseeds.push({ a: rng() * Math.PI * 2, sp: 0.25 + rng() * 0.5, ph: rng() });
    }
    const egeo = new THREE.BufferGeometry();
    egeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
    const embers = new THREE.Points(egeo, new THREE.PointsMaterial({
      color: 0xffa040, size: 3.2, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    embers.userData.seeds = eseeds;
    embers.userData.baseY = rimY;
    group.add(embers);
    animated.embers = embers;
    scene.add(group);
    return group;
  }

  function buildBirds(scene) {
    // Three flocks circling above the islands, wings flapping.
    const group = new THREE.Group();
    group.name = 'birds';
    const mat = new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide });
    const centres = [
      { x: -300, z: 300, y: 130, r: 90 },
      { x: 600, z: -300, y: 150, r: 110 },
      { x: 100, z: 900, y: 120, r: 80 },
      { x: 400, z: 100, y: 140, r: 100 },   // over Kota Arunika
      { x: -1400, z: -300, y: 230, r: 130 }, // circling the volcano
    ];
    centres.forEach((c, fi) => {
      const flock = new THREE.Group();
      flock.userData = { ...c, phase: fi * 2.1 };
      for (let i = 0; i < 6; i++) {
        const bird = new THREE.Group();
        const wgeo = new THREE.PlaneGeometry(2.6, 0.8);
        const wl = new THREE.Mesh(wgeo, mat);
        wl.position.x = -1.3;
        const wr = new THREE.Mesh(wgeo, mat);
        wr.position.x = 1.3;
        bird.add(wl, wr);
        bird.userData = { wl, wr, off: i * 0.9 };
        flock.add(bird);
      }
      group.add(flock);
      animated.birds.push(flock);
    });
    scene.add(group);
    return group;
  }

  function buildSky(scene) {
    // GOLDEN HOUR sky dome (canvas gradient), warm fog, low amber sun.
    // Zenith dusky blue -> orange band -> gold horizon -> dark below.
    const cv = document.createElement('canvas');
    cv.width = 4; cv.height = 512;
    const cx = cv.getContext('2d');
    const grad = cx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#1e3a5f');
    grad.addColorStop(0.28, '#7a4a68');
    grad.addColorStop(0.40, '#c65a3a');
    grad.addColorStop(0.50, '#f08a3e');
    grad.addColorStop(0.56, '#ffc978');
    grad.addColorStop(1.0, '#2a1f3a');
    cx.fillStyle = grad; cx.fillRect(0, 0, 4, 512);
    const skyTex = new THREE.CanvasTexture(cv);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4800, 24, 14),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(dome);
    // Aerial perspective: exponential amber-pink fog — far islands and
    // mountains fade into the horizon instead of staying razor sharp.
    scene.fog = new THREE.FogExp2(0xe8a080, 0.00022);
    // Warm key : cool fill ~4:1 (gamedev-lighting): peach-orange sky above,
    // golden bounce below; a faint cool rim from the opposite side so
    // subjects separate from the background.
    const hemi = new THREE.HemisphereLight(0xffc890, 0x8a6a3a, 0.7);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffb36b, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -110; sun.shadow.camera.right = 110;
    sun.shadow.camera.top = 110; sun.shadow.camera.bottom = -110;
    sun.shadow.camera.near = 50; sun.shadow.camera.far = 2200;
    sun.shadow.bias = -0.0006;
    sun.position.set(1400, 420, 650);
    scene.add(sun);
    scene.add(sun.target);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 0.35);
    rim.position.set(-900, 500, -800);
    scene.add(rim);
    scene.add(rim.target);
    animated.sun = sun; animated.sunTarget = sun.target;
    // Sun glow: big warm radial sprite low in the west, sun disc inside it.
    const gv = document.createElement('canvas');
    gv.width = 128; gv.height = 128;
    const gx = gv.getContext('2d');
    const rg = gx.createRadialGradient(64, 64, 2, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,240,190,1)');
    rg.addColorStop(0.35, 'rgba(255,180,90,0.55)');
    rg.addColorStop(1, 'rgba(255,180,90,0)');
    gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(gv), transparent: true, fog: false, depthWrite: false,
    }));
    glow.position.set(2800, 650, 1300);
    glow.scale.set(1100, 1100, 1);
    scene.add(glow);
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(42, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }));
    sunDisc.position.set(2800, 650, 1300);
    scene.add(sunDisc);
    return { sun, hemi };
  }

  // --- per-frame animation ---------------------------------------------------
  function updateWorld(dt, t, planePos) {
    if (animated.clouds) {
      animated.clouds.children.forEach((cl) => {
        if (cl.userData.drift) {
          cl.position.x += cl.userData.drift * dt;
          if (cl.position.x > 1800) cl.position.x = -1800;
        }
      });
    }
    if (animated.seaTex) animated.seaTex.offset.x += dt * 0.0016;
    if (animated.smoke) {
      const pts = animated.smoke;
      const pos = pts.geometry.attributes.position;
      pts.userData.seeds.forEach((s, i) => {
        const y = pts.userData.baseY + ((s.y + t * s.s) % 150);
        const spread = 6 + (y - pts.userData.baseY) * 0.35;
        pos.setXYZ(i,
          VOLCANO.x + Math.cos(s.a) * s.r * (spread / 26) + Math.sin(t * 0.3 + i) * 4,
          y,
          VOLCANO.z + Math.sin(s.a) * s.r * (spread / 26));
      });
      pos.needsUpdate = true;
    }
    animated.birds.forEach((flock) => {
      const c = flock.userData;
      const a = t * 0.12 + c.phase;
      flock.position.set(c.x + Math.cos(a) * c.r, c.y + Math.sin(t * 0.5 + c.phase) * 6, c.z + Math.sin(a) * c.r);
      flock.rotation.y = -a;
      flock.children.forEach((bird, i) => {
        const flap = Math.sin(t * 9 + bird.userData.off) * 0.55;
        bird.userData.wl.rotation.y = flap;
        bird.userData.wr.rotation.y = -flap;
        const ang = (i / flock.children.length) * Math.PI * 2;
        bird.position.set(Math.cos(ang) * 14, Math.sin(ang * 2 + t) * 2, Math.sin(ang) * 14);
        bird.rotation.y = -ang;
      });
    });
    if (animated.beamPivot) animated.beamPivot.rotation.y = t * 0.5;
    // Shadow frustum follows the plane so the shadow stays crisp.
    // Low golden-hour sun: long shadows from a shallow angle.
    if (animated.sun && planePos) {
      animated.sun.position.set(planePos.x + 760, planePos.y + 260, planePos.z + 430);
      animated.sunTarget.position.copy(planePos);
    }
    // Flowing water + lava: scrolling streak textures (TIME-driven).
    if (animated.riverTex) animated.riverTex.offset.y -= dt * 0.03;
    if (animated.lavaTex) animated.lavaTex.offset.y -= dt * 0.22;
    // Lava light + glow pulse with the eruption.
    if (animated.lavaLight) animated.lavaLight.intensity = 700 + Math.sin(t * 2.1) * 250 + Math.sin(t * 5.3) * 100;
    if (animated.lavaGlow) animated.lavaGlow.material.opacity = 0.38 + Math.sin(t * 2.1) * 0.12;
    if (animated.lavaBubbles) animated.lavaBubbles.forEach((b) => {
      const s = 1 + Math.sin(t * 3 + b.userData.phase) * 0.35;
      b.scale.set(s, s * 0.6, s);
    });
    // Embers arc out of the crater and fall back; ash rises fast and dark.
    if (animated.embers) {
      const e = animated.embers;
      const pos = e.geometry.attributes.position;
      e.userData.seeds.forEach((s, i) => {
        const life = (t * s.sp + s.ph) % 1;
        const y = e.userData.baseY + life * 130;
        const spread = 4 + life * 55;
        pos.setXYZ(i,
          VOLCANO.x + Math.cos(s.a + life * 2.2) * spread,
          y,
          VOLCANO.z + Math.sin(s.a + life * 2.2) * spread);
      });
      pos.needsUpdate = true;
      e.material.opacity = 0.55 + Math.sin(t * 7) * 0.25;
    }
    if (animated.ash) {
      const pts = animated.ash;
      const pos = pts.geometry.attributes.position;
      pts.userData.seeds.forEach((s, i) => {
        const y = pts.userData.baseY + ((s.y + t * s.s) % 170);
        const spread = 4 + (y - pts.userData.baseY) * 0.4;
        pos.setXYZ(i,
          VOLCANO.x + Math.cos(s.a) * s.r * (spread / 14) + Math.sin(t * 0.3 + i) * 4,
          y,
          VOLCANO.z + Math.sin(s.a) * s.r * (spread / 14));
      });
      pos.needsUpdate = true;
    }
    // Faint lightning flicker inside the storm cell.
    if (animated.stormFlash) {
      animated.stormFlashT -= dt;
      if (animated.stormFlashT <= 0) {
        // Deterministic re-arm (rng-style time hash, not Math.random) so
        // screenshots stay repeatable.
        animated.stormFlashT = 3 + ((Math.sin(t * 0.37) * 0.5 + 0.5) * 6);
        animated.stormFlash.material.opacity = 0.6;
      } else {
        animated.stormFlash.material.opacity *= Math.pow(0.02, dt);
      }
    }
    // Sea boats bob gently.
    if (animated.seaBoats) animated.seaBoats.forEach((b) => {
      b.position.y = 0.4 + Math.sin(t * 0.9 + b.userData.phase) * 0.35;
      b.rotation.z = Math.sin(t * 0.7 + b.userData.phase) * 0.04;
      b.rotation.x = Math.sin(t * 0.8 + b.userData.phase + 1) * 0.03;
    });
    // Canopy wind: roots fixed, tips move — slow sway + fast flutter,
    // neighbours in phase because the noise is world TIME, not per-frame.
    for (const sw of treeSway) {
      sw.list.forEach((p, i) => {
        swayDummy.position.set(p.x, p.h + sw.canY * p.s, p.z);
        swayDummy.rotation.set(
          Math.sin(t * 0.7 + p.phase) * 0.02, p.ry,
          Math.sin(t * 2.3 + p.phase * 1.7) * 0.012);
        swayDummy.scale.set(p.s, p.s * p.sy, p.s);
        swayDummy.updateMatrix();
        sw.mesh.setMatrixAt(i, swayDummy.matrix);
      });
      sw.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  window.ARUNIKA = window.ARUNIKA || {};
  window.ARUNIKA.terrain = {
    ISLANDS, VOLCANO, RUNWAY, RING_COURSE, BEACONS, STORM, STORM_GATES, VOLCANO_GATES, DROP_ZONE,
    groundHeight, buildTerrain, buildRunway, buildRings, buildStormGates, buildVolcanoGates,
    buildCanyonGates, buildBeacons, buildDropZone, buildClouds, buildVegetation, buildVillage, buildCity,
    buildLighthouse, buildVolcanoFx, buildBirds, buildSky, buildRiver, buildRiceTerraces,
    buildPlantation, buildHamlet, buildSeaBoats, updateWorld,
    CANYON_GATES, REFUEL_RING,
  };
})();
