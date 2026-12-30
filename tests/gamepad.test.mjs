import test from 'node:test';
import assert from 'node:assert/strict';
import { installGamepad } from '../web/input.js';

function setupGamepad(initialPads) {
  let pads = initialPads;
  let nextFrame = null;
  const listeners = new Map();
  const events = { down: [], up: [], move: [], scroll: [] };
  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { getGamepads: () => pads },
    configurable: true,
    writable: true,
  });
  globalThis.requestAnimationFrame = (fn) => {
    nextFrame = fn;
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {
    nextFrame = null;
  };
  const gamepad = installGamepad({
    onMove: (dx, dy) => events.move.push([dx, dy]),
    onButtonDown: (button) => events.down.push(button),
    onButtonUp: (button) => events.up.push(button),
    onScroll: (dx, dy) => events.scroll.push([dx, dy]),
  });
  const tick = (now = 16) => {
    const fn = nextFrame;
    nextFrame = null;
    fn?.(now);
  };
  return {
    events,
    tick,
    setPads(next) {
      pads = next;
    },
    disconnect() {
      for (const fn of listeners.get('gamepaddisconnected') || []) fn({});
    },
    gamepad,
  };
}

function makePad(pressed = []) {
  const buttons = Array.from({ length: 16 }, (_, index) => ({
    pressed: pressed.includes(index),
    value: pressed.includes(index) ? 1 : 0,
  }));
  return { connected: true, axes: [0, 0, 0, 0], buttons };
}

test('gamepad releases held buttons when the pad disappears', () => {
  const env = setupGamepad([makePad([0])]);
  env.tick();
  assert.deepEqual(env.events.down, [0]);
  assert.deepEqual(env.events.up, []);

  env.setPads([]);
  env.tick();
  env.tick();
  assert.deepEqual(env.events.up, [0]);

  env.gamepad.stop();
});

test('gamepad disconnect event releases held buttons immediately', () => {
  const env = setupGamepad([makePad([1, 2])]);
  env.tick();
  assert.deepEqual(env.events.down, [1, 2]);

  env.disconnect();
  assert.deepEqual(env.events.up, [1, 2]);
  env.tick();
  assert.deepEqual(env.events.up, [1, 2]);

  env.gamepad.stop();
});

test('disconnected slot does not release buttons of a connected pad', () => {
  const env = setupGamepad([{ connected: false, axes: [], buttons: [] }, makePad([0])]);
  env.tick();
  env.tick();
  env.tick();
  assert.deepEqual(env.events.down, [0]);
  assert.deepEqual(env.events.up, []);

  env.gamepad.stop();
});
