/* aircraft.js — the plane itself (built from primitives, ARUNIKA livery) and
   arcade flight physics: throttle, pitch, banked turns, stall, landing, crash.
   v2 adds: wingtip strobes, landing lamp, wingtip vapour trails, and a
   proper radial-gradient prop disc (no more grey smear in cockpit view). */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;

  function makeCanvasTexture(draw, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // Merge transformed geometries into one (position/normal/uv/index).
  function mergeGeos(parts) {
    const pos = [], nor = [], uv = [], idx = [];
    let base = 0;
    for (const { geo, matrix } of parts) {
      const g = geo.clone();
      if (matrix) g.applyMatrix4(matrix);
      const pp = g.attributes.position, nn = g.attributes.normal, uu = g.attributes.uv;
      for (let i = 0; i < pp.count; i++) {
        pos.push(pp.getX(i), pp.getY(i), pp.getZ(i));
        if (nn) nor.push(nn.getX(i), nn.getY(i), nn.getZ(i));
        if (uu) uv.push(uu.getX(i), uu.getY(i));
      }
      const ix = g.index;
      if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
      else for (let i = 0; i < pp.count; i++) idx.push(i + base);
      base += pp.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setIndex(idx);
    return out;
  }
  function mat4(px, py, pz, rx, ry, rz, sx, sy, sz) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
    return m;
  }

  function buildAircraft(scene) {
    const plane = new THREE.Group();
    plane.name = 'arunika-one';
    const orange = new THREE.MeshStandardMaterial({ color: 0xff7a2c, metalness: 0.35, roughness: 0.45 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, metalness: 0.25, roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x22282e, metalness: 0.4, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d3548, metalness: 0.85, roughness: 0.08, emissive: 0x332211, emissiveIntensity: 0.25 });

    // Fuselage: nose cone + body + tail cone, nose points -Z (forward).
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 5.4, 14), white);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.4;
    plane.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 14), orange);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -3.8;
    plane.add(nose);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 14), orange);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 4.4;
    plane.add(tail);
    // Boost flame (Bos add-on): short additive exhaust cone at the tail
    // tip — visible only at full throttle, no weapons, no combat.
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 10),
      new THREE.MeshBasicMaterial({ color: 0xff9e2c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.rotation.x = Math.PI / 2; // tip points +Z (backward)
    flame.position.set(0, 0.05, 6.8);
    flame.visible = false;
    flame.userData.noShadow = true;
    plane.add(flame);
    // Belly stripe.
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.28, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x2b6cb0, metalness: 0.3, roughness: 0.5 }));
    stripe.position.set(0, -0.55, 0.4);
    plane.add(stripe);
    // Window strip: 6 portholes merged into ONE mesh.
    {
      const parts = [];
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        parts.push({ geo: new THREE.BoxGeometry(0.1, 0.5, 0.6), matrix: mat4(s * 1.12, 0.25, 0.9 + i * 1.1) });
      }
      const win = new THREE.Mesh(mergeGeos(parts), new THREE.MeshBasicMaterial({ color: 0x16283a }));
      win.userData.noShadow = true;
      plane.add(win);
    }
    // Canopy.
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    canopy.name = 'canopy';
    canopy.scale.set(1, 0.75, 1.7);
    canopy.position.set(0, 0.72, -1.2);
    plane.add(canopy);
    // Main wings (tapered boxes) + wingtip lights + struts.
    function wing(side) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.9), orange);
      w.position.set(side * 3.6, -0.1, 0.2);
      w.rotation.z = side * -0.06;
      // Taper tip + panel line + aileron seam so the wing reads as an
      // airfoil, not a flat plank.
      const tipChord = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 1.2), orange);
      tipChord.position.set(side * 6.2, -0.28, 0.2);
      tipChord.userData.noShadow = true;
      plane.add(tipChord);
      // Panel line + aileron seam merged into one thin mesh per wing.
      const seam = new THREE.Mesh(mergeGeos([
        { geo: new THREE.BoxGeometry(5.4, 0.02, 0.06), matrix: mat4(side * 3.6, 0.02, -0.3) },
        { geo: new THREE.BoxGeometry(2.2, 0.02, 0.5), matrix: mat4(side * 4.9, 0.02, 0.85) },
      ]), new THREE.MeshBasicMaterial({ color: 0x22282e }));
      seam.userData.noShadow = true;
      plane.add(seam);
      plane.add(w);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4444 : 0x44ff88 }));
      tip.position.set(side * 6.35, -0.1 + side * -0.06 * 5.6 * 0.5, 0.2);
      tip.userData.noShadow = true;
      plane.add(tip);
      // Strut from fuselage belly to the wing (merged across both sides
      // below, after wing() runs — see the struts block after wing(1)).
    }
    wing(-1); wing(1);
    {
      const struts = new THREE.Mesh(mergeGeos([
        { geo: new THREE.CylinderGeometry(0.09, 0.09, 2.6, 6), matrix: mat4(-1.7, -0.9, 0.2, 0, 0, -0.7) },
        { geo: new THREE.CylinderGeometry(0.09, 0.09, 2.6, 6), matrix: mat4(1.7, -0.9, 0.2, 0, 0, 0.7) },
      ]), dark);
      struts.userData.noShadow = true;
      plane.add(struts);
    }
    // Tailplane + fin with ARUNIKA sun mark (canvas texture).
    const hstab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.1), white);
    hstab.position.set(0, 0.25, 5.2);
    plane.add(hstab);
    const finTex = makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#ff7a2c'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7a2c';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.18, 0, Math.PI * 2); ctx.fill();
    }, 128, 128);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 1.7),
      new THREE.MeshStandardMaterial({ map: finTex, metalness: 0.3, roughness: 0.5 }));
    fin.position.set(0, 1.15, 5.3);
    plane.add(fin);
    // Propeller: hub + 3 blades + a radial-gradient blur disc. The disc
    // fades from a soft centre to nothing at the rim, so it never reads as
    // a grey smear — in cockpit view it fades almost to invisible.
    const prop = new THREE.Group();
    prop.name = 'propeller';
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.28 });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), dark);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    // Metallic spinner cone (#D9D9D9) in front of the hub.
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 0.9, roughness: 0.25 }));
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.55;
    prop.add(spinner);
    {
      const parts = [];
      for (let i = 0; i < 3; i++) {
        parts.push({ geo: new THREE.BoxGeometry(0.26, 3.4, 0.12), matrix: mat4(0, 0, 0, 0, 0, (i * Math.PI * 2) / 3).multiply(mat4(0, 1.7, 0)) });
      }
      const blades = new THREE.Mesh(mergeGeos(parts), bladeMat);
      blades.userData.noShadow = true;
      prop.add(blades);
    }
    const discTex = makeCanvasTexture((ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      // Spinning prop disc: dark radial blur #1A1A1A, 0.15-0.20 opacity.
      g.addColorStop(0, 'rgba(26,26,26,0.20)');
      g.addColorStop(0.55, 'rgba(26,26,26,0.16)');
      g.addColorStop(0.85, 'rgba(26,26,26,0.08)');
      g.addColorStop(1, 'rgba(26,26,26,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, 256, 256);
    const discMat = new THREE.MeshBasicMaterial({ map: discTex, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), discMat);
    disc.userData.noShadow = true;
    prop.add(disc);
    prop.position.z = -5.05;
    plane.add(prop);
    // Landing gear.
    const gearMat = dark;
    {
      const legs = new THREE.Mesh(mergeGeos([
        { geo: new THREE.CylinderGeometry(0.12, 0.12, 1.5, 6), matrix: mat4(-1.1, -1.5, -0.6) },
        { geo: new THREE.CylinderGeometry(0.12, 0.12, 1.5, 6), matrix: mat4(1.1, -1.5, -0.6) },
      ]), gearMat);
      legs.userData.noShadow = true;
      plane.add(legs);
      const wheels = new THREE.Mesh(mergeGeos([
        { geo: new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), matrix: mat4(-1.1, -2.2, -0.6, 0, 0, Math.PI / 2) },
        { geo: new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), matrix: mat4(1.1, -2.2, -0.6, 0, 0, Math.PI / 2) },
      ]), gearMat);
      wheels.userData.noShadow = true;
      plane.add(wheels);
    }
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10), gearMat);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -1.35, 4.6);
    tailWheel.userData.noShadow = true;
    plane.add(tailWheel);
    // Landing lamp under the nose + wingtip strobes (blinked by main.js).
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff6c9 }));
    lamp.name = 'landing-lamp';
    lamp.userData.noShadow = true;
    lamp.position.set(0, -0.9, -4.4);
    plane.add(lamp);
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const strobes = [];
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), strobeMat.clone());
      st.position.set(s * 6.4, 0.05, 0.2);
      st.userData.noShadow = true;
      plane.add(st);
      strobes.push(st);
    }
    // Wingtip vapour trails: two fading line ribbons (updated by main.js).
    const TRAIL_N = 42;
    function makeTrail() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
      const cols = new Float32Array(TRAIL_N * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5 }));
      line.frustumCulled = false;
      scene.add(line);
      return { line, pts: [], n: TRAIL_N };
    }
    plane.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; } });
    scene.add(plane);
    // Projected contact shadow: a soft dark ellipse on the ground below
    // the plane (opacity 0.65 at 0 m -> 0.15 at 40 m), so altitude reads
    // on short final even when the sun shadow map is too coarse.
    const shCv = document.createElement('canvas');
    shCv.width = 128; shCv.height = 128;
    const shx = shCv.getContext('2d');
    const shg = shx.createRadialGradient(64, 64, 4, 64, 64, 64);
    shg.addColorStop(0, 'rgba(22,32,14,0.85)');
    shg.addColorStop(0.6, 'rgba(22,32,14,0.4)');
    shg.addColorStop(1, 'rgba(22,32,14,0)');
    shx.fillStyle = shg; shx.fillRect(0, 0, 128, 128);
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCv), transparent: true, opacity: 0.5, depthWrite: false }));
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.name = 'contact-shadow';
    scene.add(contactShadow);
    return { group: plane, prop, bladeMat, discMat, strobes, trails: [makeTrail(), makeTrail()], contactShadow, flame };
  }

  // Push one wingtip sample per frame; the ribbon fades behind the plane.
  function updateTrails(plane, trails, dt, flying) {
    plane.group.updateMatrixWorld(true);
    const tips = [new THREE.Vector3(-6.4, 0, 0.2), new THREE.Vector3(6.4, 0, 0.2)];
    trails.forEach((tr, i) => {
      const wp = tips[i].clone().applyMatrix4(plane.group.matrixWorld);
      if (flying) tr.pts.unshift(wp); else tr.pts.length = 0;
      if (tr.pts.length > tr.n) tr.pts.length = tr.n;
      const pos = tr.line.geometry.attributes.position;
      const col = tr.line.geometry.attributes.color;
      for (let j = 0; j < tr.n; j++) {
        const p = tr.pts[Math.min(j, tr.pts.length - 1)] || wp;
        pos.setXYZ(j, p.x, p.y, p.z);
        const fade = 1 - j / tr.n;
        col.setXYZ(j, 0.9 * fade, 0.95 * fade, fade);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    });
  }

  // --- flight state --------------------------------------------------------
  function createFlight() {
    return {
      pos: new THREE.Vector3(T.RUNWAY.x - 120, T.RUNWAY.y + 2.2, T.RUNWAY.z),
      yaw: -Math.PI / 2, // facing +X (runway heading 090)
      pitch: 0, roll: 0,
      speed: 0, throttle: 0,
      fuel: 100, damage: 0,
      airborne: false, landed: false, crashed: false,
      vspeed: 0, onGround: true,
    };
  }

  const MAX_SPEED = 92;      // m/s at full throttle
  const STALL_SPEED = 19;    // below this the wing stops flying
  const TAKEOFF_SPEED = 26;
  const WIND = { x: 2.5, z: -1.5 }; // m/s, steady sea breeze (≈6 kt WNW)

  // input: {pitch:-1..1 (up positive), roll:-1..1, throttleDelta, rudder:-1..1, brake}
  function stepFlight(f, input, dt, events) {
    if (f.crashed) return;
    // Throttle.
    f.throttle = Math.max(0, Math.min(1, f.throttle + (input.throttleDelta || 0)));
    if (f.fuel <= 0) f.throttle = 0;
    // Target speed follows throttle; drag + brake slow the plane.
    const target = f.throttle * MAX_SPEED;
    const accel = f.onGround ? 14 : 9;
    f.speed += Math.max(-22 * dt, Math.min(accel * dt, target - f.speed));
    if (input.brake) f.speed = Math.max(0, f.speed - 30 * dt);
    // Fuel burn: more throttle, more burn; gliding sips. (v2: light enough
    // that the 6-phase sortie fits in 100% + 5x15% phase top-ups with margin;
    // the old rate ran the tank dry mid-sortie — headless test, t=165 s.)
    f.fuel = Math.max(0, f.fuel - dt * (0.10 + f.throttle * 0.45));
    // Pitch / roll ease toward the commanded angles (heavier feel at low speed).
    const authority = 0.45 + 0.55 * Math.min(1, f.speed / 40);
    const pitchTarget = (input.pitch || 0) * 0.42 * authority;
    const rollTarget = (input.roll || 0) * 1.05 * authority;
    f.pitch += (pitchTarget - f.pitch) * Math.min(1, dt * 3.2);
    f.roll += (rollTarget - f.roll) * Math.min(1, dt * 3.0);
    // Banked turn: yaw rate grows with roll and speed; rudder trims it.
    const turnRate = -Math.sin(f.roll) * 0.55 * Math.min(1, f.speed / 45) + (input.rudder || 0) * 0.22 * Math.min(1, f.speed / 30);
    f.yaw += turnRate * dt;
    // Forward vector from yaw + pitch.
    const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
    const fwd = new THREE.Vector3(-Math.sin(f.yaw) * cp, sp, -Math.cos(f.yaw) * cp);
    // Lift: climbing costs speed, descending gains a little; stall sinks.
    let climb = sp * f.speed;
    if (f.speed < STALL_SPEED && f.airborne) {
      climb -= (STALL_SPEED - f.speed) * 0.9; // stall sink
      if (events) events.stall = true;
    }
    f.vspeed = climb;
    f.pos.addScaledVector(fwd, f.speed * dt);
    f.pos.y += (climb - sp * f.speed) * dt; // climb already in fwd.y; keep y from fwd only
    // Steady sea breeze (2.5, -1.5) m/s ≈ 6 kt from the west-northwest:
    // a constant drift the pilot feels and the HUD wind readout shows.
    // Small enough that the autopilot (and a human) trims it out.
    f.pos.x += WIND.x * dt;
    f.pos.z += WIND.z * dt;
    // Take-off / ground state.
    const ground = T.groundHeight(f.pos.x, f.pos.z);
    if (!f.airborne && f.speed >= TAKEOFF_SPEED && f.pitch > 0.03) {
      f.airborne = true; f.onGround = false;
      if (events) events.takeoff = true;
    }
    if (f.airborne) f.onGround = false;
    // Ground contact.
    const clearance = f.pos.y - ground;
    if (clearance <= 2.2) {
      const onRunway = Math.abs(f.pos.x - T.RUNWAY.x) < T.RUNWAY.len / 2 &&
        Math.abs(f.pos.z - T.RUNWAY.z) < T.RUNWAY.w / 2 + 4;
      const hard = f.vspeed < -9 || Math.abs(f.roll) > 0.6;
      if (f.airborne && f.speed > 46 && !onRunway) {
        // Fast impact into terrain: crash.
        f.crashed = true; if (events) events.crash = 'terrain';
      } else if (f.airborne && hard && !onRunway) {
        f.crashed = true; if (events) events.crash = 'hard landing';
      } else if (f.airborne && hard && onRunway) {
        f.damage = Math.min(100, f.damage + 25);
        f.pos.y = ground + 2.2; // clamp: no sinking under the strip (D5)
        f.airborne = false; f.onGround = true; f.pitch = 0; f.roll = 0;
        if (f.damage >= 100) { f.crashed = true; if (events) events.crash = 'airframe'; }
        else if (events) events.bounce = true;
      } else {
        // Rolling on the ground (take-off roll or a good landing).
        f.pos.y = ground + 2.2;
        f.pitch = 0;
        f.roll = 0; // wheels down: wings level — otherwise residual bank
        // keeps yawing the plane and it veers off the strip on rollout.
        if (f.airborne) { f.airborne = false; f.onGround = true; if (events) events.touchdown = true; }
        if (f.speed > 2) f.speed = Math.max(0, f.speed - 6 * dt); // rolling friction
        else f.speed = 0;
        if (onRunway && f.speed < 3 && f.airborne === false && events) events.stoppedOnRunway = true;
      }
      if (f.crashed) f.pos.y = ground + 1.2;
    }
    if (f.pos.y > 600) { f.pos.y = 600; f.pitch = Math.min(f.pitch, 0); }
    // World edge: gentle push back.
    const r = Math.hypot(f.pos.x, f.pos.z);
    if (r > 2100) {
      const push = (r - 2100) / 250;
      f.yaw += push * dt * (f.pos.x * Math.cos(f.yaw) - f.pos.z * Math.sin(f.yaw) > 0 ? 1 : -1) * 0.4;
    }
  }

  function applyToMesh(f, mesh) {
    // Contact shadow tracks the ground below the plane.
    if (mesh.contactShadow) {
      const gh = T.groundHeight(f.pos.x, f.pos.z);
      const agl = Math.max(0, f.pos.y - gh);
      mesh.contactShadow.position.set(f.pos.x, gh + 0.35, f.pos.z);
      mesh.contactShadow.material.opacity = Math.max(0, 0.65 - agl * 0.0125);
      mesh.contactShadow.visible = agl < 50 && f.pos.y > gh;
      const sc = 1 + agl * 0.02;
      mesh.contactShadow.scale.set(sc, sc, 1);
    }
    mesh.group.position.copy(f.pos);
    mesh.group.rotation.set(0, 0, 0);
    mesh.group.rotateY(f.yaw);
    mesh.group.rotateX(-f.pitch);
    mesh.group.rotateZ(f.roll);
    mesh.prop.rotation.z += (0.15 + f.throttle * 2.4 + f.speed * 0.06);
  }

  // Boost flame: on only above 90% throttle; deterministic flicker
  // (two sines — no Math.random, screenshots stay reproducible).
  function updateFlame(plane, throttle, elapsed) {
    const fl = plane.flame;
    if (!fl) return;
    const on = throttle > 0.9;
    fl.visible = on;
    if (!on) return;
    const k = (throttle - 0.9) / 0.1; // 0..1
    fl.material.opacity = 0.55 + 0.3 * k;
    const flick = 1 + 0.12 * Math.sin(elapsed * 37) + 0.06 * Math.sin(elapsed * 61 + 1.3);
    fl.scale.set(flick, flick, (0.8 + 0.35 * k) * flick);
  }

  window.ARUNIKA.aircraft = { buildAircraft, updateTrails, updateFlame, createFlight, stepFlight, applyToMesh, MAX_SPEED, STALL_SPEED, WIND };
})();
