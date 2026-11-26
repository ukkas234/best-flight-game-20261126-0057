/* missions.js — the sortie: Ring Run (6 rings) -> Island Hop (3 beacons) ->
   Runway Landing. Scoring, progress, and win/crash outcomes. */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;

  function createMissions() {
    return {
      ringsPassed: 0,
      beaconsVisited: [false, false, false],
      landed: false,
      score: 0,
      time: 0,
      started: false,
      finished: false,
      result: null, // 'win' | 'crash' | 'fuel'
      ringFlash: -1,
      beaconFlash: -1,
    };
  }

  function nextRingTarget(m) {
    return m.ringsPassed < T.RING_COURSE.length ? T.RING_COURSE[m.ringsPassed] : null;
  }
  function nextBeaconTarget(m) {
    for (let i = 0; i < T.BEACONS.length; i++) if (!m.beaconsVisited[i]) return { i, ...T.BEACONS[i] };
    return null;
  }

  // Called every frame; returns event strings for HUD/audio.
  function stepMissions(m, f, dt) {
    const evs = [];
    if (!m.started || m.finished) return evs;
    m.time += dt;
    const phase = missionPhase(m);
    if (phase === 'rings') {
      const ring = nextRingTarget(m);
      if (ring) {
        const d = Math.hypot(f.pos.x - ring.x, f.pos.y - ring.y, f.pos.z - ring.z);
        if (d < 22) {
          m.ringsPassed++;
          m.score += 100;
          m.ringFlash = m.ringsPassed - 1;
          evs.push('ring');
          if (m.ringsPassed === T.RING_COURSE.length) evs.push('ringsDone');
        }
      }
    } else if (phase === 'beacons') {
      const b = nextBeaconTarget(m);
      if (b) {
        const gy = T.groundHeight(b.x, b.z);
        const d = Math.hypot(f.pos.x - b.x, f.pos.y - (gy + 45), f.pos.z - b.z);
        if (d < 55) {
          m.beaconsVisited[b.i] = true;
          m.score += 150;
          m.beaconFlash = b.i;
          evs.push('beacon');
          if (m.beaconsVisited.every(Boolean)) evs.push('beaconsDone');
        }
      }
    }
    // Landing: only counts once rings + beacons are done.
    if (phase === 'landing' && f.onGround && !f.airborne && f.speed < 3 && !f.crashed) {
      const onRunway = Math.abs(f.pos.x - T.RUNWAY.x) < T.RUNWAY.len / 2 &&
        Math.abs(f.pos.z - T.RUNWAY.z) < T.RUNWAY.w / 2 + 4;
      if (onRunway) {
        m.landed = true;
        m.finished = true;
        m.result = 'win';
        const timeBonus = Math.max(0, 1200 - Math.floor(m.time) * 2);
        const fuelBonus = Math.floor(f.fuel) * 5;
        m.score += timeBonus + fuelBonus;
        evs.push('win');
      }
    }
    if (f.crashed && !m.finished) {
      m.finished = true;
      m.result = 'crash';
      evs.push('crash');
    }
    if (f.fuel <= 0 && f.airborne && !m.finished) {
      evs.push('fuelEmpty');
    }
    return evs;
  }

  function missionPhase(m) {
    if (m.ringsPassed < T.RING_COURSE.length) return 'rings';
    if (!m.beaconsVisited.every(Boolean)) return 'beacons';
    return 'landing';
  }

  function missionList(m) {
    const items = [];
    for (let i = 0; i < T.RING_COURSE.length; i++) {
      items.push({ label: 'Ring ' + (i + 1) + ' / ' + T.RING_COURSE.length, done: i < m.ringsPassed, active: i === m.ringsPassed && missionPhase(m) === 'rings', dot: 'gold' });
    }
    T.BEACONS.forEach((b, i) => {
      items.push({ label: 'Beacon — ' + b.name, done: m.beaconsVisited[i], active: missionPhase(m) === 'beacons' && nextBeaconTarget(m) && nextBeaconTarget(m).i === i, dot: 'teal' });
    });
    items.push({ label: 'Land on Runway 09', done: m.landed, active: missionPhase(m) === 'landing', dot: 'white' });
    return items;
  }

  function formatTime(t) {
    const s = Math.floor(t);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  window.ARUNIKA.missions = { createMissions, stepMissions, missionPhase, missionList, formatTime, nextRingTarget, nextBeaconTarget };
})();
