'use client';

import { useState } from 'react';
import { Crown, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useAdminGalaFloorplan,
  useAdminGalaTableReps,
  useLoadGalaGuest,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import { useIsMobile } from '@/hooks/use-mobile';
import type {
  GalaAdminGuest,
  GalaPublicLayoutSeat,
  GalaPublicLayoutTable,
  GalaSeatTarget,
} from '@/types/admin/gala-check-in.type';
import { GalaFilterButtons } from './gala-filter-buttons';
import { galaTableGridCell } from '@/lib/gala-venue';
import { GalaTableRepDialog } from './gala-table-rep-dialog';
import { GalaClearTableDialog } from './gala-clear-table-dialog';
import { GalaTableSheet } from './gala-table-sheet';
import { GalaFloorplanSearch } from './gala-floorplan-search';

interface GalaLiveFloorplanTabProps {
  onSelectGuest: (guest: GalaAdminGuest) => void;
  /** Khách Super admin đang đổi chỗ; có giá trị thì chạm ghế là chọn chỗ mới. */
  movingGuest: GalaAdminGuest | null;
  onPickTarget: (target: GalaSeatTarget) => void;
  /** Chỉ Super admin: chạm ghế trống để thêm thành viên vào. */
  onAssignSeat?: (target: Omit<GalaSeatTarget, 'guest'>) => void;
}

type TableFilter = 'all' | 'pending' | 'free' | 'no-rep';

function countSeats(table: GalaPublicLayoutTable) {
  const taken = table.seats.filter((seat) => seat.registered);
  const present = taken.filter((seat) => seat.checkedIn).length;
  // Ghế giữ cho người đại diện chưa có khách: không tính là ghế trống.
  const held = table.seats.filter(
    (seat) => !seat.registered && seat.heldFor,
  ).length;
  return {
    taken: taken.length,
    present,
    pending: taken.length - present,
    held,
    free: table.seats.length - taken.length - held,
  };
}

/** Màu theo trạng thái, dùng chung cho sơ đồ, chấm nhỏ và chú thích. */
function seatTone(seat: GalaPublicLayoutSeat): string {
  if (!seat.registered)
    return seat.heldFor
      ? 'bg-violet-500'
      : 'border border-muted-foreground/50 bg-background';
  return seat.checkedIn ? 'bg-emerald-600' : 'bg-amber-300';
}

export function GalaLiveFloorplanTab({
  onSelectGuest,
  movingGuest,
  onPickTarget,
  onAssignSeat,
}: GalaLiveFloorplanTabProps) {
  // Tablet còn thanh menu bên trái nên ô ghế quá hẹp để chạm: dùng thẻ bàn luôn.
  const isMobile = useIsMobile(1024);
  const { data, isLoading, isError, isFetching, refetch } =
    useAdminGalaFloorplan();
  const loadGuest = useLoadGalaGuest();
  const [filter, setFilter] = useState<TableFilter>('all');
  // Trên điện thoại: chạm bàn rồi mới chọn ghế trong danh sách.
  const [openTableNo, setOpenTableNo] = useState<number | null>(null);
  // Đại diện bàn: chỉ Super admin sửa (cùng quyền thêm người vào ghế).
  const canEditReps = Boolean(onAssignSeat);
  const repsQuery = useAdminGalaTableReps();
  const [repTableNo, setRepTableNo] = useState<number | null>(null);
  // Bàn đang hỏi xác nhận "Xóa hết khách".
  const [clearTableNo, setClearTableNo] = useState<number | null>(null);
  // Bàn vừa chọn từ ô tìm: cuộn tới và nháy viền vài giây.
  const [flashTableNo, setFlashTableNo] = useState<number | null>(null);
  const goToTable = (tableNo: number) => {
    setFilter('all');
    if (isMobile) {
      setOpenTableNo(tableNo);
      return;
    }
    setFlashTableNo(tableNo);
    window.setTimeout(() => {
      document
        .getElementById(`gala-table-card-${tableNo}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
    window.setTimeout(
      () => setFlashTableNo((cur) => (cur === tableNo ? null : cur)),
      3000,
    );
  };
  const adminRepOf = (tableNo: number) =>
    repsQuery.data?.reps.find((rep) => rep.tableNo === tableNo) ?? null;

  const handleSeatClick = async (seat: GalaPublicLayoutSeat) => {
    if (loadGuest.isPending) return;
    const target = { seatId: seat.id, tableNo: seat.tableNo, seatNo: seat.no };
    if (!seat.registered) {
      if (movingGuest) {
        setOpenTableNo(null);
        onPickTarget({ ...target, guest: null });
      } else if (onAssignSeat) {
        setOpenTableNo(null);
        onAssignSeat(target);
      }
      return;
    }
    try {
      const res = await loadGuest.mutateAsync(seat.id);
      setOpenTableNo(null);
      if (movingGuest) onPickTarget({ ...target, guest: res.guest });
      else onSelectGuest(res.guest);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Không tải được thông tin ghế.';
      toast.error(msg);
    }
  };

  const tables = data?.tables ?? [];
  if (tables.length === 0) {
    return (
      <div className='rounded-2xl border border-border bg-card p-8 text-center text-base text-muted-foreground'>
        {isLoading ? (
          'Đang tải sơ đồ bàn tiệc…'
        ) : (
          <>
            <p>
              {isError ? 'Chưa tải được sơ đồ bàn.' : 'Sơ đồ chưa có bàn nào.'}
            </p>
            <button
              type='button'
              onClick={() => void refetch()}
              className='mt-4 min-h-12 rounded-xl border border-border px-6 font-semibold text-foreground hover:bg-muted'
            >
              Tải lại
            </button>
          </>
        )}
      </div>
    );
  }

  const filters = [
    { key: 'all', label: 'Tất cả', test: () => true },
    {
      key: 'pending',
      label: 'Chờ khách',
      test: (table: GalaPublicLayoutTable) => countSeats(table).pending > 0,
    },
    {
      key: 'free',
      label: 'Còn ghế',
      test: (table: GalaPublicLayoutTable) => countSeats(table).free > 0,
    },
    {
      key: 'no-rep',
      label: 'Chưa có đại diện',
      test: (table: GalaPublicLayoutTable) => !table.rep,
    },
  ] as const;
  const repTable = tables.find((table) => table.no === repTableNo) ?? null;
  const visibleTables = tables.filter(
    filters.find((item) => item.key === filter)?.test ?? (() => true),
  );
  const openIndex = tables.findIndex((table) => table.no === openTableNo);

  return (
    <div className='space-y-3 sm:space-y-4 md:rounded-2xl md:border md:border-border md:bg-card md:p-6'>
      <GalaFloorplanSearch
        tables={tables}
        onPickSeat={(seat) => void handleSeatClick(seat)}
        onPickTable={goToTable}
      />

      <GalaFilterButtons<TableFilter>
        label='Lọc bàn'
        value={filter}
        onChange={setFilter}
        options={filters.map(({ key, label, test }) => ({
          key,
          label,
          count: tables.filter(test).length,
        }))}
      />

      <div className='flex items-center justify-between gap-2'>
        <ul className='flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium'>
          {[
            {
              label: 'Trống',
              tone: 'border border-muted-foreground/50 bg-background',
            },
            { label: 'Chưa đến', tone: 'bg-amber-300' },
            { label: 'Đã có mặt', tone: 'bg-emerald-600' },
            { label: 'Đang giữ', tone: 'bg-violet-500' },
          ].map((item) => (
            <li key={item.label} className='inline-flex items-center gap-1.5'>
              <span className={`h-3.5 w-3.5 rounded-full ${item.tone}`} />
              {item.label}
            </li>
          ))}
          <li className='inline-flex items-center gap-1.5'>
            <RepMark className='static' />
            Đại diện bàn
          </li>
        </ul>
        <button
          type='button'
          onClick={() => void refetch()}
          aria-label='Làm mới sơ đồ'
          title='Làm mới sơ đồ'
          className='inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted'
        >
          <RefreshCw
            className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`}
            aria-hidden='true'
          />
        </button>
      </div>

      <p className='mx-auto max-w-md rounded-b-[32px] rounded-t-lg bg-amber-300 py-2 text-center text-base font-bold text-amber-950 sm:py-3'>
        Sân khấu
      </p>

      {visibleTables.length === 0 && (
        <p className='py-6 text-center text-base text-muted-foreground'>
          Không có bàn nào phù hợp.
        </p>
      )}

      {isMobile ? (
        <div className='grid grid-cols-3 gap-2 sm:grid-cols-4'>
          {visibleTables.map((table) => {
            const { taken, present, free } = countSeats(table);
            const hasMovingGuest = table.no === movingGuest?.tableNo;
            const summary = movingGuest
              ? free > 0
                ? `Còn ${free} ghế`
                : 'Đã đầy'
              : taken > 0
                ? `${present}/${taken} đã đến`
                : 'Bàn trống';
            return (
              <button
                key={table.no}
                type='button'
                data-table={table.no}
                onClick={() => setOpenTableNo(table.no)}
                aria-label={`Bàn ${table.no}, ${summary}. Chạm để xem ghế`}
                className={`flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1 py-2.5 transition active:scale-[0.97] ${
                  hasMovingGuest
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950'
                    : taken > 0 && present === taken
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950'
                      : 'border-border bg-background'
                }`}
              >
                <span className='inline-flex items-center gap-1 text-2xl font-bold leading-none tabular-nums'>
                  {String(table.no).padStart(2, '0')}
                  {table.rep && (
                    <Crown
                      className='h-4 w-4 text-violet-700 dark:text-violet-300'
                      aria-label='Đã có đại diện'
                    />
                  )}
                </span>
                <span className='grid grid-cols-5 gap-1' aria-hidden='true'>
                  {table.seats.map((seat) => (
                    <span
                      key={seat.id}
                      className={`h-2.5 w-2.5 rounded-full ${seatTone(seat)}`}
                    />
                  ))}
                </span>
                <span className='text-sm font-medium leading-tight text-foreground'>
                  {summary}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        // Xếp thẻ bàn giống mặt bằng sảnh: 6 dãy, lối đi giữa dãy 3 và 4, dãy 2
        // và 5 lùi nửa bàn. Mỗi bàn chiếm 2 nửa hàng nên dãy lùi lệch nửa thẻ.
        <div
          className='grid gap-x-2.5 gap-y-1.5'
          style={{
            gridTemplateColumns:
              'repeat(3, minmax(0, 1fr)) 28px repeat(3, minmax(0, 1fr))',
          }}
        >
          <span
            aria-hidden='true'
            className='flex items-start justify-center rounded-full bg-muted/50 pt-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground [writing-mode:vertical-rl]'
            style={{
              gridColumn: 4,
              // Hết hàng bàn cuối: hàng cuối (nửa hàng) + 2 nửa hàng của thẻ.
              gridRow: `1 / span ${Math.max(
                2,
                ...tables.map((t) => {
                  const c = galaTableGridCell(t.no);
                  return c.row * 2 + (c.staggered ? 3 : 2);
                }),
              )}`,
            }}
          >
            Lối đi
          </span>
          {visibleTables.map((table) => {
            const { taken, present } = countSeats(table);
            const cell = galaTableGridCell(table.no);
            return (
              <div
                key={table.no}
                id={`gala-table-card-${table.no}`}
                className={`rounded-xl border bg-background p-2.5 transition ${
                  flashTableNo === table.no
                    ? 'border-amber-400 ring-4 ring-amber-400/60'
                    : 'border-border'
                }`}
                style={{
                  gridColumn: cell.col < 3 ? cell.col + 1 : cell.col + 2,
                  gridRow: `${cell.row * 2 + (cell.staggered ? 2 : 1)} / span 2`,
                }}
              >
                <div className='mb-2.5 flex items-center justify-between text-sm'>
                  <span className='font-bold'>
                    Bàn {String(table.no).padStart(2, '0')}
                  </span>
                  <span className='flex items-center gap-1'>
                    <span
                      className='tabular-nums text-muted-foreground'
                      title='Đã có mặt / đã đăng ký'
                    >
                      {present}/{taken}
                    </span>
                    {canEditReps && taken > 0 && !movingGuest && (
                      <button
                        type='button'
                        onClick={() => setClearTableNo(table.no)}
                        title={`Xóa hết khách của bàn ${table.no}`}
                        aria-label={`Xóa hết khách của bàn ${table.no}`}
                        className='inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950 dark:hover:text-red-300'
                      >
                        <Trash2 className='h-4 w-4' aria-hidden='true' />
                      </button>
                    )}
                  </span>
                </div>
                <TableRepButton
                  table={table}
                  otherTables={otherRepTables(tables, table)}
                  canEdit={canEditReps}
                  onEdit={() => setRepTableNo(table.no)}
                />
                <div className='grid grid-cols-5 gap-1'>
                  {table.seats.map((seat) => {
                    const isPresent = seat.registered && seat.checkedIn;
                    const isMovingSeat = seat.id === movingGuest?.seatId;
                    const isRepSeat = seat.id === table.rep?.seatId;
                    const isHeld = !seat.registered && Boolean(seat.heldFor);
                    const label = !seat.registered
                      ? `Bàn ${table.no}, ghế ${seat.no}: ${
                          isHeld ? `giữ cho ${seat.heldFor}` : 'trống'
                        }${
                          onAssignSeat && !movingGuest
                            ? '. Bấm để thêm thành viên'
                            : ''
                        }`
                      : `Bàn ${table.no}, ghế ${seat.no}: ${seat.name}${
                          isRepSeat ? ' (đại diện bàn)' : ''
                        }, ${isPresent ? 'đã có mặt' : 'chưa đến'}`;
                    return (
                      <button
                        key={seat.id}
                        type='button'
                        disabled={
                          isMovingSeat ||
                          (!seat.registered && !movingGuest && !onAssignSeat)
                        }
                        onClick={() => void handleSeatClick(seat)}
                        title={label}
                        aria-label={label}
                        data-seat={seat.id}
                        className={`relative flex h-10 items-center justify-center rounded-md text-sm font-semibold transition ${
                          isPresent
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : seat.registered
                              ? 'bg-amber-300 text-amber-950 hover:bg-amber-400'
                              : isHeld && !movingGuest
                                ? 'bg-violet-100 text-violet-900 ring-1 ring-violet-400 hover:bg-violet-200 dark:bg-violet-950 dark:text-violet-100'
                                : movingGuest
                                  ? 'border-2 border-dashed border-sky-600 bg-sky-50 text-sky-900 hover:bg-sky-200 dark:bg-sky-950 dark:text-sky-100 dark:hover:bg-sky-900'
                                  : onAssignSeat
                                    ? 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900 dark:hover:bg-emerald-950 dark:hover:text-emerald-100'
                                    : 'border border-border text-muted-foreground'
                        }${isMovingSeat ? ' ring-4 ring-sky-600' : ''}`}
                      >
                        {seat.no}
                        {isRepSeat && <RepMark />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isMobile && openIndex >= 0 && (
        <GalaTableSheet
          table={tables[openIndex]}
          counts={countSeats(tables[openIndex])}
          movingGuest={movingGuest}
          canAssign={Boolean(onAssignSeat)}
          canEditRep={canEditReps}
          onEditRep={() => setRepTableNo(tables[openIndex].no)}
          onClearTable={
            canEditReps && !movingGuest
              ? () => setClearTableNo(tables[openIndex].no)
              : undefined
          }
          loadingSeatId={loadGuest.isPending ? loadGuest.variables : undefined}
          onPickSeat={(seat) => void handleSeatClick(seat)}
          onPrevious={
            openIndex > 0
              ? () => setOpenTableNo(tables[openIndex - 1].no)
              : undefined
          }
          onNext={
            openIndex < tables.length - 1
              ? () => setOpenTableNo(tables[openIndex + 1].no)
              : undefined
          }
          onClose={() => setOpenTableNo(null)}
        />
      )}

      {clearTableNo !== null &&
        tables.some((table) => table.no === clearTableNo) && (
          <GalaClearTableDialog
            key={clearTableNo}
            table={tables.find((table) => table.no === clearTableNo)!}
            onClose={() => setClearTableNo(null)}
          />
        )}

      {repTable && (
        <GalaTableRepDialog
          key={`${repTable.no}-${repsQuery.isSuccess}`}
          table={repTable}
          tables={tables}
          rep={adminRepOf(repTable.no)}
          allReps={repsQuery.data?.reps ?? []}
          onClose={() => setRepTableNo(null)}
        />
      )}
    </div>
  );
}

/** Dấu vương miện nhỏ ở góc ghế của người đại diện bàn. */
export function RepMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden='true'
      className={`absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-violet-700 text-white ring-2 ring-background ${className}`}
    >
      <Crown className='h-2.5 w-2.5' />
    </span>
  );
}

/** Dòng đại diện trong thẻ bàn: bấm để điền hoặc sửa. */
/** Các bàn khác có cùng người đại diện (theo mã VN, không có mã thì theo tên). */
function otherRepTables(
  tables: GalaPublicLayoutTable[],
  table: GalaPublicLayoutTable,
): number[] {
  const rep = table.rep;
  if (!rep) return [];
  const key = (r: NonNullable<GalaPublicLayoutTable['rep']>) =>
    r.actaCode
      ? `c:${r.actaCode.toUpperCase()}`
      : `n:${r.name.trim().toLowerCase()}`;
  return tables
    .filter((t) => t.no !== table.no && t.rep && key(t.rep) === key(rep))
    .map((t) => t.no);
}

function TableRepButton({
  table,
  otherTables,
  canEdit,
  onEdit,
}: {
  table: GalaPublicLayoutTable;
  otherTables: number[];
  canEdit: boolean;
  onEdit: () => void;
}) {
  const rep = table.rep;
  if (!rep && !canEdit) return null;
  const detail = rep
    ? [
        rep.label,
        otherTables.length ? `Đại diện ${otherTables.length + 1} bàn` : '',
        rep.jobTitle,
        rep.company,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return (
    <button
      type='button'
      disabled={!canEdit}
      onClick={onEdit}
      title={
        rep
          ? [rep.name, rep.label, 'Bấm để sửa'].filter(Boolean).join(' · ')
          : 'Thêm đại diện bàn'
      }
      className={`mb-2.5 flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
        rep
          ? 'bg-violet-50 text-violet-950 enabled:hover:bg-violet-100 dark:bg-violet-950 dark:text-violet-50 dark:enabled:hover:bg-violet-900'
          : 'border border-dashed border-muted-foreground/50 text-muted-foreground enabled:hover:border-violet-600 enabled:hover:text-violet-800 dark:enabled:hover:text-violet-200'
      }`}
    >
      {rep ? (
        <Crown
          className='h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300'
          aria-hidden='true'
        />
      ) : (
        <Plus className='h-4 w-4 shrink-0' aria-hidden='true' />
      )}
      <span className='min-w-0 flex-1'>
        {rep ? (
          <>
            <span className='block truncate font-semibold'>{rep.name}</span>
            {detail && (
              <span className='block truncate text-xs opacity-75'>
                {detail}
              </span>
            )}
          </>
        ) : (
          'Thêm đại diện bàn'
        )}
      </span>
    </button>
  );
}
