/* missions.js — ARUNIKA SKIES v2 sortie: seven phases, medals, supply drop.
   Ring Run (6 rings) -> Island Hop (3 beacons) -> Storm Run (4 gates) ->
   Canyon Run (4 low gates + a refuel ring) -> Supply Drop (1 crate) ->
   Volcano Survey (3 gates) -> Runway Landing.
   Each phase is timed for a medal (gold/silver/bronze); finishing a phase
   tops the fuel up +15%. Scoring, progress, win/crash outcomes. */
(function () {
  'use strict';
  const T = window.ARUNIKA.terrain;

  // Medal cutoffs per phase, in seconds (gold / silver).
  const MEDAL_CUTS = {
    rings: [75, 120],
    beacons: [75, 120],
    storm: [60, 100],
    canyon: [50, 85],
    drop: [60, 100],
    volcano: [70, 110],
    landing: [90, 150],
  };

  function createMissions() {
    return {
      ringsPassed: 0,
      beaconsVisited: [false, false, false],
      stormPassed: 0,
      canyonPassed: 0,
      refuelTaken: false,
      dropDone: false,
      dropResult: null, // { dist, score, medal }
      volcanoPassed: 0,
      landed: false,
      score: 0,
      time: 0,
      phaseTime: 0,
      phaseStart: 0,
      medals: {}, // phase -> 'gold' | 'silver' | 'bronze'
      started: false,
      finished: false,
      result: null, // 'win' | 'crash' | 'fuel'
      ringFlash: -1,
      beaconFlash: -1,
      stormFlash: -1,
      canyonFlash: -1,
      volcanoFlash: -1,
      crate: null, // live dropped crate { x, y, z, vy } while falling
      crateLanded: false,
    };
  }

  function medalFor(phase, seconds) {
    const cuts = MEDAL_CUTS[phase];
    if (!cuts) return 'bronze';
    if (seconds <= cuts[0]) return 'gold';
    if (seconds <= cuts[1]) return 'silver';
    return 'bronze';
  }
  function medalBonus(medal) {
    return medal === 'gold' ? 150 : medal === 'silver' ? 100 : 50;
  }

  function nextRingTarget(m) {
    return m.ringsPassed < T.RING_COURSE.length ? T.RING_COURSE[m.ringsPassed] : null;
  }
  // Beacons in any order: the next one is the NEAREST unvisited beacon,
  // so the hop never forces a 2 km zig-zag across the map (QA: the fixed
  // Ombak -> Senja -> Hijau order crossed the whole archipelago twice).
  function nextBeaconTarget(m, f) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < T.BEACONS.length; i++) {
      if (m.beaconsVisited[i]) continue;
      const b = T.BEACONS[i];
      const d = f ? Math.hypot(f.pos.x - b.x, f.pos.z - b.z) : i;
      if (d < bestD) { bestD = d; best = { i, ...b }; }
    }
    return best;
  }
  function nextStormTarget(m) {
    return m.stormPassed < T.STORM_GATES.length ? T.STORM_GATES[m.stormPassed] : null;
  }
  function nextCanyonTarget(m) {
    return m.canyonPassed < T.CANYON_GATES.length ? T.CANYON_GATES[m.canyonPassed] : null;
  }
  function nextVolcanoTarget(m) {
    return m.volcanoPassed < T.VOLCANO_GATES.length ? T.VOLCANO_GATES[m.volcanoPassed] : null;
  }

  function missionPhase(m) {
    if (m.ringsPassed < T.RING_COURSE.length) return 'rings';
    if (!m.beaconsVisited.every(Boolean)) return 'beacons';
    if (m.stormPassed < T.STORM_GATES.length) return 'storm';
    if (m.canyonPassed < T.CANYON_GATES.length) return 'canyon';
    if (!m.dropDone) return 'drop';
    if (m.volcanoPassed < T.VOLCANO_GATES.length) return 'volcano';
    return 'landing';
  }

  function phaseLabel(phase) {
    return { rings: 'RING RUN', beacons: 'ISLAND HOP', storm: 'STORM RUN', canyon: 'CANYON RUN', drop: 'SUPPLY DROP', volcano: 'VOLCANO SURVEY', landing: 'LANDING' }[phase] || phase;
  }

  // The next thing the pilot should fly to (world position + label).
  function nextTarget(m, f) {
    const phase = missionPhase(m);
    if (phase === 'rings') { const r = nextRingTarget(m); return r ? { x: r.x, y: r.y, z: r.z, label: 'RING ' + (m.ringsPassed + 1) + '/6' } : null; }
    if (phase === 'beacons') { const b = nextBeaconTarget(m, f); return b ? { x: b.x, y: T.groundHeight(b.x, b.z) + 45, z: b.z, label: 'BEACON — ' + b.name } : null; }
    if (phase === 'storm') { const g = nextStormTarget(m); return g ? { x: g.x, y: g.y, z: g.z, label: 'STORM GATE ' + (m.stormPassed + 1) + '/4' } : null; }
    if (phase === 'canyon') { const g = nextCanyonTarget(m); return g ? { x: g.x, y: g.y, z: g.z, label: 'CANYON GATE ' + (m.canyonPassed + 1) + '/4' } : null; }
    if (phase === 'drop') return { x: T.DROP_ZONE.x, y: T.groundHeight(T.DROP_ZONE.x, T.DROP_ZONE.z) + 110, z: T.DROP_ZONE.z, label: 'DROP ZONE — ' + (document.body.classList.contains('touch') ? 'TAP DROP' : 'SPACE TO DROP') };
    if (phase === 'volcano') { const g = nextVolcanoTarget(m); return g ? { x: g.x, y: g.y, z: g.z, label: 'SURVEY GATE ' + (m.volcanoPassed + 1) + '/3' } : null; }
    return { x: T.RUNWAY.x, y: T.RUNWAY.y + 14, z: T.RUNWAY.z, label: 'LAND — RUNWAY 09' };
  }

  function awardPhase(m, phase, f) {
    const secs = m.time - m.phaseStart;
    const medal = medalFor(phase, secs);
    m.medals[phase] = medal;
    m.score += medalBonus(medal);
    if (f) f.fuel = Math.min(100, f.fuel + 15); // top-up at every phase line
    m.phaseStart = m.time;
    return medal;
  }

  // Called every frame; returns event strings for HUD/audio.
  function stepMissions(m, f, dt) {
    const evs = [];
    if (!m.started || m.finished) return evs;
    m.time += dt;
    m.phaseTime = m.time - m.phaseStart;
    const phase = missionPhase(m);

    // Refuel ring: claimable in ANY phase until taken (Argon P1 — it used
    // to expire the moment gate 4/4 flipped the phase to 'drop').
    if (!m.refuelTaken) {
      const r = T.REFUEL_RING;
      if (Math.hypot(f.pos.x - r.x, f.pos.y - r.y, f.pos.z - r.z) < 22) {
        m.refuelTaken = true;
        if (f) f.fuel = Math.min(100, f.fuel + 25);
        m.score += 50;
        evs.push('refuel');
      }
    }

    if (phase === 'rings') {
      const ring = nextRingTarget(m);
      if (ring) {
        const d = Math.hypot(f.pos.x - ring.x, f.pos.y - ring.y, f.pos.z - ring.z);
        if (d < 22) {
          m.ringsPassed++;
          m.score += 100;
          m.ringFlash = m.ringsPassed - 1;
          evs.push('ring');
          if (m.ringsPassed === T.RING_COURSE.length) { evs.push('ringsDone'); evs.push('medal:' + awardPhase(m, 'rings', f)); }
        }
      }
    } else if (phase === 'beacons') {
      const b = nextBeaconTarget(m, f);
      if (b) {
        const gy = T.groundHeight(b.x, b.z);
        const d = Math.hypot(f.pos.x - b.x, f.pos.y - (gy + 45), f.pos.z - b.z);
        if (d < 55) {
          m.beaconsVisited[b.i] = true;
          m.score += 150;
          m.beaconFlash = b.i;
          evs.push('beacon');
          if (m.beaconsVisited.every(Boolean)) { evs.push('beaconsDone'); evs.push('medal:' + awardPhase(m, 'beacons', f)); }
        }
      }
    } else if (phase === 'storm') {
      const g = nextStormTarget(m);
      if (g) {
        const d = Math.hypot(f.pos.x - g.x, f.pos.y - g.y, f.pos.z - g.z);
        if (d < 20) {
          m.stormPassed++;
          m.score += 120;
          m.stormFlash = m.stormPassed - 1;
          evs.push('stormGate');
          if (m.stormPassed === T.STORM_GATES.length) { evs.push('stormDone'); evs.push('medal:' + awardPhase(m, 'storm', f)); }
        }
      }
    } else if (phase === 'canyon') {
      const g = nextCanyonTarget(m);
      if (g) {
        const d = Math.hypot(f.pos.x - g.x, f.pos.y - g.y, f.pos.z - g.z);
        if (d < 26) { // forgiving capture: gates are 190 m apart and the
          // autopilot turns at 55 m/s; 20 m was missed for 97 s in testing
          m.canyonPassed++;
          m.score += 130;
          m.canyonFlash = m.canyonPassed - 1;
          evs.push('canyonGate');
          if (m.canyonPassed === T.CANYON_GATES.length) { evs.push('canyonDone'); evs.push('medal:' + awardPhase(m, 'canyon', f)); }
        }
      }
    } else if (phase === 'drop') {
      // The crate falls on its own once dropped (handled by main.js via m.crate).
      if (m.crate && !m.crateLanded) {
        m.crate.vy = Math.min(m.crate.vy + 9 * dt, 7);
        m.crate.y -= m.crate.vy * dt;
        const gy = T.groundHeight(m.crate.x, m.crate.z);
        if (m.crate.y <= gy + 1.5) {
          m.crate.y = gy + 1.5;
          const dist = Math.hypot(m.crate.x - T.DROP_ZONE.x, m.crate.z - T.DROP_ZONE.z);
          if (dist > 120) {
            // Missed the island entirely (sea / far away): the drop does
            // NOT count — reset so the pilot must fly another pass.
            m.crate = null;
            m.crateLanded = false;
            evs.push('dropMissed');
          } else {
            m.crateLanded = true;
            const acc = Math.max(0, 300 - Math.round(dist * 4));
            m.score += acc;
            const medal = dist < 12 ? 'gold' : dist < 25 ? 'silver' : 'bronze';
            m.medals.drop = medal;
            m.score += medalBonus(medal);
            if (f) f.fuel = Math.min(100, f.fuel + 15);
            m.phaseStart = m.time;
            m.dropResult = { dist: Math.round(dist), score: acc, medal };
            m.dropDone = true;
            evs.push('dropLanded');
            evs.push('medal:' + medal);
          }
        }
      }
    } else if (phase === 'volcano') {
      const g = nextVolcanoTarget(m);
      if (g) {
        const d = Math.hypot(f.pos.x - g.x, f.pos.y - g.y, f.pos.z - g.z);
        if (d < 20) {
          m.volcanoPassed++;
          m.score += 150;
          m.volcanoFlash = m.volcanoPassed - 1;
          evs.push('volcanoGate');
          if (m.volcanoPassed === T.VOLCANO_GATES.length) { evs.push('volcanoDone'); evs.push('medal:' + awardPhase(m, 'volcano', f)); }
        }
      }
    }

    // Landing: only counts once every phase is done.
    if (phase === 'landing' && f.onGround && !f.airborne && f.speed < 3 && !f.crashed) {
      const onRunway = Math.abs(f.pos.x - T.RUNWAY.x) < T.RUNWAY.len / 2 &&
        Math.abs(f.pos.z - T.RUNWAY.z) < T.RUNWAY.w / 2 + 4;
      if (onRunway) {
        m.landed = true;
        m.finished = true;
        m.result = 'win';
        const secs = m.time - m.phaseStart;
        const medal = medalFor('landing', secs);
        m.medals.landing = medal;
        const timeBonus = Math.max(0, 1200 - Math.floor(m.time) * 2);
        const fuelBonus = Math.floor(f.fuel) * 5;
        m.score += timeBonus + fuelBonus + medalBonus(medal);
        evs.push('win');
      }
    }
    if (f.crashed && !m.finished) {
      m.finished = true;
      m.result = 'crash';
      evs.push('crash');
    }
    // Out of fuel AND rolled to a stop: no way to take off again, so end
    // the sortie instead of soft-locking the player (QA P0 — previously
    // the game just sat there forever). No runway exemption needed: in the
    // landing phase a stop on the strip already fired 'win' above and set
    // m.finished, so this only catches genuine dead ends.
    if (f.fuel <= 0 && f.onGround && !f.airborne && f.speed < 3 && !m.finished) {
      m.finished = true;
      m.result = 'fuel';
      evs.push('fuelOut');
    }
    if (f.fuel <= 0 && f.airborne && !m.finished) {
      evs.push('fuelEmpty');
    }
    return evs;
  }

  // Drop the crate from the plane. Returns false if not in drop phase.
  function dropCrate(m, f) {
    if (missionPhase(m) !== 'drop' || m.crate) return false;
    m.crate = { x: f.pos.x, y: f.pos.y - 2, z: f.pos.z, vy: 0 };
    return true;
  }

  // Compact: one row per phase, with progress — the list must fit the HUD.
  function missionList(m) {
    const ph = missionPhase(m);
    const row = (label, done, active, dot, prog) => ({
      label: label + (prog ? ' — ' + prog : ''), done, active, dot,
    });
    return [
      row('RING RUN', m.ringsPassed === T.RING_COURSE.length, ph === 'rings', 'gold', m.ringsPassed + '/6'),
      row('ISLAND HOP', m.beaconsVisited.every(Boolean), ph === 'beacons', 'teal', m.beaconsVisited.filter(Boolean).length + '/3'),
      row('STORM RUN', m.stormPassed === T.STORM_GATES.length, ph === 'storm', 'blue', m.stormPassed + '/4'),
      row('CANYON RUN', m.canyonPassed === T.CANYON_GATES.length, ph === 'canyon', 'violet', m.canyonPassed + '/4'),
      row('SUPPLY DROP', m.dropDone, ph === 'drop', 'orange', m.dropDone && m.dropResult ? m.dropResult.dist + 'm off' : ph === 'drop' ? (document.body.classList.contains('touch') ? 'TAP DROP' : 'SPACE to drop') : ''),
      row('VOLCANO SURVEY', m.volcanoPassed === T.VOLCANO_GATES.length, ph === 'volcano', 'red', m.volcanoPassed + '/3'),
      row('LANDING', m.landed, ph === 'landing', 'white', ''),
    ];
  }

  function formatTime(t) {
    const s = Math.floor(t);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  // Progression: medal points + pilot rank (visible on the contract board).
  // Seven phases, 21 points max: 3 per gold.
  const MEDAL_POINTS = { gold: 3, silver: 2, bronze: 1 };
  const RANKS = [
    { at: 0, name: 'CADET' },
    { at: 7, name: 'PILOT' },
    { at: 12, name: 'SENIOR PILOT' },
    { at: 16, name: 'WING COMMANDER' },
    { at: 20, name: 'MASTER PILOT' },
  ];
  function medalPoints(medals) {
    let p = 0;
    for (const k in medals) p += MEDAL_POINTS[medals[k]] || 0;
    return p;
  }
  function pilotRank(points) {
    let cur = RANKS[0], next = null;
    for (let i = 0; i < RANKS.length; i++) {
      if (points >= RANKS[i].at) cur = RANKS[i];
      else { next = RANKS[i]; break; }
    }
    return { name: cur.name, points, next: next ? { name: next.name, at: next.at } : null };
  }

  window.ARUNIKA.missions = {
    createMissions, stepMissions, missionPhase, phaseLabel, nextTarget, missionList,
    formatTime, nextRingTarget, nextBeaconTarget, nextStormTarget, nextCanyonTarget, nextVolcanoTarget,
    dropCrate, medalBonus, medalPoints, pilotRank, medalCuts: MEDAL_CUTS,
  };
})();
