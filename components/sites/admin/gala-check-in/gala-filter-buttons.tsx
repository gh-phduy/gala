'use client';

interface GalaFilterButtonsProps<Key extends string> {
  label: string;
  value: Key;
  options: readonly { key: Key; label: string; count?: number }[];
  onChange: (key: Key) => void;
}

/** Các bộ lọc chia đều chiều ngang, luôn thấy đủ kể cả trên điện thoại nhỏ. */
export function GalaFilterButtons<Key extends string>({
  label,
  value,
  options,
  onChange,
}: GalaFilterButtonsProps<Key>) {
  return (
    <div
      role='group'
      aria-label={label}
      className='grid gap-2'
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      {options.map((item) => (
        <button
          key={item.key}
          type='button'
          aria-pressed={value === item.key}
          onClick={() => onChange(item.key)}
          className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 text-sm font-semibold leading-tight transition sm:min-h-12 sm:flex-row sm:gap-1.5 sm:text-base ${
            value === item.key
              ? 'border-foreground bg-foreground text-background'
              : 'border-border bg-card text-foreground hover:bg-muted'
          }`}
        >
          <span>{item.label}</span>
          <span className='tabular-nums'>{item.count ?? '–'}</span>
        </button>
      ))}
    </div>
  );
}
