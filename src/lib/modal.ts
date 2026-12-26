type MouseAt = { target: unknown; currentTarget: unknown };

// 窓の外（背景）を押して、背景で離した時だけ閉じる。
// 窓の中で字を選ぶドラッグを背景で離すと、ブラウザは背景の click にするので、click だけでは見分けられない
export function outsidePress() {
  let outside = false;
  const onBackdrop = (e: MouseAt) => e.target === e.currentTarget;
  return {
    down: (e: MouseAt) => {
      outside = onBackdrop(e);
    },
    up: (e: MouseAt) => {
      outside = outside && onBackdrop(e);
    },
    click: (e: MouseAt): boolean => {
      const close = outside && onBackdrop(e);
      outside = false;
      return close;
    },
  };
}

// Tab を窓の中で回す。次に焦点を置く物を返す（null はブラウザに任せる）
export function tabTarget<T>(items: T[], active: T | null, back: boolean): T | null {
  const at = active === null ? -1 : items.indexOf(active);
  if (back) return at <= 0 ? (items.at(-1) ?? null) : null;
  return at === items.length - 1 ? (items[0] ?? null) : null;
}
