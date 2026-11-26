/* hud.js — every instrument: HUD numbers, compass strip, artificial horizon,
   minimap, cockpit gauges, mission checklist, flash messages, warnings. */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;

  const $ = (id) => document.getElementById(id);
  let msgTimer = null;

  function showMessage(text, ms) {
    const el = $('message');
    el.textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.textContent = ''; }, ms || 2200);
  }
  function showWarn(text) { $('warn').textContent = text; }
  function clearWarn() { $('warn').textContent = ''; }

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
      ctx.fillStyle = '#2f7a3d';
      ctx.beginPath();
      ctx.arc((isl.x + 1800) * S, (isl.z + 1800) * S, isl.r * S, 0, Math.PI * 2);
      ctx.fill();
    }
    // Runway.
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect((T.RUNWAY.x - T.RUNWAY.len / 2 + 1800) * S, (T.RUNWAY.z + 1800) * S - 2, T.RUNWAY.len * S, 4);
    // Next ring / beacon target.
    const phase = window.ARUNIKA.missions.missionPhase(m);
    let tx = null, ty = null, col = '#ffbe50';
    if (phase === 'rings') { const r = window.ARUNIKA.missions.nextRingTarget(m); if (r) { tx = r.x; ty = r.z; } }
    else if (phase === 'beacons') { const b = window.ARUNIKA.missions.nextBeaconTarget(m); if (b) { tx = b.x; ty = b.z; col = '#37d6c8'; } }
    else { tx = T.RUNWAY.x; ty = T.RUNWAY.z; col = '#ffffff'; }
    if (tx !== null) {
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc((tx + 1800) * S, (ty + 1800) * S, 7, 0, Math.PI * 2); ctx.stroke();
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
    // Cockpit gauges.
    if (!$('cockpit').classList.contains('hidden')) {
      drawGauge('gauge-speed', knots, 180, 6, 'kt');
      drawGauge('gauge-alt', altMsl, 600, 6, 'm');
      drawGauge('gauge-hdg', hdg, 360, 12, 'deg');
      $('cockpit-fuel').textContent = Math.round(f.fuel) + '%';
      $('cockpit-score').textContent = m.score;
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

  window.ARUNIKA.hud = { updateHUD, showMessage, showWarn, headingDeg };
})();
