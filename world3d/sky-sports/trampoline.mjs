const tau = 2 * Math.PI;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const wrap = n => Math.atan2(Math.sin(n), Math.cos(n));
const attemptOrder = [0, 1, 0, 1];

function newJumper(x) {
  return { x, home: x, y: 0, z: -1, vx: 0, vy: 0, angle: 0, tuck: 0, flight: 0,
    depth: 0, springSpeed: 0, airborne: false, ready: false, landing: '', score: 0,
    combo: 0, turns: 0, hops: 0, judged: 0, curlTime: 0, recovering: 0, buffered: 0, landedAt: 0 };
}

export function newTrampoline() {
  return {
    time: 0, phase: 'ready', active: 0, act: 0, until: 0, message: '',
    jumpers: [newJumper(-9), newJumper(9)]
  };
}

export function startTrampoline(game) {
  game.phase = 'play';
}

export function matHeight(game, x, z) {
  let dent = 0;
  for (const jumper of game.jumpers) {
    const spread = Math.exp(-((x - jumper.home) ** 2 + (z + 1) ** 2) * .058);
    dent += (jumper.depth + .18 * Math.sin(game.time * 2.4 + x * .38) * (x - jumper.home)) * spread;
  }
  return .14 * Math.cos(z * .2 + x * .12) - dent;
}

function launch(jumper) {
  jumper.airborne = true;
  const extra = jumper.ready ? Math.min(6.2, jumper.springSpeed * .53) : 0;
  jumper.vy = 20 + extra;
  jumper.angle = 0;
  jumper.tuck = 0;
  jumper.flight = 0;
  jumper.curlTime = 0;
  jumper.hops++;
  jumper.ready = false;
  jumper.buffered = 0;
}

function land(jumper, game, floor) {
  const speed = -jumper.vy;
  const tilt = (matHeight(game, jumper.x + .25, jumper.z) - matHeight(game, jumper.x - .25, jumper.z)) * 2;
  const turns = Math.max(0, Math.round(jumper.angle / tau));
  const footDown = Math.abs(wrap(jumper.angle)) < .96 && jumper.tuck < .7 && Math.abs(jumper.vx - tilt * 1.8) < 6.5;
  jumper.y = floor;
  jumper.airborne = false;
  jumper.angle = 0;
  jumper.springSpeed = -clamp(speed * (footDown ? .65 : .38), 1, 20);
  jumper.depth = Math.max(jumper.depth, 0);
  jumper.vy = 0;
  jumper.ready = false;
  jumper.judged++;
  jumper.landedAt = game.time;
  jumper.turns += footDown ? turns : 0;
  if (footDown) {
    if (turns) jumper.combo++;
    jumper.score += 40 + turns * 120 + (turns ? (jumper.combo - 1) * 45 : 0);
    jumper.landing = turns ? (turns + '回転、着地成功！') : '着地成功';
  } else {
    jumper.combo = 0;
    jumper.recovering = .66;
    jumper.buffered = 0;
    jumper.landing = '着地が乱れた。足元を立て直そう';
  }
  game.message = jumper.landing;
}

function cpuInput(jumper, game) {
  const start = game.act === 1 ? .17 : .12;
  return {
    jump: !jumper.airborne && (jumper.hops === jumper.turnBase || jumper.ready || game.time-jumper.landedAt>.8),
    tuck: jumper.flight > start && jumper.angle < tau - .55,
    x: clamp((jumper.home + Math.sin(jumper.hops * 2.2) - jumper.x) * .22, -.48, .48)
  };
}

export function stepTrampoline(game, input, dt) {
  if (game.phase === 'ready' || game.phase === 'finished') return;
  game.time += dt;
  if (game.phase === 'wait' && game.time >= game.until) {
    if (++game.act >= attemptOrder.length) {
      game.phase = 'finished';
      return;
    }
    game.active = attemptOrder[game.act];
    game.message = '';
    game.phase = 'play';
  }
  for (const jumper of game.jumpers) {
    const force = jumper.depth * 48 - jumper.springSpeed * 5.1;
    jumper.springSpeed += force * dt;
    jumper.depth -= jumper.springSpeed * dt;
    if (Math.abs(jumper.depth) < .001 && Math.abs(jumper.springSpeed) < .008) jumper.depth = jumper.springSpeed = 0;
    if (!jumper.airborne) jumper.y = matHeight(game, jumper.x, jumper.z);
    jumper.recovering = Math.max(0, jumper.recovering - dt);
  }
  if (game.phase !== 'play') return;
  const p = game.jumpers[game.active];
  const round = Math.floor(game.act / 2);
  p.turnBase = round * 3;
  const keys = game.active === 0 ? input : cpuInput(p, game);
  if (keys.jump) p.buffered = .24;
  p.buffered = Math.max(0, p.buffered - dt);
  p.ready = !p.airborne && p.springSpeed > 1.55 && p.depth > .33 && p.recovering === 0;
  if (!p.airborne && p.recovering === 0 && p.buffered > 0) {
    launch(p);
    game.message = '';
  }
  const lane = p.home + clamp((keys.x || 0) * 5.1, -5.1, 5.1);
  const targetVx = clamp((lane - p.x) * (p.airborne ? 1.18 : .7), -7.2, 7.2);
  p.vx += (targetVx - p.vx) * Math.min(1, dt * 5.7);
  p.x += p.vx * dt;
  const floor = matHeight(game, p.x, p.z);
  if (!p.airborne) {
    p.y = floor;
    p.tuck = Math.max(0, p.tuck - dt * 7);
    return;
  }
  p.flight += dt;
  p.tuck += ((keys.tuck ? 1 : 0) - p.tuck) * (1 - Math.exp(-dt * 10));
  if (keys.tuck) p.curlTime += dt;
  if (p.curlTime > .06) p.angle += (1.03 + p.tuck * 5.95) * dt;
  p.vy -= 29 * dt;
  p.y += p.vy * dt;
  if (p.y > floor || p.vy > 0) return;
  land(p, game, floor);
  if (p.judged >= p.turnBase + 3) {
    game.phase = 'wait';
    game.until = game.time + 1.28;
  }
}
