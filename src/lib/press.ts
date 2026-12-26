import { useEffect, type RefObject } from 'react';

const IGNORE_MS = 500;

// 押すと、その場の部品が消えて下の行が上がってくる所で使う。
// ダブルクリックの2度目が、上がってきた別の行に当たって画面が移るのを防ぐ。
// 押し下げ（mousedown）も止める（通すと、何も無い所を押した事になってキーボードの位置が消える）
// from が 'keyboard' の時は、キーボードで押した分だけ止める（すぐ次に押した、別のボタンのクリックは通す）
export function ignoreNextPress(from: 'any' | 'keyboard' = 'any') {
  const stop = (e: Event) => {
    if (from === 'keyboard' && (e as MouseEvent).detail > 0) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const kinds = ['mousedown', 'click'];
  kinds.forEach((kind) => window.addEventListener(kind, stop, true));
  setTimeout(() => kinds.forEach((kind) => window.removeEventListener(kind, stop, true)), IGNORE_MS);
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
