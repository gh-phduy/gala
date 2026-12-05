'use client';

import { useMemo, useState } from 'react';
import { Crown, Search, Users, X } from 'lucide-react';
import type {
  GalaPublicLayoutSeat,
  GalaPublicLayoutTable,
} from '@/types/admin/gala-check-in.type';
import { GalaGuestPhoto } from './gala-guest-display';

const pad2 = (n: number) => String(n).padStart(2, '0');

function fold(text: string | undefined | null): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

type Result =
  | {
      kind: 'seat';
      key: string;
      seat: GalaPublicLayoutSeat;
      title: string;
      detail: string;
    }
  | {
      kind: 'table';
      key: string;
      tableNo: number;
      title: string;
      detail: string;
      icon: 'rep' | 'table';
    };

const MAX_RESULTS = 30;

/**
 * Ô tìm trên sơ đồ bàn: gõ tên khách, mã VN, doanh nghiệp, chức vụ, người mời,
 * đại diện bàn, ghi chú bàn, hoặc số bàn ("12", "bàn 12") để biết ngồi ở đâu.
 */
export function GalaFloorplanSearch({
  tables,
  onPickSeat,
  onPickTable,
}: {
  tables: GalaPublicLayoutTable[];
  onPickSeat: (seat: GalaPublicLayoutSeat) => void;
  onPickTable: (tableNo: number) => void;
}) {
  const [query, setQuery] = useState('');
  const q = fold(query);

  const results = useMemo<Result[]>(() => {
    if (q.length < 2 && !/^\d{1,2}$/.test(q)) return [];
    const out: Result[] = [];
    const tableNoMatch = /^(ban\s*)?(\d{1,2})$/.exec(q);

    for (const table of tables) {
      const label = `Bàn ${pad2(table.no)}`;
      // Số bàn.
      if (tableNoMatch && Number(tableNoMatch[2]) === table.no) {
        const taken = table.seats.filter((s) => s.registered).length;
        out.unshift({
          kind: 'table',
          key: `t-${table.no}`,
          tableNo: table.no,
          title: label,
          detail: `${taken}/${table.seats.length} khách${table.rep ? ` · Đại diện: ${table.rep.name}` : ''}`,
          icon: 'table',
        });
      }
      // Đại diện bàn, ghi chú bàn.
      if (
        table.rep &&
        q.length >= 2 &&
        (fold(table.rep.name).includes(q) ||
          fold(table.rep.label).includes(q) ||
          fold(table.rep.company).includes(q) ||
          fold(table.rep.actaCode).includes(q))
      ) {
        out.push({
          kind: 'table',
          key: `r-${table.no}`,
          tableNo: table.no,
          title: table.rep.name,
          detail: [`Đại diện ${label}`, table.rep.label]
            .filter(Boolean)
            .join(' · '),
          icon: 'rep',
        });
      }
      if (q.length < 2) continue;
      // Khách và ghế đang giữ.
      for (const seat of table.seats) {
        if (seat.registered) {
          const hay = fold(
            `${seat.name} ${seat.actaCode} ${seat.company ?? ''} ${seat.jobTitle ?? ''} ${seat.invitedBy ?? ''}`,
          );
          if (!hay.includes(q)) continue;
          out.push({
            kind: 'seat',
            key: `s-${seat.id}`,
            seat,
            title: seat.name,
            detail: [
              `${label} · Ghế ${seat.no}`,
              seat.actaCode,
              seat.checkedIn ? 'Đã có mặt' : '',
              seat.invitedBy ? `Khách mời của ${seat.invitedBy}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
          });
        } else if (seat.heldFor && fold(seat.heldFor).includes(q)) {
          out.push({
            kind: 'seat',
            key: `h-${seat.id}`,
            seat,
            title: `Ghế giữ cho ${seat.heldFor}`,
            detail: `${label} · Ghế ${seat.no} · còn trống`,
          });
        }
      }
    }
    return out.slice(0, MAX_RESULTS);
  }, [q, tables]);

  const searching = q.length >= 2 || /^\d{1,2}$/.test(q);

  return (
    <div className='relative'>
      <label htmlFor='gala-floor-search' className='sr-only'>
        Tìm trên sơ đồ bàn
      </label>
      <Search
        className='pointer-events-none absolute left-4 top-[1.6rem] h-5 w-5 -translate-y-1/2 text-muted-foreground'
        aria-hidden='true'
      />
      <input
        id='gala-floor-search'
        type='search'
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder='Tìm tên khách, mã VN, doanh nghiệp, đại diện, số bàn…'
        autoComplete='off'
        enterKeyHint='search'
        className='h-[3.2rem] w-full rounded-xl border border-input bg-background pl-11 pr-11 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring'
      />
      {query && (
        <button
          type='button'
          onClick={() => setQuery('')}
          aria-label='Xóa ô tìm'
          className='absolute right-2 top-[1.6rem] inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full hover:bg-muted'
        >
          <X className='h-4 w-4' aria-hidden='true' />
        </button>
      )}

      {searching && (
        <div className='mt-2 max-h-[60dvh] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg'>
          {results.length === 0 ? (
            <p className='px-3 py-4 text-sm text-muted-foreground'>
              Không thấy gì khớp “{query.trim()}”.
            </p>
          ) : (
            <ul className='grid gap-0.5'>
              {results.map((r) => (
                <li key={r.key}>
                  <button
                    type='button'
                    onClick={() =>
                      r.kind === 'seat' && r.seat.registered
                        ? onPickSeat(r.seat)
                        : onPickTable(
                            r.kind === 'seat' ? r.seat.tableNo : r.tableNo,
                          )
                    }
                    className='flex min-h-14 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-muted'
                  >
                    {r.kind === 'seat' && r.seat.registered ? (
                      <GalaGuestPhoto
                        guest={{
                          fullName: r.seat.name,
                          photoUrl: r.seat.photoUrl,
                        }}
                        className='h-10 w-10 rounded-full text-sm'
                      />
                    ) : (
                      <span className='inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200'>
                        {r.kind === 'table' && r.icon === 'table' ? (
                          <Users className='h-5 w-5' aria-hidden='true' />
                        ) : (
                          <Crown className='h-5 w-5' aria-hidden='true' />
                        )}
                      </span>
                    )}
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate font-semibold'>
                        {r.title}
                      </span>
                      <span className='block truncate text-sm text-muted-foreground'>
                        {r.detail}
                      </span>
                    </span>
                    <span className='shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-sm font-bold tabular-nums text-amber-950'>
                      Bàn {pad2(r.kind === 'seat' ? r.seat.tableNo : r.tableNo)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
