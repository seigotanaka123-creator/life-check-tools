const clamp01 = v => Math.max(0, Math.min(1, v));

// The envelope moves independently of the crests, so a run alternates
// between calm swells and groups with steeper, faster cross-waves.
export function waveStrength(x, z, t, seed) {
  const q = -z - t * 1.3;
  const band = .5 + .37 * Math.sin(q * .039 - .9 + seed)
    + .14 * Math.sin(q * .071 + 1.1 - seed * .31) + .09 * Math.sin(x * .047 + q * .019);
  const mix = clamp01((band - .14) / .73);
  return mix * mix * (3 - 2 * mix);
}

function swellHeight(x, z, t, seed) {
  const strength = waveStrength(x, z, t, seed);
  const q = -z - t * 5.3;
  const r = -z - t * 8.1;
  const swell = Math.sin(q * .116 + Math.sin(x * .064 + seed) * .73 + .26 * Math.sin(q * .029 + seed));
  const long = Math.sin(q * .067 - x * .055 + seed * .71);
  const chop = Math.sin(r * .168 - x * .107 + seed * .52) + .24 * Math.sin(r * .249 + x * .153 - seed);
  return 5 + (2.2 + 3.7 * strength) * (swell + .10 * strength * (swell * swell - .5))
    + (.62 + .85 * strength) * long + (.18 + 1.08 * strength) * chop;
}

export function waveHeight(x, z, t, seed) {
  const edge = Math.max(0, Math.abs(x) - 36);
  return swellHeight(x, z, t, seed) + 11 * (1 - Math.exp(-.0011 * edge * edge));
}

export function openWaveStrength(x, z, t, seed) {
  const drift = -z - 1.2 * t;
  const bend = 9 * Math.sin(drift * .018 + seed * .55) + 3.5 * Math.sin(drift * .047 + seed);
  const band = .5 + .43 * Math.sin((x - bend) * .062 + drift * .004 + seed * .5)
    + .09 * Math.sin(drift * .048 - x * .02 + seed);
  const s = clamp01((band - .22) / .56);
  return s * s * (3 - 2 * s);
}

function openCrest(x, z, t, seed, strength) {
  const q = -z - t * 5.1;
  const phase = q * .106 + .62 * Math.sin(x * .051 + seed) + .22 * Math.sin(q * .031 - x * .041);
  return Math.sin(phase + .24 * strength * Math.sin(phase));
}

export function openWaveHeight(x, z, t, seed) {
  const strength = openWaveStrength(x, z, t, seed);
  const crest = openCrest(x, z, t, seed, strength);
  const cross = Math.sin((-.38 * z - .84 * x - 6 * t) * .104 + seed * .61);
  const chop = Math.sin((.55 * x - .79 * z - t * 7.4) * .185 + seed);
  return 4.9 + (1.06 + 2.17 * strength) * (crest + .17 * strength * (crest * crest - .42))
    + (.39 + .52 * strength) * cross + .23 * strength * strength * chop;
}

// Rendering uses the same coordinates, coefficients and wave clocks as contact.
export const WAVE_STRENGTH_GLSL = `
  float swellStrength(vec2 p, float time, float seed) {
    float q=-p.y-time*1.3;
    float band=.5+.37*sin(q*.039-.9+seed)+.14*sin(q*.071+1.1-seed*.31)+.09*sin(p.x*.047+q*.019);
    return smoothstep(.14,.87,band);
  }`;

export const WAVE_HEIGHT_GLSL = WAVE_STRENGTH_GLSL + `
  float swellHeight(vec2 p, float time, float seed) {
    float strength=swellStrength(p,time,seed);
    float q=-p.y-time*5.3, r=-p.y-time*8.1;
    float swell=sin(q*.116+sin(p.x*.064+seed)*.73+.26*sin(q*.029+seed));
    float longWave=sin(q*.067-p.x*.055+seed*.71);
    float chop=sin(r*.168-p.x*.107+seed*.52)+.24*sin(r*.249+p.x*.153-seed);
    return 5.+(2.2+3.7*strength)*(swell+.10*strength*(swell*swell-.5))
      +(.62+.85*strength)*longWave+(.18+1.08*strength)*chop;
  }
  float variableHeight(vec2 p, float time, float seed) {
    float edge=max(0.,abs(p.x)-36.);
    return swellHeight(p,time,seed)+11.*(1.-exp(-.0011*edge*edge));
  }
  float openStrength(vec2 p, float time, float seed) {
    float drift=-p.y-time*1.2;
    float bend=9.*sin(drift*.018+seed*.55)+3.5*sin(drift*.047+seed);
    float band=.5+.43*sin((p.x-bend)*.062+drift*.004+seed*.5)+.09*sin(drift*.048-p.x*.02+seed);
    return smoothstep(.22,.78,band);
  }
  float openCrest(vec2 p, float time, float seed, float strength) {
    float q=-p.y-time*5.1;
    float phase=q*.106+.62*sin(p.x*.051+seed)+.22*sin(q*.031-p.x*.041);
    return sin(phase+.24*strength*sin(phase));
  }
  float openHeight(vec2 p, float time, float seed) {
    float strength=openStrength(p,time,seed), crest=openCrest(p,time,seed,strength);
    float crossSwell=sin((-.38*p.y-.84*p.x-6.*time)*.104+seed*.61);
    float chop=sin((.55*p.x-.79*p.y-time*7.4)*.185+seed);
    return 4.9+(1.06+2.17*strength)*(crest+.17*strength*(crest*crest-.42))
      +(.39+.52*strength)*crossSwell+.23*strength*strength*chop;
  }`;
