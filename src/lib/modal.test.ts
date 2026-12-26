import { describe, expect, it } from 'vitest';
import { outsidePress, tabTarget } from './modal';

describe('窓の外を押した時だけ閉じる', () => {
  const backdrop = 'backdrop';
  // ブラウザは、押した所と離した所がちがうと、両方を包む背景を click の的にする
  const drag = (down: string, up: string) => {
    const press = outsidePress();
    press.down({ target: down, currentTarget: backdrop });
    press.up({ target: up, currentTarget: backdrop });
    return press.click({ target: down === up ? down : backdrop, currentTarget: backdrop });
  };
  it('背景を押して離した時は閉じる', () => expect(drag(backdrop, backdrop)).toBe(true));
  it('字を選ぶドラッグを背景で離しても閉じない', () => expect(drag('案件名の欄', backdrop)).toBe(false));
  it('背景から窓の中へ動かした時も閉じない', () => expect(drag(backdrop, '案件名の欄')).toBe(false));
  it('窓の中のボタンは閉じない', () => expect(drag('ボタン', 'ボタン')).toBe(false));
  it('前に押した所を、次のクリックに持ち越さない', () => {
    const press = outsidePress();
    press.down({ target: backdrop, currentTarget: backdrop });
    press.up({ target: backdrop, currentTarget: backdrop });
    expect(press.click({ target: 'Enter で押したボタン', currentTarget: backdrop })).toBe(false);
    expect(press.click({ target: backdrop, currentTarget: backdrop })).toBe(false);
  });
});

describe('Tab は窓の中を回る', () => {
  const items = ['閉じる', '客先', '追加する'];
  it('最後の次は最初、最初の前は最後', () => {
    expect(tabTarget(items, '追加する', false)).toBe('閉じる');
    expect(tabTarget(items, '閉じる', true)).toBe('追加する');
    expect(tabTarget(items, null, true)).toBe('追加する'); // 開いた直後（窓そのものに焦点）
  });
  it('途中はブラウザに任せる', () => {
    expect(tabTarget(items, '客先', false)).toBeNull();
    expect(tabTarget(items, '客先', true)).toBeNull();
    expect(tabTarget(items, null, false)).toBeNull();
  });
});
