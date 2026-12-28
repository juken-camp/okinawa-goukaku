import { areas } from './judgement.js';
import { pressed } from './ui.js';

export function areaTabs(element, active, onSelect) {
  element.replaceChildren();
  for (const areaName of areas) {
    const button = document.createElement('button');
    button.textContent = areaName === '南部' ? '南部・那覇' : areaName;
    button.dataset.area = areaName;
    button.setAttribute('aria-pressed', String(areaName === active));
    button.onclick = () => {
      pressed(element, 'area', areaName);
      onSelect(areaName);
    };
    element.append(button);
  }
}
