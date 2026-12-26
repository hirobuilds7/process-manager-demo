import Link from 'next/link';

// 無い番地を開いた時の案内
export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl w-full px-6 py-12">
      <p className="text-sm text-slate-700 text-pretty">このページは見つかりません。アドレスが違うか、なくなったページです。</p>
      <Link href="/" className="mt-4 inline-block py-2 text-sm text-blue-700 underline">一覧に戻る</Link>
    </div>
  );
}
