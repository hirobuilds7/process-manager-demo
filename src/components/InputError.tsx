// 入力欄のすぐ下に出す、直し方の一言。出た時に読み上げる
export default function InputError({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-1 text-xs text-red-700 wrap-anywhere">{children}</p>;
}
