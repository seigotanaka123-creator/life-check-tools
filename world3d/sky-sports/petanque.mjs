const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const roles = [0, 2, 1, 3, 2, 0, 3, 1];
export const throwZ = 23;

export function court(x, z) {
  const mound = -.87 * Math.exp(-((x - 13) ** 2 * .017 + (z + 10) ** 2 * .013));
  return .62 * Math.sin(x * .13 + z * .056) * Math.cos(z * .093) + mound
    + .021 * Math.max(0, Math.abs(x) - 27) ** 2 + .05 * Math.max(0, -z - 24, z - 33) ** 2;
}

export function newPetanque() {
  return {
    time: 0, phase: 'aim', turn: 0, end: 1, scores: [0, 0], angle: 0, arc: .31,
    charge: 0, holding: false, jump: 0, jumpSpeed: 0, until: 0, shots: 0,
    jackShift: 0, balls: [], move: null, message: '', leader: null,
    jack: makeBall('jack', 0, -9, .59)
  };
}

function makeBall(owner, x, z, radius) {
  return { owner, x, z, y: court(x, z) + radius, radius, vx: 0, vz: 0, vy: 0, airborne: false };
}

export function turnOwner(game) {
  return (roles[game.turn] + (game.end % 2 === 0 ? 2 : 0)) % 4;
}

export function petanqueShot(owner, angle, arc, power, jump = 0) {
  const b = makeBall(owner, 0, throwZ - 1.4, 1.02);
  b.y += 1.9 + jump;
  const speed = 13 + power * 26;
  b.vx = Math.sin(angle) * speed * Math.cos(arc);
  b.vz = -Math.cos(angle) * speed * Math.cos(arc);
  b.vy = Math.sin(arc) * speed;
  b.airborne = true;
  return b;
}

function roll(b, dt) {
  const before = court(b.x, b.z);
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  const ground = court(b.x, b.z) + b.radius;
  if (b.airborne) {
    b.vy -= 27 * dt;
    b.y += b.vy * dt;
    if (b.y > ground) return;
    b.y = ground;
    if (b.vy < -5.7) {
      b.vy *= -.24;
      b.vx *= .76;
      b.vz *= .76;
      return;
    }
    b.airborne = false;
    b.vx *= .81;
    b.vz *= .81;
    b.vy = 0;
  }
  b.y = ground;
  if (Math.hypot(b.vx, b.vz) < .69) {
    b.vx = b.vz = 0;
    return;
  }
  const drag = Math.exp(-(b.owner === 'jack' ? 2.0 : 2.45) * dt);
  const slopeX = (court(b.x + .2, b.z) - court(b.x - .2, b.z)) / .4;
  const slopeZ = (court(b.x, b.z + .2) - court(b.x, b.z - .2)) / .4;
  b.vx = (b.vx - 17 * slopeX * dt) * drag;
  b.vz = (b.vz - 17 * slopeZ * dt) * drag;
  if (ground - b.radius - before > .3) {
    b.vx *= .92;
    b.vz *= .92;
  }
}

function collide(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
  const r = a.radius + b.radius;
  if (Math.abs(dy) >= r || Math.abs(dx) >= r || Math.abs(dz) >= r) return;
  const gap = Math.hypot(dx, dz, dy);
  if (gap >= r || gap < .001) return;
  const nx = dx / gap, nz = dz / gap, ny = dy / gap;
  const compression = r - gap;
  a.x -= nx * compression * .55;
  a.z -= nz * compression * .55;
  b.x += nx * compression * .55;
  b.z += nz * compression * .55;
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz + (a.vy - b.vy) * ny;
  if (closing <= 0) return;
  const aMass = a.radius ** 2, bMass = b.radius ** 2;
  const impulse = 1.72 * closing / (1 / aMass + 1 / bMass);
  a.vx -= nx * impulse / aMass;
  a.vz -= nz * impulse / aMass;
  b.vx += nx * impulse / bMass;
  b.vz += nz * impulse / bMass;
  if (a.airborne) a.vy -= ny * impulse / aMass;
  if (b.airborne) b.vy += ny * impulse / bMass;
}

function rollSet(balls, dt) {
  for (const ball of balls) roll(ball, dt);
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) collide(balls[i], balls[j]);
  }
  for (const ball of balls) {
    const floor = court(ball.x, ball.z) + ball.radius;
    if (!ball.airborne || ball.y < floor) ball.y = floor;
  }
}

function inMotion(ball) {
  return ball.airborne || Math.hypot(ball.vx, ball.vz) > .46;
}

export function nearestBalls(game) {
  return game.balls.map(b => ({ b, d: Math.hypot(b.x - game.jack.x, b.z - game.jack.z) })).sort((a, b) => a.d - b.d);
}

