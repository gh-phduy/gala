'use client';

import { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  CloudDownload,
  ScanText,
  UserPlus,
  LayoutGrid,
  Phone,
  Search,
  Store,
  Loader2,
  PhoneIncoming,
} from 'lucide-react';
import { usePermissionContext } from '@/contexts/permission-context';
import {
  useAdminGalaGuests,
  useFillGalaActaPhones,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import { toast } from 'sonner';
import type {
  GalaAdminGuest,
  GalaSeatTarget,
} from '@/types/admin/gala-check-in.type';
import { GalaChangeSeatDialog } from '@/components/sites/admin/gala-check-in/gala-change-seat-dialog';
import {
  formatGalaSeat,
  formatGalaTime,
  GalaGuestPhoto,
} from '@/components/sites/admin/gala-check-in/gala-guest-display';
import { GalaGuestVerifyDialog } from '@/components/sites/admin/gala-check-in/gala-guest-verify-dialog';
import { GalaAssignMemberDialog } from '@/components/sites/admin/gala-check-in/gala-assign-member-dialog';
import { GalaInvitationToggle } from '@/components/sites/admin/gala-check-in/gala-invitation-toggle';
import { GalaLiveFloorplanTab } from '@/components/sites/admin/gala-check-in/gala-live-floorplan-tab';
import {
  GalaManualLookupTab,
  type GalaGuestStatus,
} from '@/components/sites/admin/gala-check-in/gala-manual-lookup-tab';
import { GalaPhoneCheckIn } from '@/components/sites/admin/gala-check-in/gala-phone-check-in';
import { GalaSeatSyncDialog } from '@/components/sites/admin/gala-check-in/gala-seat-sync-dialog';
import { GalaLetterDialog } from '@/components/sites/admin/gala-check-in/gala-letter-dialog';
import { GalaStallsTab } from '@/components/sites/admin/gala-check-in/gala-stalls-tab';

const TABS = [
  { key: 'phone', label: 'Soát vé', icon: Phone },
  { key: 'lookup', label: 'Tìm khách', icon: Search },
  { key: 'floorplan', label: 'Sơ đồ bàn', icon: LayoutGrid },
  { key: 'stalls', label: 'Gian hàng', icon: Store },
] as const;

type ActiveTab = (typeof TABS)[number]['key'];

interface Selection {
  guest: GalaAdminGuest;
  /** Số đã nhập ở trạm soát vé; trống khi mở từ danh sách hoặc sơ đồ. */
  lookupPhone: string;
}

export default function GalaCheckInPage() {
  const { isSuperAdmin } = usePermissionContext();
  const pageRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('phone');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [lastConfirmed, setLastConfirmed] = useState<GalaAdminGuest | null>(
    null,
  );
  const [guestStatus, setGuestStatus] = useState<GalaGuestStatus>('all');
  // Super admin đang đổi chỗ cho khách này, và ghế vừa chọn trên sơ đồ.
  const [movingGuest, setMovingGuest] = useState<GalaAdminGuest | null>(null);
  const [seatTarget, setSeatTarget] = useState<GalaSeatTarget | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  // Thêm khách: từ ảnh thư mời hoặc điền tay.
  // Khách có mã VN chưa có SĐT: hỏi ACTA từng lượt 15 khách tới khi hết.
  const fillPhones = useFillGalaActaPhones();
  const fillAllPhones = async () => {
    let found = 0;
    let remaining = 0;
    // Khách đã hỏi mà ACTA không có số vẫn đứng đầu danh sách: lượt sau bỏ qua.
    let skip = 0;
    try {
      for (let round = 0; round < 40; round += 1) {
        const res = await fillPhones.mutateAsync({ skip });
        found += res.found;
        remaining = res.remaining;
        if (res.checked === 0) break;
        skip += res.checked - res.found;
      }
      toast.success(
        found > 0
          ? `Đã lấy được SĐT cho ${found} khách.${remaining ? ` Còn ${remaining} khách ACTA cũng chưa có số.` : ''}`
          : remaining
            ? `Không lấy thêm được số nào. ${remaining} khách có mã VN mà tài khoản ACTA chưa có số.`
            : 'Khách có mã VN đều đã có SĐT.',
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa lấy được SĐT. Vui lòng thử lại.',
      );
    }
  };
  // Ghế trống chọn "Khách ngoài ACTA": mở hộp thêm khách đặt sẵn ghế đó.
  const [outsideSeat, setOutsideSeat] = useState<{
    seatId: string;
    tableNo: number;
  } | null>(null);
  const [letterOpen, setLetterOpen] = useState<'letter' | 'manual' | null>(
    null,
  );
  // Ghế trống Super admin vừa chạm để thêm thành viên.
  const [assignTarget, setAssignTarget] = useState<Omit<
    GalaSeatTarget,
    'guest'
  > | null>(null);
  // Tăng sau mỗi khách để ô nhập số trống và được focus lại.
  const [turn, setTurn] = useState(0);

  const { data } = useAdminGalaGuests({ status: 'all' });
  const stats = data?.stats;
  const recent = (data?.guests ?? [])
    .filter((guest) => guest.checkedIn)
    .slice(0, 6);

  const selectGuest = (guest: GalaAdminGuest, lookupPhone = '') =>
    setSelection({ guest, lookupPhone });

  const stopMoving = () => {
    setMovingGuest(null);
    setSeatTarget(null);
  };

  const switchTab = (tab: ActiveTab) => {
    stopMoving();
    setActiveTab(tab);
    // Đang cuộn sâu thì mục mới phải hiện từ đầu. Admin cuộn trong body nên
    // window.scrollTo không có tác dụng.
    pageRef.current?.scrollIntoView({ block: 'start' });
  };

  const showPendingGuests = () => {
    setGuestStatus('pending');
    switchTab('lookup');
  };

  const closeDialog = () => {
    setSelection(null);
    setTurn((value) => value + 1);
  };

  return (
    <div
      ref={pageRef}
      className='mx-auto w-full max-w-6xl scroll-mt-24 space-y-4 pb-20 sm:space-y-5 sm:px-4 sm:pt-4'
    >
      {movingGuest ? (
        <div
          role='status'
          className='sticky top-0 z-20 flex items-center gap-3 rounded-2xl bg-sky-800 p-3.5 text-white shadow-lg sm:p-4'
        >
          <ArrowLeftRight
            className='hidden h-6 w-6 shrink-0 sm:block'
            aria-hidden='true'
          />
          <div className='min-w-0 flex-1'>
            <p className='text-lg font-bold leading-snug'>
              Đổi chỗ cho {movingGuest.fullName}
            </p>
            <p className='text-base leading-snug'>
              Đang ở {formatGalaSeat(movingGuest)}.{' '}
              <span className='lg:hidden'>Chọn bàn, rồi chọn ghế mới.</span>
              <span className='hidden lg:inline'>
                Chọn ghế trống để chuyển, hoặc ghế có khách để hoán đổi.
              </span>
            </p>
          </div>
          <button
            type='button'
            onClick={stopMoving}
            className='min-h-12 shrink-0 rounded-xl border border-white/70 px-5 text-base font-semibold hover:bg-white/15'
          >
            Thôi
          </button>
        </div>
      ) : (
        <>
          <header className='space-y-3 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:space-y-0'>
            <div>
              <h1 className='text-xl font-bold leading-tight text-foreground sm:text-3xl'>
                Đón khách Đại hội ACTA
              </h1>
              <p className='mt-0.5 hidden text-base text-muted-foreground sm:block'>
                Thứ Bảy 05/12/2026, Luxury Palace
              </p>
            </div>
            <ArrivalProgress
              present={stats?.checkedIn}
              total={stats?.registered}
              pending={stats?.pendingCheckIn}
              onShowPending={showPendingGuests}
            />
          </header>

          {/* top-0: app riêng không có thanh tiêu đề admin dính trên cùng. */}
          <div className='sticky top-0 z-20 bg-background/95 py-1 backdrop-blur'>
            <div
              role='group'
              aria-label='Chế độ làm việc'
              className='grid grid-cols-4 gap-1.5 rounded-2xl bg-muted p-1.5'
            >
              {TABS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type='button'
                  aria-pressed={activeTab === key}
                  onClick={() => switchTab(key)}
                  className={`inline-flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-sm font-semibold transition sm:min-h-12 sm:flex-row sm:gap-2 sm:text-base ${
                    activeTab === key
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-foreground hover:bg-background'
                  }`}
                >
                  <Icon className='h-5 w-5 shrink-0' aria-hidden='true' />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {activeTab === 'phone' && (
        <>
          <GalaPhoneCheckIn
            key={turn}
            lastConfirmed={lastConfirmed}
            onSelectGuest={selectGuest}
            onOpenLookup={() => {
              setGuestStatus('all');
              switchTab('lookup');
            }}
          />
          {recent.length > 0 && (
            <section aria-labelledby='gala-recent-title'>
              <h2 id='gala-recent-title' className='mb-3 text-lg font-bold'>
                Vừa đón gần đây
              </h2>
              <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                {recent.map((guest) => (
                  <button
                    key={guest.seatId}
                    type='button'
                    onClick={() => selectGuest(guest)}
                    className='flex items-center gap-3 rounded-xl border border-emerald-500/50 bg-emerald-50 p-3 text-left hover:bg-emerald-100 dark:bg-emerald-950 dark:hover:bg-emerald-900'
                  >
                    <GalaGuestPhoto
                      guest={guest}
                      className='h-14 w-11 rounded-lg'
                    />
                    <span className='min-w-0'>
                      <span className='block truncate text-base font-semibold text-foreground'>
                        {guest.fullName}
                      </span>
                      <span className='block text-sm text-muted-foreground'>
                        {formatGalaSeat(guest)}, lúc{' '}
                        {formatGalaTime(guest.checkedInAt)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {activeTab === 'lookup' && (
        <GalaManualLookupTab
          status={guestStatus}
          onStatusChange={setGuestStatus}
          onSelectGuest={(guest) => selectGuest(guest)}
        />
      )}

      {activeTab === 'floorplan' && isSuperAdmin && !movingGuest && (
        <div className='flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-stretch'>
          <button
            type='button'
            onClick={() => setSyncOpen(true)}
            className='inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-5 text-base font-semibold hover:bg-muted sm:w-auto'
          >
            <CloudDownload className='h-5 w-5 shrink-0' aria-hidden='true' />
            Lấy chỗ ngồi từ web Đại hội
          </button>
          <button
            type='button'
            onClick={() => setLetterOpen('letter')}
            className='inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-5 text-base font-semibold text-amber-950 hover:bg-amber-100 sm:w-auto dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950'
          >
            <ScanText className='h-5 w-5 shrink-0' aria-hidden='true' />
            Nhập khách từ thư mời
          </button>
          <button
            type='button'
            onClick={() => setLetterOpen('manual')}
            className='inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-5 text-base font-semibold hover:bg-muted sm:w-auto'
          >
            <UserPlus className='h-5 w-5 shrink-0' aria-hidden='true' />
            Thêm khách bằng tay
          </button>
          <button
            type='button'
            onClick={() => void fillAllPhones()}
            disabled={fillPhones.isPending}
            className='inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-5 text-base font-semibold hover:bg-muted disabled:opacity-60 sm:w-auto'
          >
            {fillPhones.isPending ? (
              <Loader2
                className='h-5 w-5 shrink-0 animate-spin'
                aria-hidden='true'
              />
            ) : (
              <PhoneIncoming className='h-5 w-5 shrink-0' aria-hidden='true' />
            )}
            {fillPhones.isPending ? 'Đang lấy SĐT…' : 'Lấy SĐT từ ACTA'}
          </button>
          <GalaInvitationToggle />
        </div>
      )}

      {activeTab === 'stalls' && <GalaStallsTab canManage={isSuperAdmin} />}

      {activeTab === 'floorplan' && (
        <GalaLiveFloorplanTab
          onSelectGuest={(guest) => selectGuest(guest)}
          movingGuest={movingGuest}
          onPickTarget={setSeatTarget}
          onAssignSeat={isSuperAdmin ? setAssignTarget : undefined}
        />
      )}

      {selection && (
        <GalaGuestVerifyDialog
          key={selection.guest.seatId}
          guest={selection.guest}
          lookupPhone={selection.lookupPhone}
          onClose={closeDialog}
          onConfirmed={(guest) => {
            setLastConfirmed(guest);
            switchTab('phone');
            closeDialog();
          }}
          canManageSeat={isSuperAdmin}
          onChangeSeat={(guest) => {
            closeDialog();
            switchTab('floorplan');
            setMovingGuest(guest);
          }}
        />
      )}

      {syncOpen && <GalaSeatSyncDialog onClose={() => setSyncOpen(false)} />}

      {outsideSeat && (
        <GalaLetterDialog
          key={outsideSeat.seatId}
          mode='manual'
          initialSeat={outsideSeat}
          onClose={() => setOutsideSeat(null)}
          onSaved={(guest) => selectGuest(guest)}
        />
      )}

      {letterOpen && (
        <GalaLetterDialog
          mode={letterOpen}
          onClose={() => setLetterOpen(null)}
          onSaved={(guest) => selectGuest(guest)}
        />
      )}

      {assignTarget && (
        <GalaAssignMemberDialog
          key={assignTarget.seatId}
          target={assignTarget}
          onClose={() => setAssignTarget(null)}
          onAssigned={() => setAssignTarget(null)}
          onOutsideGuest={() => {
            setOutsideSeat({
              seatId: assignTarget.seatId,
              tableNo: assignTarget.tableNo,
            });
            setAssignTarget(null);
          }}
        />
      )}

      {movingGuest && seatTarget && (
        <GalaChangeSeatDialog
          key={seatTarget.seatId}
          guest={movingGuest}
          target={seatTarget}
          onClose={() => setSeatTarget(null)}
          onChanged={() => {
            // Lời mời "vào Bàn…" của khách vừa đón có thể đang chỉ ghế cũ.
            setLastConfirmed(null);
            stopMoving();
          }}
        />
      )}
    </div>
  );
}

/** Một thanh tiến độ thay cho ba con số rời, nhìn là biết đã đón tới đâu. */
function ArrivalProgress({
  present,
  total,
  pending,
  onShowPending,
}: {
  present?: number;
  total?: number;
  pending?: number;
  onShowPending: () => void;
}) {
  const percent = total ? Math.round(((present ?? 0) / total) * 100) : 0;
  return (
    <div className='rounded-2xl border border-border bg-card px-4 py-3 lg:w-[400px]'>
      <div className='flex items-center justify-between gap-3'>
        <p className='text-base'>
          <strong className='text-2xl tabular-nums text-emerald-700 dark:text-emerald-300'>
            {present ?? '–'}
          </strong>
          <span className='tabular-nums'>/{total ?? '–'}</span> khách đã đến
        </p>
        <button
          type='button'
          onClick={onShowPending}
          className='-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm font-bold text-amber-800 hover:bg-muted dark:text-amber-300'
        >
          {pending ?? '–'} chưa đến
          <ChevronRight className='h-4 w-4' aria-hidden='true' />
        </button>
      </div>
      <div
        role='progressbar'
        aria-label='Tỉ lệ khách đã đến'
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className='mt-1 h-2.5 overflow-hidden rounded-full bg-amber-200 dark:bg-amber-950'
      >
        <div
          className='h-full rounded-full bg-emerald-600 transition-[width] duration-500'
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
