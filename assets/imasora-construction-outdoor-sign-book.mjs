import {signDesign} from './imasora-construction-outdoor-signs.mjs?v=121rg';
import {paintName} from './imasora-construction-concrete/paint-colors.mjs';

const parts = {board:'文字の板', stand:'支柱・台座'};
const designKey = d => JSON.stringify(signDesign(d));

export function createOutdoorSignBook({host, signs, selected, ready, save, use, paint}) {
  const panel = document.createElement('details');
  panel.className = 'outdoor-sign-book';
  panel.innerHTML = '<summary>看板の設計帳</summary><button type="button" data-record>この看板の文字と色を記録</button><label>保存した図面<select></select></label><div data-colors></div><button type="button" data-use>この図面で新しい看板をつくる</button><div class="outdoor-sign-tools" data-paint-actions></div><button type="button" data-forget>図面を外す</button><div data-confirm hidden><span>設計帳からこの図面を外しますか？</span><div class="outdoor-sign-tools"><button type="button" data-yes>外す</button><button type="button" data-no>残す</button></div></div>';
  host.append(panel);
  const get = selector => panel.querySelector(selector);
  const select = get('select');
  const partButtons = {};
  let lastList = '';
  let removing = null;
  const current = () => (signs()?.book ?? []).find(d => designKey(d) === select.value);
  for (const [part, label] of Object.entries(parts)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label + 'を図面の色でぬる';
    button.onclick = () => {
      const color = current()?.paint[part];
      if (ready() && selected() && color) paint(part, color);
    };
    get('[data-paint-actions]').append(button);
    partButtons[part] = button;
  }

  function refresh() {
    if (!panel.open) return;
    const book = signs()?.book ?? [];
    const list = JSON.stringify(book);
    if (list !== lastList) {
      const previous = select.value;
      select.replaceChildren();
      for (const design of book) {
        const label = [design.text, ...Object.values(design.paint).map(color => paintName(color))].join('・');
        select.add(new Option(label, designKey(design)));
      }
      if (book.some(d => designKey(d) === previous)) select.value = previous;
      if (!book.length) select.add(new Option('まだ図面がありません', ''));
      lastList = list;
    }
    const enabled = ready(), sign = selected(), design = current();
    get('[data-record]').disabled = !enabled || !sign || book.length >= 32 || book.some(d => designKey(d) === designKey(sign));
    select.disabled = !enabled || !book.length;
    get('[data-use]').disabled = !enabled || !design;
    const samples = get('[data-colors]');
    const key = design ? designKey(design) : '';
    if (samples.dataset.design !== key) {
      samples.dataset.design = key;
      samples.replaceChildren();
      if (design) for (const [part, label] of Object.entries(parts)) {
        const color = design.paint[part];
        const chip = document.createElement('span');
        const swatch = document.createElement('i');
        swatch.setAttribute('aria-hidden', 'true');
        swatch.style.backgroundColor = color ?? '#d4ac78';
        chip.append(swatch, label + '　' + (color ? paintName(color) : '木地'));
        samples.append(chip);
      }
    }
    for (const [part,button] of Object.entries(partButtons)) {
      const color = design?.paint[part];
      button.hidden = !color || !sign;
      button.disabled = !enabled || sign?.paint?.[part] === color;
    }
    if (removing !== key) removing = null;
    get('[data-forget]').hidden = !design || Boolean(removing);
    get('[data-forget]').disabled = !enabled;
    get('[data-confirm]').hidden = !removing;
    get('[data-yes]').disabled = get('[data-no]').disabled = !enabled;
  }

  get('[data-record]').onclick = async () => {
    const sign = selected();
    if (!ready() || !sign) return;
    const key = designKey(sign);
    if (await save({op:'remember',id:sign.id})) {
      refresh();
      select.value = key;
      refresh();
    }
  };
  get('[data-use]').onclick = () => {
    const design = current();
    if (ready() && design) use(design);
  };
  get('[data-forget]').onclick = () => { if (ready()) { removing = select.value; refresh(); } };
  get('[data-no]').onclick = () => { removing = null; refresh(); };
  get('[data-yes]').onclick = async () => {
    if (!ready() || !removing || removing !== select.value) return;
    const design = current();
    if (design && await save({op:'forget',design})) { removing = null; refresh(); }
  };
  select.onchange = () => { removing = null; refresh(); };
  panel.ontoggle = () => { removing = null; refresh(); };
  return {refresh};
}
