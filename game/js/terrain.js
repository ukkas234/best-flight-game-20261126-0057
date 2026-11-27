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
      const c = terrainColor(h, x, z);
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

    // Sea: big plane with a subtle canvas speckle texture, slow drift.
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
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(7000, 7000),
      new THREE.MeshPhongMaterial({ map: tex, transparent: true, opacity: 0.92, shininess: 90, specular: 0xffc890 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = 0;
    sea.name = 'sea';
    sea.receiveShadow = true;
    scene.add(sea);

    // Beach foam: a thin pale ring hugging each island's waterline.
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    for (const isl of ISLANDS) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(isl.r * 0.98, isl.r * 1.04, 56), foamMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(isl.x, 0.35, isl.z);
      scene.add(ring);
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
      const nxt = RING_COURSE[(i + 1) % RING_COURSE.length];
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
      const nxt = STORM_GATES[(i + 1) % STORM_GATES.length];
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
      const nxt = VOLCANO_GATES[(i + 1) % VOLCANO_GATES.length];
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

  function buildClouds(scene) {
    const group = new THREE.Group();
    group.name = 'clouds';
    // One warm-white material for every puff: the low golden-hour sun does
    // the shading. (A separate dark "belly" material read as dirty grey.)
    const puff = new THREE.MeshLambertMaterial({ color: 0xffe9c9, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 46; i++) {
      const cl = new THREE.Group();
      const n = 3 + Math.floor(rng() * 3);
      for (let j = 0; j < n; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(14 + rng() * 16, 10, 8), puff);
        s.position.set((rng() - 0.5) * 60, (rng() - 0.5) * 8, (rng() - 0.5) * 26);
        s.scale.y = 0.4;
        if (j === 0) { s.scale.setScalar(0.75); s.position.y -= 7; s.scale.y = 0.3; }
        cl.add(s);
      }
      cl.position.set((rng() - 0.5) * 3400, 170 + rng() * 120, (rng() - 0.5) * 3400);
      cl.userData.drift = 1.5 + rng() * 2.5;
      group.add(cl);
    }
    // The storm cell: a tight knot of dark clouds over the storm zone.
    const dark = new THREE.MeshLambertMaterial({ color: 0x4a5568, transparent: true, opacity: 0.95 });
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(22 + rng() * 22, 10, 8), dark);
      s.position.set(STORM.x + (rng() - 0.5) * 420, 130 + rng() * 60, STORM.z + (rng() - 0.5) * 420);
      s.scale.y = 0.5;
      group.add(s);
    }
    scene.add(group);
    animated.clouds = group;
    return group;
  }

  function buildVegetation(scene) {
    // ~650 low-poly trees, instanced (two draw calls): trunks + canopies.
    const spots = [];
    let guard = 0;
    while (spots.length < 650 && guard++ < 20000) {
      const x = (rng() - 0.5) * 3400, z = (rng() - 0.5) * 3400;
      const h = groundHeight(x, z);
      if (h < 2 || h > 34) continue;
      // Keep the airfield clear: strip + both sides + the west final approach.
      if (x > -450 && x < 260 && Math.abs(z - RUNWAY.z) < 130) continue;
      if (Math.hypot(x - DROP_ZONE.x, z - DROP_ZONE.z) < 60) continue;
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 0.7) continue;
      spots.push({ x, z, h, s: 0.8 + rng() * 0.9, r: rng() * Math.PI * 2 });
    }
    const dummy = new THREE.Object3D();
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 3.2, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const canGeo = new THREE.ConeGeometry(3.4, 9, 7);
    const canMat = new THREE.MeshLambertMaterial({ color: 0x1f6b2e });
    const cans = new THREE.InstancedMesh(canGeo, canMat, spots.length);
    spots.forEach((p, i) => {
      dummy.position.set(p.x, p.h + 1.6 * p.s, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, p.h + (3.2 + 4.2) * p.s, p.z);
      dummy.updateMatrix();
      cans.setMatrixAt(i, dummy.matrix);
    });
    trunks.castShadow = true; cans.castShadow = true;
    scene.add(trunks); scene.add(cans);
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
      const nxt = CANYON_GATES[(i + 1) % CANYON_GATES.length];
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
    group.userData.gates = gates;
    group.userData.refuel = refuel;
    scene.add(group);
    return group;
  }

  function buildCity(scene) {
    // Kota Arunika: a dense hillside town east of the airfield, one
    // InstancedMesh (one draw call). Facade canvas + emissive window canvas
    // so the windows glow warm at golden hour without any extra lights.
    const fc = document.createElement('canvas');
    fc.width = 128; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#2e3138'; fx.fillRect(0, 0, 128, 256);
    fx.fillStyle = '#3a3e46'; fx.fillRect(0, 0, 128, 10); // roofline band
    const ec = document.createElement('canvas');
    ec.width = 128; ec.height = 256;
    const ex = ec.getContext('2d');
    ex.fillStyle = '#000000'; ex.fillRect(0, 0, 128, 256);
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 5; col++) {
        const wx = 10 + col * 23, wy = 22 + row * 25;
        const lit = rng() < 0.55;
        fx.fillStyle = lit ? '#ffd97a' : '#14161c';
        fx.fillRect(wx, wy, 13, 15);
        if (lit) { ex.fillStyle = '#ffca6a'; ex.fillRect(wx, wy, 13, 15); }
      }
    }
    const facadeTex = new THREE.CanvasTexture(fc);
    const emissiveTex = new THREE.CanvasTexture(ec);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: facadeTex, emissiveMap: emissiveTex, emissive: 0xffc978,
      emissiveIntensity: 0.9, roughness: 0.9, metalness: 0.05,
    });
    // Street grid on the plateau (dark strips between the building blocks).
    const streetMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2e });
    for (const sx of [340, 440]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 180), streetMat);
      st.position.set(sx, 12.3, 40);
      st.receiveShadow = true;
      scene.add(st);
    }
    for (const sz of [-10, 90]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(220, 0.4, 8), streetMat);
      st.position.set(385, 12.3, sz);
      st.receiveShadow = true;
      scene.add(st);
    }
    const N = 64;
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const dummy = new THREE.Object3D();
    const tints = [0xffffff, 0xffe0b8, 0xffd0a0, 0xe8c8a0, 0xd8b89a, 0xc8d8e8];
    let placed = 0;
    // Jittered grid blocks (streets stay clear), then 6 tall towers.
    for (let gx = 0; gx < 9 && placed < N - 6; gx++) {
      for (let gz = 0; gz < 8 && placed < N - 6; gz++) {
        const x = 260 + gx * 28 + (rng() - 0.5) * 8;
        const z = -65 + gz * 28 + (rng() - 0.5) * 8;
        if (Math.abs(x - 340) < 9 || Math.abs(x - 440) < 9) continue;
        if (Math.abs(z - -10) < 9 || Math.abs(z - 90) < 9) continue;
        const h = groundHeight(x, z);
        if (h < 2 || h > 45) continue;
        const w = 10 + rng() * 8, d = 10 + rng() * 8, ht = 10 + rng() * 22;
        dummy.position.set(x, h + ht / 2 - 1, z);
        dummy.rotation.set(0, rng() < 0.5 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(w, ht, d);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed, dummy.matrix);
        mesh.setColorAt(placed, new THREE.Color(tints[placed % tints.length]));
        placed++;
      }
    }
    const towers = [[310, -40], [380, 20], [430, 120], [480, -40], [350, 110], [500, 70]];
    towers.forEach(([tx, tz], i) => {
      if (placed >= N) return;
      const h = groundHeight(tx, tz);
      const ht = 36 + rng() * 12;
      dummy.position.set(tx, h + ht / 2 - 1, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(14, ht, 14);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      mesh.setColorAt(placed, new THREE.Color(tints[(placed + i) % tints.length]));
      placed++;
    });
    mesh.count = placed;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'city';
    scene.add(mesh);
    return mesh;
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
    // Glowing crater rim + a rising smoke column (points, animated).
    const group = new THREE.Group();
    group.name = 'volcano-fx';
    const rimY = groundHeight(VOLCANO.x, VOLCANO.z) + 4;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(62, 7, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xff5a1e }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(VOLCANO.x, rimY, VOLCANO.z);
    group.add(rim);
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
    const N = 70;
    const pos = new Float32Array(N * 3);
    const seeds = [];
    for (let i = 0; i < N; i++) {
      seeds.push({ a: rng() * Math.PI * 2, r: rng() * 26, y: rng() * 150, s: 6 + rng() * 9 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Soft round puffs, not squares: a radial-gradient sprite map so the
    // column reads as smoke instead of grey confetti (screenshot v2d).
    const scv = document.createElement('canvas');
    scv.width = 64; scv.height = 64;
    const sx = scv.getContext('2d');
    const sg = sx.createRadialGradient(32, 32, 2, 32, 32, 32);
    sg.addColorStop(0, 'rgba(255,255,255,0.85)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sx.fillStyle = sg; sx.fillRect(0, 0, 64, 64);
    const smokeTex = new THREE.CanvasTexture(scv);
    const mat = new THREE.PointsMaterial({ color: 0x9a938c, size: 14, map: smokeTex, transparent: true, opacity: 0.5, sizeAttenuation: true, depthWrite: false });
    const points = new THREE.Points(geo, mat);
    points.userData.seeds = seeds;
    points.userData.baseY = rimY;
    group.add(points);
    animated.smoke = points;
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
    grad.addColorStop(0.0, '#274b7d');
    grad.addColorStop(0.30, '#b06a55');
    grad.addColorStop(0.42, '#e8935a');
    grad.addColorStop(0.52, '#f7a94f');
    grad.addColorStop(0.56, '#ffc978');
    grad.addColorStop(1.0, '#2a1f3a');
    cx.fillStyle = grad; cx.fillRect(0, 0, 4, 512);
    const skyTex = new THREE.CanvasTexture(cv);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4800, 24, 14),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(dome);
    scene.fog = new THREE.Fog(0xe89a5e, 900, 4600);
    const hemi = new THREE.HemisphereLight(0xffd9a0, 0x4a3626, 0.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffb36b, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -110; sun.shadow.camera.right = 110;
    sun.shadow.camera.top = 110; sun.shadow.camera.bottom = -110;
    sun.shadow.camera.near = 50; sun.shadow.camera.far = 2200;
    sun.shadow.bias = -0.0006;
    sun.position.set(1400, 420, 650);
    scene.add(sun);
    scene.add(sun.target);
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
  }

  window.ARUNIKA = window.ARUNIKA || {};
  window.ARUNIKA.terrain = {
    ISLANDS, VOLCANO, RUNWAY, RING_COURSE, BEACONS, STORM, STORM_GATES, VOLCANO_GATES, DROP_ZONE,
    groundHeight, buildTerrain, buildRunway, buildRings, buildStormGates, buildVolcanoGates,
    buildCanyonGates, buildBeacons, buildDropZone, buildClouds, buildVegetation, buildVillage, buildCity,
    buildLighthouse, buildVolcanoFx, buildBirds, buildSky, updateWorld,
    CANYON_GATES, REFUEL_RING,
  };
})();
