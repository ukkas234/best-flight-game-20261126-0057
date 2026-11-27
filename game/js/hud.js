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

  function drawMinimap(f, m) {
    const c = $('minimap');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    const S = w / 3600; // world 3600m -> canvas
    ctx.fillStyle = '#0d3a5c'; ctx.fillRect(0, 0, w, h);
    // Islands.
    for (const isl of T.ISLANDS) {
      ctx.fillStyle = isl.name === 'Pulau Api' ? '#8a4a2a' : '#2f7a3d';
      ctx.beginPath();
      ctx.arc((isl.x + 1800) * S, (isl.z + 1800) * S, isl.r * S, 0, Math.PI * 2);
      ctx.fill();
    }
    // Storm cell.
    ctx.fillStyle = 'rgba(120,130,160,0.8)';
    ctx.beginPath();
    ctx.arc((T.STORM.x + 1800) * S, (T.STORM.z + 1800) * S, T.STORM.r * S, 0, Math.PI * 2);
    ctx.fill();
    // Runway.
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect((T.RUNWAY.x - T.RUNWAY.len / 2 + 1800) * S, (T.RUNWAY.z + 1800) * S - 2, T.RUNWAY.len * S, 4);
    // Drop zone.
    ctx.strokeStyle = '#ff7a2c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc((T.DROP_ZONE.x + 1800) * S, (T.DROP_ZONE.z + 1800) * S, 5, 0, Math.PI * 2); ctx.stroke();
    // Next target.
    const phase = window.ARUNIKA.missions.missionPhase(m);
    const tgt = window.ARUNIKA.missions.nextTarget(m);
    if (tgt) {
      const col = phase === 'storm' ? '#9fb4ff' : phase === 'canyon' ? '#c084fc' : phase === 'volcano' ? '#ff7a4d' : phase === 'drop' ? '#ff7a2c' : phase === 'beacons' ? '#37d6c8' : '#ffbe50';
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc((tgt.x + 1800) * S, (tgt.z + 1800) * S, 7, 0, Math.PI * 2); ctx.stroke();
    }
    // Plane: white triangle rotated by heading.
    const px = (f.pos.x + 1800) * S, py = (f.pos.z + 1800) * S;
    const hd = headingDeg(f.yaw) * Math.PI / 180;
    ctx.save();
    ctx.translate(px, py); ctx.rotate(hd);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawGauge(id, value, max, ticks, unit) {
    const c = $(id);
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, cx = w / 2, cy = w / 2, r = w / 2 - 6;
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    // Ticks.
    ctx.fillStyle = '#9fc6e8'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i <= ticks; i++) {
      const a = Math.PI * 0.75 + (i / ticks) * Math.PI * 1.5;
      const v = Math.round((max * i) / ticks);
      const x1 = cx + Math.cos(a) * (r - 4), y1 = cy + Math.sin(a) * (r - 4);
      const x2 = cx + Math.cos(a) * (r - 12), y2 = cy + Math.sin(a) * (r - 12);
      ctx.strokeStyle = '#9fc6e8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillText(String(v), cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24) + 4);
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

  function compassStrip(deg) {
    const marks = ['N', '030', '060', 'E', '120', '150', 'S', '210', '240', 'W', '300', '330'];
    let out = '';
    for (let i = -2; i <= 2; i++) {
      let d = Math.round((deg + i * 30) / 30) * 30;
      d = ((d % 360) + 360) % 360;
      out += (marks[d / 30] || (String(d).padStart(3, '0'))) + '   ';
    }
    return out;
  }

  // Off-screen target arrow: a chevron pinned to the viewport edge, rotated
  // toward the next objective, with its distance. When the target is on
  // screen it becomes a small diamond marker sitting on the target itself.
  const _v = (typeof THREE !== 'undefined') ? new THREE.Vector3() : null;
  function updateTargetArrow(camera, target) {
    const el = $('target-arrow');
    if (!el || !camera || !target || !_v) { if (el) el.classList.add('hidden'); return; }
    _v.set(target.x, target.y, target.z).project(camera);
    const W = window.innerWidth, H = window.innerHeight;
    const behind = _v.z > 1;
    let sx = (_v.x * 0.5 + 0.5) * W;
    let sy = (-_v.y * 0.5 + 0.5) * H;
    let onScreen = !behind && sx > 60 && sx < W - 60 && sy > 60 && sy < H - 60;
    el.classList.remove('hidden');
    if (onScreen) {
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
      const ex = W / 2 + Math.cos(ang) * k, ey = H / 2 + Math.sin(ang) * k;
      el.style.left = ex + 'px';
      el.style.top = ey + 'px';
      el.style.transform = 'translate(-50%,-50%) rotate(' + (ang * 180 / Math.PI + 45) + 'deg)';
      el.classList.remove('on-target');
    }
    const dist = target.dist != null ? Math.round(target.dist) + 'm' : '';
    el.textContent = onScreen ? '◆' : '➤';
    el.title = (target.label || '') + (dist ? ' · ' + dist : '');
  }

  function updateHUD(f, m) {
    const knots = Math.round(f.speed * 1.944);
    const alt = Math.max(0, Math.round(f.pos.y - T.groundHeight(f.pos.x, f.pos.z)));
    const altMsl = Math.max(0, Math.round(f.pos.y));
    const hdg = headingDeg(f.yaw);
    $('hud-speed').textContent = knots;
    $('hud-alt').textContent = altMsl;
    $('hud-hdg').innerHTML = String(Math.round(hdg)).padStart(3, '0') + '&deg;';
    $('hud-vs').textContent = (f.vspeed >= 0 ? '+' : '') + f.vspeed.toFixed(1);
    $('hud-score').textContent = m.score;
    $('hud-time').textContent = window.ARUNIKA.missions.formatTime(m.time);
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
    $('compass-strip').textContent = compassStrip(hdg);
    drawHorizon(f);
    drawMinimap(f, m);
    // Cockpit gauges: 7 instruments (airspeed, altitude, heading, RPM,
    // fuel, score, G load) — the glass dashboard.
    if (!$('cockpit').classList.contains('hidden')) {
      drawGauge('gauge-speed', knots, 180, 6, 'kt');
      drawGauge('gauge-alt', altMsl, 600, 6, 'm');
      drawGauge('gauge-hdg', hdg, 360, 6, 'deg');
      drawGauge('gauge-rpm', 800 + f.throttle * 1800, 3000, 6, 'rpm');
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
