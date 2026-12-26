// 入力欄のすぐ下に出す、直し方の一言
export default function InputError({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-red-700">{children}</p>;
}
