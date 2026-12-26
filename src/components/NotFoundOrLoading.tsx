import Link from 'next/link';

// 番号の案件・工程が無い時の案内（読み込みが済むまでは「読み込み中…」）
export default function NotFoundOrLoading({ loaded, what }: { loaded: boolean; what: string }) {
  return (
    <div className="mx-auto max-w-2xl w-full px-6 py-12">
      {loaded ? (
        <>
          <p className="text-sm text-slate-700 text-pretty">この{what}は見つかりません。足した案件と工程は、足したタブの中だけで見られます。日が変わると消えます。</p>
          <Link href="/" className="mt-4 inline-block py-2 text-sm text-blue-700 underline">一覧に戻る</Link>
        </>
      ) : (
        <p className="text-sm text-slate-500">読み込み中…</p>
      )}
    </div>
  );
}