function findCPUAim(game) {
  const owner = turnOwner(game);
  const team = owner < 2;
  const base = Math.atan2(game.jack.x, throwZ - game.jack.z);
  let best = null;
  for (let i = 0; i < 55; i++) {
    const p = .38 + (i % 11) * .052;
    const angle = base + Math.floor(i / 11 - 2) * .073;
    const arc = .27 + (i % 3) * .13;
    const balls = [game.jack, ...game.balls].map(ball => ({ ...ball }));
    balls.push(petanqueShot(owner, angle, arc, p));
    for (let j = 0; j < 160; j++) rollSet(balls, 1 / 35);
    const distances = balls.slice(1).map(b => ({ own: (b.owner < 2) === team, d: Math.hypot(b.x - balls[0].x, b.z - balls[0].z) }));
    const own = Math.min(...distances.filter(b => b.own).map(b => b.d));
    const opponent = Math.min(12, ...distances.filter(b => !b.own).map(b => b.d));
    const score = own - opponent * .7 + Math.sin(i * 2.076 + game.end * game.turn) * .51;
    if (!best || score < best.score) best = { angle, arc, p, score };
  }
  return best;
}

function throwBall(game, angle, arc, power, jump) {
  game.balls.push(petanqueShot(turnOwner(game), angle, arc, power, jump));
  game.phase = 'rolling';
  game.message = '';
  game.shots++;
  game.jackStart = { x: game.jack.x, z: game.jack.z };
  game.until = game.time + .65;
}

function finishThrow(game) {
  const distance = Math.hypot(game.jack.x - game.jackStart.x, game.jack.z - game.jackStart.z);
  game.jackShift = distance;
  const nearest = nearestBalls(game);
  const blue = nearest[0].b.owner < 2;
  game.leader = blue ? 0 : 1;
  game.message = distance > 1 ? '金の的球が動いた！' : blue ? '青がいちばん近い' : '赤がいちばん近い';
  game.move = null;
  game.charge = 0;
  if (++game.turn < roles.length) {
    game.phase = 'wait';
    game.until = game.time + 1.05;
    return;
  }
  const rival = nearest.find(b => (b.b.owner < 2) !== blue);
  const points = nearest.filter(b => (b.b.owner < 2) === blue && (!rival || b.d < rival.d)).length;
  game.scores[game.leader] += points;
  game.message = (blue ? '青' : '赤') + 'に ' + points + ' 点';
  game.phase = game.end >= 2 ? 'finished' : 'end';
}

export function nextEnd(game) {
  if (game.phase !== 'end') return;
  const scores = game.scores;
  const end = game.end + 1;
  Object.assign(game, newPetanque(), { scores, end });
  game.jack = makeBall('jack', -4.6, -7, .59);
  game.phase = 'wait';
  game.until = .75;
}

export function stepPetanque(game, input, dt) {
  game.time += dt;
  if (game.jump > 0 || game.jumpSpeed > 0) {
    game.jump = Math.max(0, game.jump + game.jumpSpeed * dt);
    game.jumpSpeed -= 29 * dt;
    if (game.jump === 0) game.jumpSpeed = 0;
  }
  if (game.phase === 'aim') {
    game.angle = clamp(game.angle + input.x * .72 * dt, -.95, .95);
    game.arc = clamp(game.arc + input.z * .65 * dt, .13, .96);
    if (input.jump && game.jump === 0) game.jumpSpeed = 12.2;
    if (input.hold) game.charge = Math.min(1, game.charge + dt * .72);
    if (game.holding && !input.hold) throwBall(game, game.angle, game.arc, Math.max(.16, game.charge), game.jump);
    game.holding = input.hold;
  } else if (game.phase === 'rolling') {
    rollSet([game.jack, ...game.balls], dt);
    if (game.time > game.until && !game.balls.some(inMotion) && !inMotion(game.jack)) finishThrow(game);
  } else if (game.phase === 'wait' && game.time >= game.until) {
    if (turnOwner(game) === 0) game.phase = 'aim';
    else {
      game.move = findCPUAim(game);
      game.phase = 'cpu';
      game.until = game.time + .68;
    }
  } else if (game.phase === 'cpu' && game.time >= game.until) {
    const { angle, arc, p } = game.move;
    throwBall(game, angle, arc, p, 0);
  }
}

export function aimPreview(game) {
  const specimen = petanqueShot(0, game.angle, game.arc, game.holding ? Math.max(.16, game.charge) : .53, game.jump);
  const points = [];
  for (let i = 0; i < 110; i++) {
    roll(specimen, 1 / 30);
    if (i % 3 === 0) points.push([specimen.x, specimen.y, specimen.z]);
    if (!specimen.airborne) break;
  }
  return points;
}
