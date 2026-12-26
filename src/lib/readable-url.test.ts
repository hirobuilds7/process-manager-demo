import { describe, expect, it } from 'vitest';
import { readableUrl } from './readable-url';

describe('壊れた URL', () => {
  it.each([
    ['/job/%E0%A4%A', '/job/%25E0%25A4%25A'],
    ['/process/%ZZ?a=1', '/process/%25ZZ?a=1'],
    ['/%', '/%25'],
  ])('%s は、% をただの字に直す', (path, fixed) => {
    const url = readableUrl(`https://example.com${path}`)!;
    expect(url).toBe(`https://example.com${fixed}`);
    expect(readableUrl(url)).toBeNull(); // 直した URL は、もう直さない（行き来を繰り返さない）
  });
  it('壊れていない URL は触らない', () => {
    for (const path of ['/', '/job/j1', '/job/%E3%81%82', '/import?x=%ZZ']) expect(readableUrl(`https://example.com${path}`)).toBeNull();
  });
});
