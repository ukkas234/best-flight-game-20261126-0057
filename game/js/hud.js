/* hud.js — every instrument: HUD numbers, compass strip, artificial horizon,
   minimap, cockpit gauges, mission checklist, flash messages, warnings,
   off-screen target arrow, phase banner. */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;

  const $ = (id) => document.getElementById(id);
  let msgTimer = null;
  let bannerTimer = null;

  function showMessage(text, ms) {
    const el = $('message');
    el.textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.textContent = ''; }, ms || 2200);
  }
  function showWarn(text) { $('warn').textContent = text; }
  function clearWarn() { $('warn').textContent = ''; }

  // Big phase banner across the top of the screen for a few seconds.
  function showPhaseBanner(title, sub) {
    const el = $('phase-banner');
    if (!el) return;
    el.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'pb-title';
    t.textContent = title;
    const s = document.createElement('div');
    s.className = 'pb-sub';
    s.textContent = sub || '';
    el.appendChild(t); el.appendChild(s);
    el.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function headingDeg(yaw) {
    // Forward is (-sin yaw, -cos yaw) in (x, z); north is -Z, east is +X,
    // so compass heading is -yaw in degrees, 0..360.
    let deg = (-yaw * 180) / Math.PI % 360;
    if (deg < 0) deg += 360;
    return deg;
  }

  function drawHorizon(f) {
    const c = $('horizon');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2, r = w / 2 - 3;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(f.roll);
    const pitchPx = f.pitch * 90;
    ctx.translate(0, pitchPx);
    ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-w, -h, w * 2, h);       // sky
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-w, 0, w * 2, h);        // ground
    ctx.fillStyle = '#fff';
    ctx.fillRect(-w, -1.5, w * 2, 3);                                 // horizon line
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = '#ffbe50'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 12, cy);
    ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 34, cy);
    ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + 8);
    ctx.stroke();
    ctx.fillStyle = '#ffbe50';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Navigation Display (ND): a heading-up moving map centred on the
  // aircraft, like a real glass-cockpit EHSI — NOT a static north-up
  // arcade minimap (QA P1). The landmass is a precomputed organic contour
  // mask (groundHeight > 0 sampled once), so islands read as real
  // coastlines instead of plain circles. Range rings, compass arc,
  // course line to the active target + remaining route, and a
  // waypoint/bearing/distance readout.
  let landCanvas = null;
  function buildLandmask() {
    const S = 240, STEP = 15; // 240 px canvas, 15 m per px -> 3600 m
    landCanvas = document.createElement('canvas');
    landCanvas.width = S; landCanvas.height = S;
    const c2 = landCanvas.getContext('2d');
    c2.fillStyle = '#0d3a5c'; c2.fillRect(0, 0, S, S);
    for (let ix = 0; ix < S; ix++) {
      for (let iz = 0; iz < S; iz++) {
        const x = ix * STEP - 1800, z = iz * STEP - 1800;
        const h = T.groundHeight(x, z);
        if (h <= 0) continue;
        const dv = Math.hypot(x - T.VOLCANO.x, z - T.VOLCANO.z);
        if (dv < T.VOLCANO.r) c2.fillStyle = '#8a4a2a';       // volcanic rock
        else if (h > 40) c2.fillStyle = '#5a6b4a';            // high ground
        else c2.fillStyle = '#2f7a3d';                        // lowland forest
        c2.fillRect(ix, iz, 1, 1);
      }
    }
  }

  function drawMinimap(f, m) {
    const c = $('minimap');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2;
    if (!landCanvas) buildLandmask();
    const RANGE = 2400; // metres shown across the canvas
    const S = w / RANGE;
    const hdgDeg = headingDeg(f.yaw);
    const hdg = hdgDeg * Math.PI / 180;
    const cosH = Math.cos(hdg), sinH = Math.sin(hdg);
    // World offset -> map offset, rotated so the heading points up.
    const toMap = (x, z) => {
      const dx = x - f.pos.x, dz = z - f.pos.z;
      return [cx + (dx * cosH + dz * sinH) * S, cy + (-dx * sinH + dz * cosH) * S];
    };
    ctx.fillStyle = '#06182c'; ctx.fillRect(0, 0, w, h);
    // Rotating landmass + storm + runway + drop zone (heading-up).
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-hdg);
    ctx.drawImage(landCanvas, (-1800 - f.pos.x) * S, (-1800 - f.pos.z) * S, 3600 * S, 3600 * S);
    ctx.fillStyle = 'rgba(120,130,160,0.55)';
    ctx.beginPath(); ctx.arc((T.STORM.x - f.pos.x) * S, (T.STORM.z - f.pos.z) * S, T.STORM.r * S, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect((T.RUNWAY.x - T.RUNWAY.len / 2 - f.pos.x) * S, (T.RUNWAY.z - f.pos.z) * S - 2, T.RUNWAY.len * S, 4);
    ctx.strokeStyle = '#ff7a2c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc((T.DROP_ZONE.x - f.pos.x) * S, (T.DROP_ZONE.z - f.pos.z) * S, 6, 0, Math.PI * 2); ctx.stroke();
    // Remaining route: faint polyline through every objective still ahead.
    const route = [];
    const M = window.ARUNIKA.missions;
    T.RING_COURSE.forEach((r, i) => { if (i >= m.ringsPassed) route.push([r.x, r.z]); });
    T.BEACONS.forEach((b, i) => { if (!m.beaconsVisited[i]) route.push([b.x, b.z]); });
    T.STORM_GATES.forEach((g, i) => { if (i >= m.stormPassed) route.push([g.x, g.z]); });
    T.CANYON_GATES.forEach((g, i) => { if (i >= m.canyonPassed) route.push([g.x, g.z]); });
    if (!m.dropDone) route.push([T.DROP_ZONE.x, T.DROP_ZONE.z]);
    T.VOLCANO_GATES.forEach((g, i) => { if (i >= m.volcanoPassed) route.push([g.x, g.z]); });
    route.push([T.RUNWAY.x, T.RUNWAY.z]);
    if (route.length > 1) {
      // Inside the rotated frame: raw world offsets, the ctx rotation
      // does the heading-up turn (toMap is for the fixed frame only).
      ctx.strokeStyle = 'rgba(255,190,80,0.4)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      route.forEach((p) => { ctx.lineTo((p[0] - f.pos.x) * S, (p[1] - f.pos.z) * S); });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    // Range rings (fixed frame): 500 m and 1 km.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1;
    [500, 1000].forEach((r) => {
      ctx.beginPath(); ctx.arc(cx, cy, r * S, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '9px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('500m', cx + 3, cy - 500 * S + 10);
    ctx.fillText('1km', cx + 3, cy - 1000 * S + 10);
    // Compass arc across the top: ticks rotate with heading.
    const marks = ['N', '030', '060', 'E', '120', '150', 'S', '210', '240', 'W', '300', '330'];
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    for (let d = 0; d < 360; d += 30) {
      let rel = ((d - hdgDeg) % 360 + 360) % 360;
      if (rel > 180) rel -= 360;
      if (Math.abs(rel) > 60) continue;
      const a = rel * Math.PI / 180;
      const tx = cx + Math.sin(a) * (cy - 8), ty = cy - Math.cos(a) * (cy - 8);
      ctx.fillStyle = d === 0 ? '#ffbe50' : 'rgba(255,255,255,0.75)';
      ctx.fillText(marks[d / 30], tx, ty + 3);
    }
    // Course line + active target marker (fixed frame).
    const phase = window.ARUNIKA.missions.missionPhase(m);
    const tgt = window.ARUNIKA.missions.nextTarget(m, f);
    if (tgt) {
      const col = phase === 'storm' ? '#9fb4ff' : phase === 'canyon' ? '#c084fc' : phase === 'volcano' ? '#ff7a4d' : phase === 'drop' ? '#ff7a2c' : phase === 'beacons' ? '#37d6c8' : '#ffbe50';
      const q = toMap(tgt.x, tgt.z);
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(q[0], q[1]); ctx.stroke();
      ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(q[0], q[1] - 4); ctx.lineTo(q[0] + 4, q[1] + 3); ctx.lineTo(q[0] - 4, q[1] + 3); ctx.closePath(); ctx.fill();
      // Readout: waypoint, bearing, distance.
      const dist = Math.round(Math.hypot(tgt.x - f.pos.x, tgt.z - f.pos.z));
      const brg = Math.round(((Math.atan2(tgt.x - f.pos.x, -(tgt.z - f.pos.z)) * 180 / Math.PI) + 360) % 360);
      ctx.fillStyle = '#eaf4ff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText((tgt.label || 'TARGET') + ' · ' + dist + 'm · BRG ' + String(brg).padStart(3, '0') + '°', cx, h - 6);
    }
    // Aircraft symbol: fixed triangle pointing up (heading-up map).
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 5, cy + 6); ctx.lineTo(cx - 5, cy + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffbe50'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy - 16); ctx.stroke(); // lubber line
  }

  function drawGauge(id, value, max, ticks, unit) {
    const c = $(id);
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, cx = w / 2, cy = w / 2, r = w / 2 - 6;
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    // Ticks. Labels sit at r-19 in 9px type (QA P1: r-24 at 11px made the
    // top numbers collide into "100015002000" on the RPM dial).
    ctx.fillStyle = '#9fc6e8'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i <= ticks; i++) {
      const a = Math.PI * 0.75 + (i / ticks) * Math.PI * 1.5;
      const v = Math.round((max * i) / ticks);
      const x1 = cx + Math.cos(a) * (r - 4), y1 = cy + Math.sin(a) * (r - 4);
      const x2 = cx + Math.cos(a) * (r - 12), y2 = cy + Math.sin(a) * (r - 12);
      ctx.strokeStyle = '#9fc6e8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillText(String(v), cx + Math.cos(a) * (r - 19), cy + Math.sin(a) * (r - 19) + 3);
    }
    // Needle.
    const frac = Math.max(0, Math.min(1, value / max));
    const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#ffbe50'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16)); ctx.stroke();
    ctx.fillStyle = '#ffbe50';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eaf4ff'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText(unit || '', cx, cy + r - 14);
  }

  // Compass strip: 5 cells of exactly 6 chars (mark padded to 3 + 3
  // spaces), so one 30° cell is always 90 px wide and the strip can slide
  // smoothly (QA P2: the old version snapped to the nearest 30°).
  // Returns { text, shift } — shift is the px offset that puts the exact
  // heading under the fixed centre needle.
  function compassStrip(deg) {
    const marks = ['N', '030', '060', 'E', '120', '150', 'S', '210', '240', 'W', '300', '330'];
    const base = Math.floor(deg / 30) * 30;
    const frac = (((deg % 30) + 30) % 30) / 30;
    let out = '';
    for (let i = -2; i <= 2; i++) {
      const d = (((base + i * 30) % 360) + 360) % 360;
      out += (marks[d / 30] || String(d).padStart(3, '0')).padEnd(3, ' ') + '   ';
    }
    return { text: out, shift: -30 - frac * 90 };
  }

  // Off-screen target arrow: a chevron pinned to the viewport edge, rotated
  // toward the next objective, with its distance shown on screen (QA P1:
  // the old +45° offset made it point 45° off target, and the distance
  // lived only in the invisible title attribute). When the target is on
  // screen it becomes a small diamond marker sitting on the target itself.
  const _v = (typeof THREE !== 'undefined') ? new THREE.Vector3() : null;
  function updateTargetArrow(camera, target) {
    const el = $('target-arrow');
    const distEl = $('target-dist');
    if (!el || !camera || !target || !_v) { if (el) el.classList.add('hidden'); if (distEl) distEl.classList.add('hidden'); return; }
    _v.set(target.x, target.y, target.z).project(camera);
    const W = window.innerWidth, H = window.innerHeight;
    const behind = _v.z > 1;
    let sx = (_v.x * 0.5 + 0.5) * W;
    let sy = (-_v.y * 0.5 + 0.5) * H;
    let onScreen = !behind && sx > 60 && sx < W - 60 && sy > 60 && sy < H - 60;
    el.classList.remove('hidden');
    let lx, ly;
    if (onScreen) {
      lx = sx; ly = sy;
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
      el.style.transform = 'translate(-50%,-50%) rotate(45deg)';
      el.classList.add('on-target');
    } else {
      // Clamp to the viewport edge, flip when behind the camera.
      let dx = sx - W / 2, dy = sy - H / 2;
      if (behind) { dx = -dx; dy = -dy; }
      const ang = Math.atan2(dy, dx);
      const rx = W / 2 - 46, ry = H / 2 - 46;
      const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
      lx = W / 2 + Math.cos(ang) * k; ly = H / 2 + Math.sin(ang) * k;
      el.style.left = lx + 'px';
      el.style.top = ly + 'px';
      // '➤' already points 0° (right) — no +45 (QA P1).
      el.style.transform = 'translate(-50%,-50%) rotate(' + (ang * 180 / Math.PI) + 'deg)';
      el.classList.remove('on-target');
    }
    const dist = target.dist != null ? Math.round(target.dist) + 'm' : '';
    el.textContent = onScreen ? '◆' : '➤';
    el.title = (target.label || '') + (dist ? ' · ' + dist : '');
    if (distEl) {
      // Hide the label when its marker sits on top of the ND / attitude
      // panel (the cockpit shot had it colliding with the ND caption) —
      // the diamond still marks the target and the ND readout carries
      // the same label + distance + bearing.
      const inPanel = (x, y) => {
        for (const id of ['minimap-wrap', 'horizon-wrap']) {
          const p = $(id);
          if (!p) continue;
          const r = p.getBoundingClientRect();
          if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
        }
        return false;
      };
      if (inPanel(lx, ly)) {
        distEl.classList.add('hidden');
      } else {
        distEl.classList.remove('hidden');
        distEl.textContent = (target.label || '') + (dist ? ' · ' + dist : '');
        // Clamp inside the viewport so the label never clips off the screen
        // edge (the city shot had "CANYON GATE 1/4" cut off at the left).
        const cx2 = Math.max(110, Math.min(W - 110, lx));
        const cy2 = Math.max(44, Math.min(H - 34, ly + (onScreen ? 16 : 24)));
        distEl.style.left = cx2 + 'px';
        distEl.style.top = cy2 + 'px';
      }
    }
  }

  function updateHUD(f, m) {
    const knots = Math.round(f.speed * 1.944);
    const alt = Math.max(0, Math.round(f.pos.y - T.groundHeight(f.pos.x, f.pos.z)));
    const altMsl = Math.max(0, Math.round(f.pos.y));
    const hdg = headingDeg(f.yaw);
    $('hud-speed').textContent = knots;
    // Altitude shows AGL (height above the ground below) — the number a
    // pilot actually flies by; MSL stays in the tooltip (QA P2).
    $('hud-alt').textContent = alt;
    $('hud-alt').title = 'MSL ' + altMsl + ' m';
    $('hud-hdg').innerHTML = String(Math.round(hdg)).padStart(3, '0') + '&deg;';
    $('hud-vs').textContent = (f.vspeed >= 0 ? '+' : '') + f.vspeed.toFixed(1);
    $('hud-score').textContent = m.score;
    $('hud-time').textContent = window.ARUNIKA.missions.formatTime(m.time);
    // Phase timer + gold target (QA P1): the player used to be blind to
    // the medal time cuts. Hidden in free flight (no phases).
    const phaseEl = $('hud-phase'), goldEl = $('hud-phase-gold');
    if (phaseEl && goldEl) {
      if (!m.started) { phaseEl.textContent = '—'; goldEl.textContent = ''; }
      else {
        phaseEl.textContent = window.ARUNIKA.missions.formatTime(m.phaseTime);
        const cuts = window.ARUNIKA.missions.medalCuts &&
          window.ARUNIKA.missions.medalCuts[window.ARUNIKA.missions.missionPhase(m)];
        goldEl.textContent = cuts ? 'GOLD ' + cuts[0] + 's · SILVER ' + cuts[1] + 's' : '';
      }
    }
    // Steady sea breeze from the flight model (m/s -> kt, arrow = where it blows to).
    const w = window.ARUNIKA.aircraft.WIND;
    const wKt = Math.round(Math.hypot(w.x, w.z) * 1.944);
    const wAng = Math.atan2(-w.z, w.x); // screen angle: +x east, -z north
    const arrows = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
    const wArrow = arrows[Math.round(((wAng * 180 / Math.PI) + 360) / 45) % 8];
    $('hud-wind').textContent = wKt + ' kt ' + wArrow;
    $('hud-fuel').textContent = Math.round(f.fuel) + '%';
    $('fuel-fill').style.width = f.fuel + '%';
    $('fuel-fill').style.background = f.fuel < 20 ? '#ff5a4e' : '#37d67a';
    $('hud-thr').textContent = Math.round(f.throttle * 100) + '%';
    $('thr-fill').style.width = (f.throttle * 100) + '%';
    $('hud-dmg').textContent = Math.round(f.damage) + '%';
    $('dmg-fill').style.width = f.damage + '%';
    const cs = compassStrip(hdg);
    $('compass-strip').textContent = cs.text;
    $('compass-strip').style.marginLeft = cs.shift + 'px';
    drawHorizon(f);
    drawMinimap(f, m);
    // Cockpit gauges: 7 instruments (airspeed, altitude, heading, RPM,
    // fuel, score, G load) — the glass dashboard. Altitude is AGL here
    // too; RPM reads ×100 (0..30) so the dial numbers never collide.
    if (!$('cockpit').classList.contains('hidden')) {
      drawGauge('gauge-speed', knots, 180, 6, 'kt');
      drawGauge('gauge-alt', alt, 600, 6, 'm');
      drawGauge('gauge-hdg', hdg, 360, 6, 'deg');
      drawGauge('gauge-rpm', (800 + f.throttle * 1800) / 100, 30, 6, 'rpm×100');
      $('cockpit-fuel').textContent = Math.round(f.fuel) + '%';
      $('cockpit-score').textContent = m.score;
      const gLoad = Math.min(3, 1 / Math.cos(Math.min(1.2, Math.abs(f.roll))));
      $('cockpit-g').textContent = gLoad.toFixed(1) + ' G';
    }
    // Warnings.
    if (f.crashed) showWarn('CRASHED');
    else if (f.fuel <= 0 && f.airborne) showWarn('FUEL EMPTY — GLIDING');
    else if (f.fuel < 15) showWarn('LOW FUEL');
    else if (f.speed < 19 && f.airborne) showWarn('STALL — NOSE DOWN, FULL THROTTLE');
    else if (f.damage >= 50) showWarn('HEAVY DAMAGE');
    else clearWarn();
    // Mission list.
    const list = window.ARUNIKA.missions.missionList(m);
    $('mission-list').innerHTML = list.map((it) =>
      '<div class="m-item' + (it.done ? ' done' : it.active ? ' active' : '') + '">' +
      '<span class="m-dot ' + it.dot + '"></span>' + (it.done ? '✓ ' : it.active ? '▶ ' : '· ') + it.label + '</div>'
    ).join('');
    return { knots, alt, hdg };
  }

  window.ARUNIKA.hud = { updateHUD, showMessage, showWarn, showPhaseBanner, updateTargetArrow, headingDeg };
})();
