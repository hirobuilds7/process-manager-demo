// 長い知らせの文。「」の中の名は、途中で折らない（1行に入らない長さの時だけ折る）
export default function Message({ text }: { text: string }) {
  return text.split(/(「[^「」]+」)/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="inline-block max-w-full">
        {part}
      </span>
    ) : (
      part
    )
  );
}
