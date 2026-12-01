import {
  NEAR_TERRACE, launchValleyGlide, makeValleyGlide,
  risingAir, sampleValleyGround, tickValleyGlide, valleyLandscape,
} from './valley-glide-trial.mjs?v=121qo';
import {LANDING_BRAKE,setWheelsOnGround} from './valley-glide-contact.mjs?v=121qo';

export const RELAY_VALLEY = {x0:-46, x1:467, z0:-18, z1:143};
export const HIGH_TERRACE = {x0:176, x1:218, z0:73, z1:105};
export const EAST_FIELD = {x0:325, x1:440, z0:65, z1:112};
export const RELAY_LANDINGS = [NEAR_TERRACE, HIGH_TERRACE, EAST_FIELD];

function smooth(v, a, b) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const band = (v, a, b, c, d) => smooth(v, a, b) * (1 - smooth(v, c, d));
const mix = (a, b, t) => a + (b - a) * t;
const inArea = ({x0, x1, z0, z1}, x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

function relayLandscape(x, z) {
  const sides = 13 * band(z, -24, -5, 16, 37) + 18 * band(z, 111, 131, 148, 167);
  const basin = 2 + sides + Math.sin(x * .075 + z * .14) * 1.2;
  let height = mix(valleyLandscape(x, z), basin, smooth(x, 228, 270));

  const river = 24.9 - 15.9 * smooth(x, 112, 148) - 7.6 * smooth(x, 143, 185);
  const riverbank = band(x, 105, 112, 273, 307) * band(z, 32, 43, 70, 76);
  height = mix(height, river, riverbank);

  const terrace = 28.6 - 13.4 * smooth(x, 215, 263) - 4.5 * smooth(x, 251, 270);
  const terraceEdge = band(x, 156, 176, 260, 276) * band(z, 63, 73, 108, 122);
  height = mix(height, terrace, terraceEdge);
  height += 21 * band(x, 261, 283, 291, 313) * band(z, 58, 75, 130, 153);

  const field = band(x, 308, EAST_FIELD.x0, EAST_FIELD.x1, 454)
    * band(z, 53, EAST_FIELD.z0, EAST_FIELD.z1, 122);
  const runoff = .9 * band(x, 68, 84, 268, 294) * band(z, 32, 36, 40, 43);
  return mix(height - runoff, 6.1, field);
}

export function relayGround(x, z) {
  return sampleValleyGround(x, z, RELAY_VALLEY, relayLandscape);
}

export const RELAY_AIR = [
  {x0:29, x1:135, z0:72, z1:98},
  {x0:153, x1:272, z0:43, z1:67},
  {x0:238, x1:295, z0:75, z1:115},
];

export function relayLift(x, y, z) {
  const riverX = band(x, 150, 165, 267, 285);
  const riverZ = band(z, 40, 47, 61, 69);
  const river = riverX * riverZ * (1 - smooth(y, 16, 29)) * 2.43;
  const highX = band(x, 236, 249, 280, 296);
  const highZ = band(z, 68, 79, 105, 118);
  const high = highX * highZ * (1 - smooth(y, 34, 47)) * 6.4;
  return risingAir(x, y, z) + river + high;
}

function landing(s, x, z) {
  const roll = s.speed ** 2 / (2 * LANDING_BRAKE);
  const stopX = x + Math.cos(s.heading) * roll;
  const stopZ = z + Math.sin(s.heading) * roll;
  const fits = area => inArea(area, x, z) && inArea(area, stopX, stopZ);
  if (s.leg === 2) return fits(EAST_FIELD) ? 'arrived' : null;
  // The second hillside is straight ahead of each flat landing area.
  if (Math.abs(s.heading) > .40) return null;
  if (fits(NEAR_TERRACE)) return 'near';
  return s.crossed && fits(HIGH_TERRACE) ? 'far' : null;
}

const firstFlight = {bounds:RELAY_VALLEY, ground:relayGround, lift:relayLift, takeoffEnd:12, landing, physicalLanding:true};
const riverFlight = {...firstFlight, alignLaunch:true, takeoffEnd:147};
const terraceFlight = {...firstFlight, alignLaunch:true, takeoffEnd:251};

export function makeValleyRelay() {
  const state = makeValleyGlide();
  setWheelsOnGround(state,relayGround);
  return {...state,leg:1,route:null};
}

export function launchValleyRelay(s) {
  if (s.phase === 'ready') {
    launchValleyGlide(s);
  } else if (s.phase === 'near' || s.phase === 'far') {
    s.route = s.phase;
    s.leg = 2;
    s.phase = 'launching';
    s.landing = null;
    s.crossed = false;
    s.wind = 0;
    s.rise = 0;
  }
}

export function tickValleyRelay(s, input, dt = 1 / 120) {
  const course = s.leg === 1 ? firstFlight : s.route === 'near' ? riverFlight : terraceFlight;
  tickValleyGlide(s, input, dt, course);
}
