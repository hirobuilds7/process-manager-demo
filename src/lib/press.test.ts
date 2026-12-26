import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let target: EventTarget;
let ignoreNextPress: (from?: 'any' | 'keyboard') => void;

// 押して、通ったかを返す（止めた押しは、既定の動きも止まる）
const fire = (type: string, values: object) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), values));
const mouse = (x: number, y: number) => fire('mousedown', { detail: 1, clientX: x, clientY: y }) && fire('click', { detail: 1, clientX: x, clientY: y });
const enter = () => fire('keydown', { key: 'Enter' }) && fire('click', { detail: 0, clientX: 0, clientY: 0 });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  target = new EventTarget();
  vi.stubGlobal('window', target);
  ({ ignoreNextPress } = await import('./press'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('続けて押した2度目を止める', () => {
  it('同じ場所の2度目だけを止め、すぐ次に押した別のボタンは通す', () => {
    mouse(100, 100);
    ignoreNextPress();
    expect(mouse(104, 98)).toBe(false);
    expect(mouse(220, 100)).toBe(true);
  });
  it('0.5秒たてば、同じ場所も通す', () => {
    mouse(100, 100);
    ignoreNextPress();
    vi.advanceTimersByTime(500);
    expect(mouse(100, 100)).toBe(true);
  });
  it('押しっぱなしの Enter は止め、Tab で移した後の Enter は通す', () => {
    enter();
    ignoreNextPress();
    expect(enter()).toBe(false);
    fire('keydown', { key: 'Tab' });
    expect(enter()).toBe(true);
  });
  it('キーボードの分だけを止める時は、同じ場所のクリックも通す', () => {
    mouse(100, 100);
    ignoreNextPress('keyboard');
    expect(mouse(100, 100)).toBe(true);
    expect(enter()).toBe(false);
  });
});
