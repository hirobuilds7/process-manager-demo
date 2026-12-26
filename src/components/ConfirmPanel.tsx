'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { ignoreNextPress, useCloseTo } from '@/lib/press';

// 消す前に1回確かめる帯。「やめる」に焦点を置き、Esc でも閉じる
export default function ConfirmPanel({
  opener,
  action,
  onConfirm,
  onCancel,
  className = '',
  children,
}: {
  opener: RefObject<HTMLElement | null>; // この帯を開いたボタン
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  useCloseTo(opener);
  useEffect(() => {
    cancel.current?.focus();
    ignoreNextPress(); // 開いたボタンの2度押しが「消す」に当たらないように
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      role="group"
      aria-label="消す前の確認"
      className={`border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`}
    >
      <p id="confirm-text" className="text-sm text-red-800 wrap-anywhere">{children}</p>
      <div className="flex gap-2 shrink-0">
        <button
          ref={cancel}
          aria-describedby="confirm-text"
          onClick={onCancel}
          className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md transition-colors"
        >
          やめる
        </button>
        <button
          onClick={onConfirm}
          className="px-4 py-2 text-sm font-medium bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors shadow-sm"
        >
          {action}
        </button>
      </div>
    </div>
  );
}
