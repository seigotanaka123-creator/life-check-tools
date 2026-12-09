import {isRaceCommandEvent} from '../assets/imasora-race-controls.mjs?v=121sf-race-input';

// A flight launched at the stand follows the parent world's active input.
export function installFlightDisplay() {
  let host;
  try {
    if (window.parent !== window && window.parent.IMASORA_CONTROL_DISPLAY?.detectInput) host = window.parent;
  } catch { /* A cross-origin frame behaves like standalone play. */ }

  const root = document.documentElement;
  const coarsePointer = matchMedia('(pointer: coarse)');
  const deviceMode = () => coarsePointer.matches ? 'touch' : 'keyboard';
  function display(mode) {
    if (root.dataset.controlDisplay === mode) return;
    root.dataset.controlDisplay = mode;
    window.dispatchEvent(new Event('imasora-control-display-change'));
  }

  const sync = () => display(host.IMASORA_CONTROL_DISPLAY.mode);
  function detectInput(event) {
    if (!event.isTrusted) return;
    if (event.type === 'keydown' && !isRaceCommandEvent(event)) return;
    if (host) {
      host.IMASORA_CONTROL_DISPLAY.detectInput(event);
      return;
    }
    if (event.type === 'pointerdown') {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') display('touch');
      else if (event.pointerType === 'mouse') display('keyboard');
      return;
    }
    if (/^(?:Key[A-Z]|Digit[0-9]|Numpad\w+|Arrow\w+|Enter|Space|Tab|F8|ShiftLeft|ShiftRight|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Comma|Period|Slash|Backslash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote|IntlBackslash|IntlRo|IntlYen)$/.test(event.code)) display('keyboard');
  }

  window.addEventListener('keydown', detectInput, true);
  window.addEventListener('pointerdown', detectInput, true);
  if (host) {
    function connect() {
      host.addEventListener('imasora-control-display-change', sync);
      sync();
    }
    window.addEventListener('pageshow', connect);
    window.addEventListener('pagehide', () => host.removeEventListener('imasora-control-display-change', sync));
    connect();
  } else {
    coarsePointer.addEventListener?.('change', () => display(deviceMode()));
    display(deviceMode());
  }
}
