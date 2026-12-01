// The mountain stand and the flight share the world's display preference.
export function installFlightDisplay(button) {
  const store = 'imasora-control-display-v1';
  let host = null;
  try {
    if (window.parent !== window && window.parent.IMASORA_CONTROL_DISPLAY) host = window.parent;
  } catch { /* Standalone play also works in a cross-origin frame. */ }

  function savedMode() {
    try {
      const saved = localStorage.getItem(store);
      if (saved === 'keyboard' || saved === 'touch') return saved;
    } catch {}
    return matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  }

  function display(mode) {
    const root = document.documentElement;
    if (root.dataset.controlDisplay === mode) return;
    root.dataset.controlDisplay = mode;
    const label = mode === 'touch' ? 'キーボード操作表示に切り替え' : 'スマホ操作用表示に切り替え';
    const key = document.createElement('kbd');
    key.textContent = 'F2';
    button.replaceChildren(label + ' ', key);
    window.dispatchEvent(new Event('imasora-control-display-change'));
  }
  const sync = () => display(host?.IMASORA_CONTROL_DISPLAY.mode ?? savedMode());
  function toggle() {
    if (host) { host.IMASORA_CONTROL_DISPLAY.toggle(); return; }
    const mode = document.documentElement.dataset.controlDisplay === 'touch' ? 'keyboard' : 'touch';
    try { localStorage.setItem(store, mode); } catch {}
    display(mode);
  }

  button.hidden = false;
  button.addEventListener('click', toggle);
  window.addEventListener('keydown', event => {
    if (event.code !== 'F2' || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (!event.repeat) toggle();
  });
  function connect() {
    host?.addEventListener('imasora-control-display-change', sync);
    sync();
  }
  window.addEventListener('pageshow', connect);
  window.addEventListener('pagehide', () => host?.removeEventListener('imasora-control-display-change', sync));
  window.addEventListener('storage', event => { if (!host && event.key === store) sync(); });
  connect();
}
