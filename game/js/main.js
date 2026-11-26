/* main.js — wires it all together: scene, cameras (chase / cockpit), input,
   game loop, autopilot for screenshot modes, menu / pause / end screens. */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;
  const A = window.ARUNIKA.aircraft;
  const M = window.ARUNIKA.missions;
  const HUD = window.ARUNIKA.hud;
  const AU = window.ARUNIKA.audio;

  const params = new URLSearchParams(location.search);
  const SHOT = params.get('shot'); // cover | cockpit | runway | islands (screenshot mode)
  const AUTOPILOT = !!SHOT;

  // --- renderer / scene ----------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('game').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 8000);
  T.buildSky(scene);
  T.buildTerrain(scene);
  T.buildRunway(scene);
  const ringsGroup = T.buildRings(scene);
  const beaconsGroup = T.buildBeacons(scene);
  T.buildClouds(scene);

  const plane = A.buildAircraft(scene);
  let flight = A.createFlight();
  let missions = M.createMissions();

  // Per-ring materials so passed rings turn green and the next one pulses.
  const ringMeshes = [];
  ringsGroup.children.forEach((ring) => {
    ring.material = ring.material.clone();
    ringMeshes.push(ring);
  });

  // --- state ----------------------------------------------------------------
  let camMode = SHOT === 'cockpit' ? 'cockpit' : 'chase';
  let paused = false;
  let flying = false;
  let camOrbit = { x: 0, y: 0 };
  let camPos = new THREE.Vector3(0, 40, 60);
  const keys = {};
  const input = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, brake: false };

  const $ = (id) => document.getElementById(id);

  function setCamMode(mode) {
    camMode = mode;
    const cockpit = mode === 'cockpit';
    $('cockpit').classList.toggle('hidden', !cockpit);
    // The plane stays visible in cockpit view: the nose and spinning prop
    // in frame are what make it a cockpit, not a floating camera. Only the
    // canopy glass hides, so it never fills the lens; the blades fade to a
    // blur, as a spinning prop reads in real life.
    plane.group.visible = true;
    const canopy = plane.group.getObjectByName('canopy');
    if (canopy) canopy.visible = !cockpit;
    if (plane.bladeMat) plane.bladeMat.opacity = cockpit ? 0.15 : 1;
    $('reticle').style.display = cockpit ? 'none' : 'block';
  }

  function startFlying() {
    AU.init(); AU.resume();
    $('menu').classList.add('hidden');
    $('overlay').classList.add('hidden');
    $('hud').classList.remove('hidden');
    flying = true;
    missions.started = true;
    paused = false;
    HUD.showMessage('TAKE OFF — FULL THROTTLE (W)', 2600);
  }

  function resetFlight(keepMenu) {
    flight = A.createFlight();
    missions = M.createMissions();
    missions.started = true;
    flying = true;
    paused = false;
    $('overlay').classList.add('hidden');
    $('hud').classList.remove('hidden');
    if (!keepMenu) $('menu').classList.add('hidden');
    HUD.showMessage('RESET — RUNWAY 09, PULAU ARUNIKA', 2000);
  }

  function endScreen(win) {
    flying = false;
    const t = $('overlay-title'), b = $('overlay-body');
    if (win) {
      t.textContent = '✈ SORTIE COMPLETE';
      b.textContent = 'Rings 6/6 · Beacons 3/3 · Landed on Runway 09\n' +
        'Time ' + M.formatTime(missions.time) + '  ·  Fuel left ' + Math.round(flight.fuel) + '%\n' +
        'FINAL SCORE  ' + missions.score;
      AU.winFanfare();
    } else {
      t.textContent = '💥 CRASHED';
      b.textContent = 'The sortie ends here — but Arunika still waits.\n' +
        'Score ' + missions.score + '  ·  Rings ' + missions.ringsPassed + '/6\n' +
        'Tip: keep speed above 35 kt on approach, flare gently, land on the strip.';
      AU.crashSound();
    }
    $('overlay').classList.remove('hidden');
    $('overlay-btn').textContent = 'FLY AGAIN';
  }

  // --- screenshot poses ------------------------------------------------------
  function applyShotPose() {
    missions.started = true;
    flying = true;
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    if (SHOT === 'cover') {
      flight.pos.set(180, 78, 30); flight.yaw = -Math.PI / 2 + 0.12; flight.throttle = 0.62; flight.speed = 52;
      flight.airborne = true; flight.onGround = false;
      setCamMode('chase');
    } else if (SHOT === 'cockpit') {
      // Already lined up on ring 2: yaw atan2(-dx, dz) toward (620, 85, -260).
      flight.pos.set(430, 88, -150); flight.yaw = -2.09; flight.throttle = 0.6; flight.speed = 50;
      flight.airborne = true; flight.onGround = false;
      setCamMode('cockpit');
    } else if (SHOT === 'runway') {
      // Short final for Runway 09: 220 m out, 30 m up, on the centreline.
      flight.pos.set(-260, 30, 90); flight.yaw = -Math.PI / 2; flight.throttle = 0.38; flight.speed = 34;
      flight.airborne = true; flight.onGround = false;
      setCamMode('chase');
    } else if (SHOT === 'islands') {
      flight.pos.set(-150, 230, 650); flight.yaw = -Math.PI / 2 - 0.5; flight.throttle = 0.55; flight.speed = 48;
      flight.airborne = true; flight.onGround = false;
      setCamMode('chase');
    }
  }

  // --- input -----------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    AU.init(); AU.resume();
    if (e.key.toLowerCase() === 'c') setCamMode(camMode === 'chase' ? 'cockpit' : 'chase');
    if (e.key.toLowerCase() === 'm') AU.toggleMute();
    if (e.key.toLowerCase() === 'r' && flying) resetFlight();
    if (e.key.toLowerCase() === 'p' && flying) {
      paused = !paused;
      $('overlay-title').textContent = 'PAUSED';
      $('overlay-body').textContent = 'Press P to resume, R to reset.';
      $('overlay-btn').textContent = 'RESUME';
      $('overlay').classList.toggle('hidden', !paused);
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  $('btn-fly').addEventListener('click', startFlying);
  $('overlay-btn').addEventListener('click', () => {
    if (paused) { paused = false; $('overlay').classList.add('hidden'); return; }
    resetFlight();
  });
  // Mouse drag orbits the chase camera a little; click also wakes audio.
  let dragging = false, lastX = 0, lastY = 0;
  renderer.domElement.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; AU.init(); AU.resume(); });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    camOrbit.x += (e.clientX - lastX) * 0.003;
    camOrbit.y += (e.clientY - lastY) * 0.002;
    camOrbit.x = Math.max(-0.7, Math.min(0.7, camOrbit.x));
    camOrbit.y = Math.max(-0.4, Math.min(0.45, camOrbit.y));
    lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function readKeys() {
    input.pitch = 0; input.roll = 0; input.rudder = 0; input.throttleDelta = 0; input.brake = false;
    if (keys['w']) input.throttleDelta += 0.45 * frameDt;
    if (keys['s']) input.throttleDelta -= 0.45 * frameDt;
    if (keys['arrowup']) input.pitch += 1;
    if (keys['arrowdown']) input.pitch -= 1;
    if (keys['arrowleft'] || keys['a']) input.roll -= 1;
    if (keys['arrowright'] || keys['d']) input.roll += 1;
    if (keys['q']) input.rudder -= 1;
    if (keys['e']) input.rudder += 1;
    if (keys[' ']) input.brake = true;
  }

  // Simple autopilot for screenshot mode: steer to the next ring / runway.
  function autopilot(dt) {
    const phase = M.missionPhase(missions);
    let tx, ty, tz;
    if (SHOT === 'runway') { // short final: aim at the threshold, hold 14 m
      tx = T.RUNWAY.x - 120; ty = 14; tz = T.RUNWAY.z;
    } else if (phase === 'rings') { const r = M.nextRingTarget(missions); tx = r.x; ty = r.y; tz = r.z; }
    else if (phase === 'beacons') { const b = M.nextBeaconTarget(missions); tx = b.x; ty = T.groundHeight(b.x, b.z) + 45; tz = b.z; }
    else { tx = T.RUNWAY.x + 100; ty = 30; tz = T.RUNWAY.z; }
    const dx = tx - flight.pos.x, dz = tz - flight.pos.z;
    // Forward is (-sin yaw, -cos yaw) in (x, z): yaw toward target is atan2(-dx, dz).
    const wantYaw = Math.atan2(-dx, dz);
    let dyaw = wantYaw - flight.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    input.roll = Math.max(-0.7, Math.min(0.7, -dyaw * 1.2));
    input.pitch = Math.max(-0.4, Math.min(0.4, (ty - flight.pos.y) * 0.02));
    input.throttleDelta = flight.throttle < 0.6 ? 0.3 * dt : flight.throttle > 0.65 ? -0.3 * dt : 0;
    input.rudder = 0; input.brake = false;
  }

  // --- loop ------------------------------------------------------------------
  const clock = new THREE.Clock();
  let frameDt = 0.016;
  let elapsed = 0;

  function updateCamera(dt) {
    const f = flight;
    const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
    const fwd = new THREE.Vector3(-Math.sin(f.yaw) * cp, sp, -Math.cos(f.yaw) * cp);
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    let targetPos, lookAt;
    if (camMode === 'cockpit') {
      // High and forward, looking slightly down over the nose cone: the
      // nose sits at the bottom of the frame, the sky and sea ahead.
      targetPos = f.pos.clone().addScaledVector(fwd, 2.0).add(new THREE.Vector3(0, 2.4, 0));
      lookAt = f.pos.clone().addScaledVector(fwd, 120).add(new THREE.Vector3(0, -4, 0));
      camPos.copy(targetPos);
    } else {
      const back = 17, height = 5.5;
      const orbitYaw = camOrbit.x, orbitPitch = camOrbit.y;
      const dir = fwd.clone().applyAxisAngle(up, orbitYaw);
      targetPos = f.pos.clone().addScaledVector(dir, -back)
        .add(new THREE.Vector3(0, height + orbitPitch * 10, 0));
      const ground = T.groundHeight(targetPos.x, targetPos.z) + 3;
      if (targetPos.y < ground) targetPos.y = ground;
      lookAt = f.pos.clone().addScaledVector(fwd, 24);
      // Screenshot mode: snap the camera into place at once so the first
      // frames already frame the plane (headless runs only a few frames).
      if (AUTOPILOT) camPos.copy(targetPos);
      else camPos.lerp(targetPos, Math.min(1, dt * 5));
    }
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(lookAt);
    camera.rotateZ(f.roll * 0.22); // slight roll with the plane, never fights the pilot
  }

  function updateRingVisuals(t) {
    ringMeshes.forEach((ring, i) => {
      if (i < missions.ringsPassed) {
        ring.material.color.setHex(0x37d67a);
        ring.material.emissive.setHex(0x0a5a2a);
        ring.scale.setScalar(1);
      } else if (i === missions.ringsPassed) {
        ring.material.color.setHex(0xffbe50);
        ring.material.emissive.setHex(0xa86e00);
        ring.scale.setScalar(1 + Math.sin(t * 4) * 0.07);
      } else {
        ring.material.color.setHex(0xffbe50);
        ring.material.emissive.setHex(0xa86e00);
        ring.scale.setScalar(1);
      }
    });
    beaconsGroup.children.forEach((beam, i) => {
      const bi = Math.floor(i / 2);
      beam.visible = !missions.beaconsVisited[bi];
    });
  }

  function animate() {
    requestAnimationFrame(animate);
    frameDt = Math.min(clock.getDelta(), 0.05);
    elapsed += frameDt;
    if (paused) { renderer.render(scene, camera); return; }
    if (flying && !missions.finished) {
      if (AUTOPILOT) autopilot(frameDt); else readKeys();
      const fev = {};
      A.stepFlight(flight, input, frameDt, fev);
      const mevs = M.stepMissions(missions, flight, frameDt);
      if (fev.takeoff) HUD.showMessage('AIRBORNE — GEAR UP, ENJOY ARUNIKA', 2200);
      if (fev.touchdown) { HUD.showMessage('TOUCHDOWN', 1600); AU.thud(); }
      if (fev.bounce) { HUD.showMessage('HARD TOUCHDOWN — DAMAGE +25%', 2000); AU.thud(); }
      if (mevs.includes('ring')) { HUD.showMessage('RING ' + missions.ringsPassed + '/6  +100', 1400); AU.chime(); }
      if (mevs.includes('ringsDone')) HUD.showMessage('RING RUN COMPLETE — NOW THE BEACONS', 2600);
      if (mevs.includes('beacon')) { HUD.showMessage('BEACON REACHED  +150', 1600); AU.chime(); }
      if (mevs.includes('beaconsDone')) HUD.showMessage('ALL BEACONS — LINE UP FOR RUNWAY 09', 2800);
      if (mevs.includes('win')) endScreen(true);
      if (mevs.includes('crash') || fev.crash) endScreen(false);
      A.applyToMesh(flight, plane);
      AU.setFlight(flight.throttle, flight.speed, flight.airborne);
    } else {
      // Idle on the menu: slow orbit around the parked plane.
      if (!flying) {
        const a = elapsed * 0.08;
        camera.position.set(flight.pos.x + Math.sin(a) * 26, flight.pos.y + 9, flight.pos.z + Math.cos(a) * 26);
        camera.lookAt(flight.pos.x, flight.pos.y + 1, flight.pos.z);
        plane.prop.rotation.z += 0.02;
      }
    }
    updateCamera(frameDt);
    updateRingVisuals(elapsed);
    HUD.updateHUD(flight, missions);
    renderer.render(scene, camera);
  }

  // --- boot ------------------------------------------------------------------
  setCamMode(camMode);
  A.applyToMesh(flight, plane);
  if (SHOT) applyShotPose();
  animate();
})();
