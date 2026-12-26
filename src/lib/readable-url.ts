// 「/job/%E0%A4%A」のように % の後ろが壊れた URL は、Next が頁を選ぶ前に 500 になる。
// % をただの字に直した URL を返す（頁の側で「見つかりません」と出せる）。壊れていなければ null
export function readableUrl(url: string): string | null {
  const { origin, pathname, search } = new URL(url);
  try {
    decodeURIComponent(pathname);
    return null;
  } catch {
    return `${origin}${pathname.replaceAll('%', '%25')}${search}`;
  }
}
