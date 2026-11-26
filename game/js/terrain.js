/* terrain.js — procedural Nusantara archipelago: islands, sea, runway, clouds.
   One job: build the world and answer groundHeight(x, z). Deterministic seed. */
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
  const ISLANDS = [
    { x: 0,    z: 0,    r: 620, h: 64, name: 'Pulau Arunika' },   // home island + runway
    { x: -950, z: 420,  r: 420, h: 52, name: 'Pulau Ombak' },
    { x: 780,  z: -640, r: 380, h: 58, name: 'Pulau Senja' },
    { x: -620, z: -980, r: 330, h: 44, name: 'Pulau Kabut' },
    { x: 1150, z: 560,  r: 300, h: 40, name: 'Pulau Karang' },
    { x: 240,  z: 1150, r: 260, h: 36, name: 'Pulau Hijau' },
  ];

  // Runway 09: flat strip on Pulau Arunika, along +X, centre (40, 90).
  const RUNWAY = { x: 40, z: 90, len: 320, w: 26, y: 9.5, heading: 90 };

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
    // Flatten a wide corridor around the runway so the strip and its final
    // approach sit on a gentle plateau instead of behind a hill.
    const rx = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.len / 2, 0);
    const rz = Math.max(Math.abs(z - RUNWAY.z) - RUNWAY.w / 2, 0);
    const rDist = Math.hypot(rx, rz);
    if (rDist < 280) {
      const k = smooth(1 - rDist / 280);
      h = h * (1 - k) + RUNWAY.y * k;
    }
    return h;
  }

  function terrainColor(h, x, z) {
    // sand -> grass -> forest -> rock, by height.
    if (h < 1.5) return [0.85, 0.76, 0.52];       // beach sand
    if (h < 14)  return [0.32, 0.62, 0.28];       // lowland green
    if (h < 34)  return [0.18, 0.50, 0.24];       // forest
    return [0.36, 0.42, 0.30];                    // high mossy green
  }

  function buildTerrain(scene) {
    const SIZE = 3600, SEG = 150;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = groundHeight(x, z);
      pos.setY(i, h);
      const c = terrainColor(h, x, z);
      const n = 0.92 + noise2(x * 2.7, z * 2.7) * 0.08;
      colors[i * 3] = c[0] * n; colors[i * 3 + 1] = c[1] * n; colors[i * 3 + 2] = c[2] * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    scene.add(mesh);

    // Sea: big translucent plane at y=0.
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(7000, 7000),
      new THREE.MeshPhongMaterial({ color: 0x1668a0, transparent: true, opacity: 0.88, shininess: 90, specular: 0x88bbdd })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = 0;
    sea.name = 'sea';
    scene.add(sea);
  }

  function buildRunway(scene) {
    const g = new THREE.Group();
    g.name = 'runway';
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(RUNWAY.len, 1.2, RUNWAY.w),
      new THREE.MeshLambertMaterial({ color: 0x2c2f33 })
    );
    strip.position.set(RUNWAY.x, RUNWAY.y, RUNWAY.z);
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

  function buildClouds(scene) {
    const group = new THREE.Group();
    group.name = 'clouds';
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    for (let i = 0; i < 42; i++) {
      const cl = new THREE.Group();
      const n = 3 + Math.floor(rng() * 3);
      for (let j = 0; j < n; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(14 + rng() * 16, 10, 8), mat);
        s.position.set((rng() - 0.5) * 60, (rng() - 0.5) * 8, (rng() - 0.5) * 26);
        s.scale.y = 0.45;
        cl.add(s);
      }
      cl.position.set((rng() - 0.5) * 3400, 170 + rng() * 120, (rng() - 0.5) * 3400);
      group.add(cl);
    }
    scene.add(group);
    return group;
  }

  function buildSky(scene) {
    scene.background = new THREE.Color(0x87bfe8);
    scene.fog = new THREE.Fog(0x9fc6e8, 700, 3400);
    const hemi = new THREE.HemisphereLight(0xbfdfff, 0x2e5d3a, 1.15);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1cf, 1.8);
    sun.position.set(900, 1200, 400);
    scene.add(sun);
    // Sun disc + a few distant birds (tiny dark chevrons) for life.
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff6c9, fog: false }));
    sunDisc.position.set(1500, 900, -1600);
    scene.add(sunDisc);
  }

  window.ARUNIKA = window.ARUNIKA || {};
  window.ARUNIKA.terrain = {
    ISLANDS, RUNWAY, RING_COURSE, BEACONS,
    groundHeight, buildTerrain, buildRunway, buildRings, buildBeacons, buildClouds, buildSky,
  };
})();
