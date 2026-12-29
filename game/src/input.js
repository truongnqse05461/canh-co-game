// Bàn phím và tay cầm.
import { game } from './game-state.js';
import { clamp } from './math.js';

// keys: phím đang giữ. press: phím vừa nhấn, xóa sau mỗi bước mô phỏng.
export const keys = {};
export const press = {};
let previousButtons = {};

export function clearPresses() {
  for (const code in press) press[code] = false;
}

const SCROLL_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];

export function listenKeyboard({ onKey, onBlur }) {
  addEventListener('keydown', (event) => {
    if (SCROLL_KEYS.includes(event.code) && game.state === 'race') event.preventDefault();
    if (!event.repeat) press[event.code] = true;
    keys[event.code] = true;
    onKey(event.code);
  });
  addEventListener('keyup', (event) => (keys[event.code] = false));
  addEventListener('blur', () => {
    for (const code in keys) keys[code] = false;
    onBlur();
  });
}

export function readInput() {
  const gamepad = navigator.getGamepads?.()[0];
  const axis = (index, deadZone = 0.15) => {
    const value = gamepad?.axes[index] || 0;
    return Math.abs(value) > deadZone ? value : 0;
  };
  const isPressed = (i) => gamepad?.buttons[i]?.pressed;
  const previous = previousButtons;
  const now = { roll: isPressed(5), item: isPressed(2), skill: isPressed(3) };
  const justPressed = (name) => now[name] && !previous[name];
  previousButtons = now;
  const controls = {
    steer: clamp(
      (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) + axis(0),
      -1,
      1,
    ),
    pitch: clamp(
      (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0) - axis(1),
      -1,
      1,
    ),
    drift: keys.Space || isPressed(0) || isPressed(7) > 0.5,
    fire: keys.KeyF || isPressed(1),
    brake: keys.KeyX,
    item: press.KeyE || justPressed('item'),
    skill: press.KeyQ || justPressed('skill'),
    roll: press.ShiftLeft || press.ShiftRight || justPressed('roll'),
  };
  clearPresses();
  return controls;
}
