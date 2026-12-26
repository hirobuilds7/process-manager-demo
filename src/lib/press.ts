import { useEffect, type RefObject } from 'react';

const IGNORE_MS = 500;
const SAME_PLACE_PX = 30;
const CAPTURE = { capture: true };

// 最後に押した場所。キーボードで動かした時は無し
let lastPress: { x: number; y: number } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('mousedown', (e) => (lastPress = { x: e.clientX, y: e.clientY }), CAPTURE);
  window.addEventListener('keydown', () => (lastPress = null), CAPTURE);
}

// 押すと、その場の部品が消えて下の行が上がってくる所で使う。
// ダブルクリックの2度目が、上がってきた別の行に当たって画面が移るのを防ぐ。
// 押し下げ（mousedown）も止める（通すと、何も無い所を押した事になってキーボードの位置が消える）。
// 止めるのは、同じ場所をもう一度押した分と、続けて押した Enter・スペースだけ。
// すぐ次に押した別のボタンは通す（Tab などでキーボードの位置を移した後の Enter も通す）
// from が 'keyboard' の時は、キーボードで押した分だけ止める
export function ignoreNextPress(from: 'any' | 'keyboard' = 'any') {
  const place = lastPress;
  const stop = (e: MouseEvent) => {
    const byMouse = e.detail > 0;
    if (byMouse && (from === 'keyboard' || !place || Math.hypot(e.clientX - place.x, e.clientY - place.y) > SAME_PLACE_PX)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') end();
  };
  const end = () => {
    window.removeEventListener('mousedown', stop, CAPTURE);
    window.removeEventListener('click', stop, CAPTURE);
    window.removeEventListener('keydown', onKey, CAPTURE);
  };
  window.addEventListener('mousedown', stop, CAPTURE);
  window.addEventListener('click', stop, CAPTURE);
  window.addEventListener('keydown', onKey, CAPTURE);
  setTimeout(end, IGNORE_MS);
}

// 開いた部品（追加の欄・確かめの帯）が閉じた時の後始末。
// キーボードの位置を元のボタンへ戻す（戻さないと、画面の頭からになる）
export function useCloseTo(opener: RefObject<HTMLElement | null>) {
  useEffect(
    () => () => {
      opener.current?.focus();
      ignoreNextPress();
    },
    [opener]
  );
}
