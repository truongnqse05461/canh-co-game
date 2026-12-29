// Tiện ích giao diện HTML dùng chung cho các màn hình.
import { hasImage, imageUrl } from './assets.js';
import { audio } from './audio.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const ui = $('#ui');

export const face = (def, className = '') =>
  `<div class="face ${className}" style="--k:${def.color}${hasImage('face_' + def.id) ? `;background-image:url(${imageUrl('face_' + def.id)})` : ''}">${hasImage('face_' + def.id) ? '' : def.pilot[0]}</div>`;

export const formatTime = (t) =>
  `${Math.floor(t / 60)}'${String(Math.floor(t % 60)).padStart(2, '0')}"${String(Math.floor((t * 100) % 100)).padStart(2, '0')}`;

export function setScreen(markup) {
  ui.innerHTML = markup;
  ui.querySelectorAll('button').forEach((button) =>
    button.addEventListener('pointerenter', () => audio.play('click', 0.25, 1.4)),
  );
}

export function onClick(selector, handler) {
  ui.querySelectorAll(selector).forEach((button) =>
    button.addEventListener('click', (event) => {
      audio.play('click', 0.7);
      handler(button, event);
    }),
  );
}

export function openDialog(markup) {
  const dialog = document.createElement('div');
  dialog.className = 'dim';
  dialog.innerHTML = `<div class="card">${markup}</div>`;
  ui.append(dialog);
  dialog.querySelectorAll('[data-x]').forEach(
    (button) =>
      (button.onclick = () => {
        audio.play('click');
        dialog.remove();
      }),
  );
  return dialog;
}
