// The competitive clock and both riders wait for the same start signal.
export function createSlopePresentation({cue, landing, sound}) {
  let countdown = 0;
  let previousLanding = null;
  let lastTech = 0;

  function showCue(word, kind) {
    if (cue.dataset.kind === kind && !cue.hidden) return;
    cue.hidden = false;
    cue.dataset.kind = kind;
    const label = document.createElement('b');
    label.textContent = word;
    cue.replaceChildren(label);
    sound?.signal(kind);
  }

  function reset(isContest) {
    countdown = isContest ? 3 : 0;
    previousLanding = null;
    lastTech = 0;
    landing.hidden = cue.hidden = true;
    if (countdown) showCue('3', 'three');
  }

  function advanceStart(seconds) {
    if (countdown <= 0) return seconds;
    const leftover = seconds - countdown;
    countdown = Math.max(0, countdown - seconds);
    const beat = Math.ceil(countdown);
    showCue(['スタート！','1','2','3'][beat], ['go','one','two','three'][beat]);
    return Math.max(0, leftover);
  }

  function update(run, time) {
    if (countdown > 0) return;
    if (time >= .62) cue.hidden = true;
    if (run.time !== null) {
      landing.hidden = true;
      return;
    }
    const hit = run.lastLanding;
    if (!hit) return;
    if (hit !== previousLanding) {
      previousLanding = hit;
      const gain = Math.round((run.tech - lastTech) * 10) / 10;
      lastTech = run.tech;
      landing.hidden = !hit.clean || (!hit.move && !hit.linked);
      if (!landing.hidden) {
        landing.dataset.line = hit.small ? 'small' : 'big';
        landing.firstElementChild.textContent = hit.move || 'ストレート';
        landing.lastElementChild.textContent = (hit.linked ? '小波をつないだ！' : (hit.small ? '小波' : '大波') + 'に着地')
          + (gain > 0 ? '　技 ＋' + gain.toFixed(1) : '');
        landing.firstElementChild.animate?.(
          matchMedia('(prefers-reduced-motion: reduce)').matches ? [] : [{transform:'translateX(-8px)'},{transform:'translateX(0)'}],
          {duration:160,easing:'ease-out'});
      }
    }
    if (time - hit.time >= 1.7) landing.hidden = true;
  }

  return {reset, advanceStart, update, get counting() { return countdown > 0; }};
}
