'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Globe,
  Lock,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useBookGalaGuestSeat,
  useConfirmGalaSeat,
  useRegisterGalaStall,
} from '@/hooks/khach/use-gala-event';
import { GALA_DEFAULT_SLUG } from '@/lib/khach/api';
import { loginHref as memberLoginHref } from '@/lib/khach/member-session';
import type {
  GalaCurrentGuest,
  GalaInvitationView,
  GalaLayoutResponse,
  GalaLayoutSeat,
  GalaLayoutStall,
  GalaLayoutTable,
} from '@/types/gala-event.type';
import {
  EMPTY_GUEST_DRAFT,
  GalaGuestBookingForm,
  type GalaGuestDraft,
} from './gala-guest-booking-form';
import {
  GALA_FIXTURES,
  GALA_PLAN,
  GALA_PLAN_HALL,
  GALA_STALL_WALL,
  galaFixtureShown,
  galaFixtureTip,
  galaPlace,
  galaPlanRatio,
  galaStallBox,
  galaStallPlaceLabel,
  galaTableBox,
} from '@/lib/gala-venue';
import { GalaDivider } from './gala-ornaments';
import { GalaStallRegistrationForm } from './gala-stall-registration-form';
import { useGalaScrollLock } from './use-gala-scroll-lock';

interface GalaSeatingSectionProps {
  layout: GalaLayoutResponse;
  /** Thiệp khách ngoài ACTA đã giữ trên máy này. */
  guestInvitations: GalaInvitationView[];
  onForgetGuestInvitation: (invitationSlug: string) => void;
  initialSeatId?: string | null;
  onOpenMyInvitation: (invitation: GalaInvitationView) => void;
}

const ZOOM_STEPS = [1, 1.4, 1.9, 2.5, 3.2] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normText(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function initials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function rimGradient(seats: GalaLayoutSeat[]): string {
  const step = 360 / (seats.length || 10);
  return seats
    .map((seat, i) => {
      const a = (i * step).toFixed(1);
      const b = ((i + 1) * step).toFixed(1);
      let color = '#f7e6bd';
      if (seat.registered && seat.checkedIn) color = '#15803d';
      else if (seat.registered) color = '#dfa32b';
      return `${color} ${a}deg ${b}deg`;
    })
    .join(', ');
}

function seatStateClass(
  seat: GalaLayoutSeat,
  mySeatIds: ReadonlySet<string>,
): string {
  const isMine = mySeatIds.has(seat.id);
  if (!isMine && !seat.registered) return '';
  return ` is-taken${seat.checkedIn ? ' is-checked-in' : ''}${isMine ? ' is-mine' : ''}`;
}

function normalizeWebsite(url: string): string {
  const u = String(url || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export function GalaSeatingSection({
  layout,
  guestInvitations,
  onForgetGuestInvitation,
  initialSeatId,
  onOpenMyInvitation,
}: GalaSeatingSectionProps) {
  const [zoomIdx, setZoomIdx] = useState(0);
  // Mặc định chỉ xem hội trường; mở ra để thấy cả sảnh đón, WC, thang máy, foyer.
  const [wholeVenue, setWholeVenue] = useState(false);
  const planFrame = wholeVenue ? GALA_PLAN : GALA_PLAN_HALL;
  const floorRef = useRef<HTMLDivElement | null>(null);
  const [viewFilter, setViewFilter] = useState<
    'all' | 'free-seats' | 'free-stalls'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTableNo, setActiveTableNo] = useState<number | null>(null);
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null);
  const [activeStallId, setActiveStallId] = useState<string | null>(null);
  const [lightboxImgs, setLightboxImgs] = useState<string[] | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState(0);

  const confirmSeatMutation = useConfirmGalaSeat(
    layout.event.slug || GALA_DEFAULT_SLUG,
  );

  const bookGuestMutation = useBookGalaGuestSeat(
    layout.event.slug || GALA_DEFAULT_SLUG,
  );
  const registerStallMutation = useRegisterGalaStall(
    layout.event.slug || GALA_DEFAULT_SLUG,
  );
  // Giữ ở đây để khách đổi sang ghế khác không phải điền lại.
  const [guestDraft, setGuestDraft] =
    useState<GalaGuestDraft>(EMPTY_GUEST_DRAFT);
  const [isGuestFormOpen, setIsGuestFormOpen] = useState(false);
  // Ghế đang mở biểu mẫu, để nhận ra khi người khác giữ mất ghế này.
  const [guestFormSeatId, setGuestFormSeatId] = useState<string | null>(null);

  const myInvitations = useMemo(
    () => [
      ...(layout.myInvitation ? [layout.myInvitation] : []),
      ...guestInvitations,
    ],
    [layout.myInvitation, guestInvitations],
  );
  const mySeatIds = useMemo(
    () =>
      new Set(myInvitations.flatMap((inv) => (inv.seat ? [inv.seat.id] : []))),
    [myInvitations],
  );
  const zoom = ZOOM_STEPS[zoomIdx] ?? 1;

  // Giữ giữa sơ đồ (sân khấu) trong khung nhìn mỗi khi đổi mức thu phóng.
  const planRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const plan = planRef.current;
    if (plan) plan.scrollLeft = (plan.scrollWidth - plan.clientWidth) / 2;
  }, [zoom]);

  // Auto-open ?seat=TXX-SYY when returning from /dang-nhap. Chỉ mở một lần: sơ đồ tự
  // làm mới 15 giây/lần, không được bật lại hộp thoại khách đã đóng.
  const openedSeatRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialSeatId || openedSeatRef.current === initialSeatId) return;
    const normalized = initialSeatId.trim().toUpperCase();
    const exists = layout.tables.some((t) =>
      t.seats.some((s) => s.id === normalized),
    );
    if (exists) {
      openedSeatRef.current = initialSeatId;
      setActiveSeatId(normalized);
    }
  }, [initialSeatId, layout.tables]);

  // Escape key closes modal/lightbox
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxImgs) {
        setLightboxImgs(null);
      } else if (activeSeatId) {
        setActiveSeatId(null);
      } else if (activeTableNo !== null) {
        setActiveTableNo(null);
      } else if (activeStallId) {
        setActiveStallId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImgs, activeSeatId, activeTableNo, activeStallId]);

  // Gian có mã trên bản vẽ được đặt đúng chỗ; mã lạ xếp riêng dưới sơ đồ.
  const { placedStalls, unplacedStalls } = useMemo(() => {
    const placed: Array<{
      stall: GalaLayoutStall;
      box: NonNullable<ReturnType<typeof galaStallBox>>['box'];
      zone: NonNullable<ReturnType<typeof galaStallBox>>['zone'];
    }> = [];
    const unplaced: GalaLayoutStall[] = [];
    for (const stall of layout.stalls) {
      const spot = galaStallBox(stall);
      if (spot) placed.push({ stall, ...spot });
      else unplaced.push(stall);
    }
    return { placedStalls: placed, unplacedStalls: unplaced };
  }, [layout.stalls]);
  const lobbyStalls = useMemo(
    () =>
      placedStalls
        .filter(({ zone }) => zone === 'lobby')
        .map(({ stall }) => stall),
    [placedStalls],
  );

  const searchResults = useMemo(() => {
    const q = normText(searchQuery);
    if (q.length < 2) return [];
    const results: Array<
      | { kind: 'seat'; tableNo: number; seat: GalaLayoutSeat }
      | { kind: 'stall'; stall: GalaLayoutStall }
    > = [];
    for (const table of layout.tables) {
      for (const seat of table.seats) {
        if (!seat.registered) continue;
        const hay = normText(
          `${seat.name} ${seat.actaCode} ${seat.company} ${seat.province} ban ${table.no}`,
        );
        if (hay.includes(q))
          results.push({ kind: 'seat', tableNo: table.no, seat });
      }
    }
    for (const stall of layout.stalls) {
      if (!stall.registered) continue;
      const hay = normText(
        `${stall.code} ${stall.company} ${stall.contactName}`,
      );
      if (hay.includes(q)) results.push({ kind: 'stall', stall });
    }
    return results.slice(0, 12);
  }, [searchQuery, layout.tables, layout.stalls]);

  const activeTable: GalaLayoutTable | null = useMemo(
    () =>
      activeTableNo !== null
        ? (layout.tables.find((t) => t.no === activeTableNo) ?? null)
        : null,
    [activeTableNo, layout.tables],
  );

  const activeSeatEntry = useMemo(() => {
    if (!activeSeatId) return null;
    for (const table of layout.tables) {
      const seat = table.seats.find((s) => s.id === activeSeatId);
      if (seat) return { table, seat };
    }
    return null;
  }, [activeSeatId, layout.tables]);

  const activeStall = useMemo(
    () =>
      activeStallId
        ? (layout.stalls.find((s) => s.id === activeStallId) ?? null)
        : null,
    [activeStallId, layout.stalls],
  );

  // Máy chủ cũ chưa có cờ này thì coi như đang bật.
  const letterOn = layout.event.invitationEnabled !== false;

  const handleConfirmOneTap = async (seat: GalaLayoutSeat) => {
    try {
      const invitation = await confirmSeatMutation.mutateAsync({
        seatId: seat.id,
      });
      setActiveSeatId(null);
      setActiveTableNo(null);
      if (letterOn) {
        toast.success(
          `Đã chốt Bàn ${pad2(seat.tableNo)} · Ghế ${seat.no}! Đang mở thiệp mời…`,
        );
        onOpenMyInvitation(invitation);
      } else {
        toast.success(
          `Đã giữ chỗ Bàn ${pad2(seat.tableNo)} · Ghế ${seat.no}. Hẹn gặp Quý vị tại Đại hội!`,
        );
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Không thể xác nhận ghế lúc này. Vui lòng thử lại.';
      toast.error(message);
    }
  };

  const openGuestForm = (seatId: string) => {
    bookGuestMutation.reset();
    setGuestFormSeatId(seatId);
    setIsGuestFormOpen(true);
  };

  const handleGuestBooking = async (seat: GalaLayoutSeat): Promise<boolean> => {
    const { photo, ...fields } = guestDraft;
    if (!photo) return false;
    setGuestFormSeatId(seat.id);
    try {
      const invitation = await bookGuestMutation.mutateAsync({
        seatId: seat.id,
        ...fields,
        photo,
      });
      setGuestDraft(EMPTY_GUEST_DRAFT);
      setIsGuestFormOpen(false);
      setGuestFormSeatId(null);
      setActiveSeatId(null);
      setActiveTableNo(null);
      if (letterOn) {
        toast.success(
          `Đã giữ Bàn ${pad2(seat.tableNo)} · Ghế ${seat.no}. Quý vị nhớ lưu thiệp về máy.`,
        );
        onOpenMyInvitation(invitation);
      } else {
        toast.success(
          `Đã giữ chỗ Bàn ${pad2(seat.tableNo)} · Ghế ${seat.no}. Hẹn gặp Quý vị tại Đại hội!`,
        );
      }
      return true;
    } catch {
      // Biểu mẫu hiện lỗi từ bookGuestMutation.error.
      return false;
    }
  };

  const renderStall = (
    stall: GalaLayoutStall,
    style?: CSSProperties,
    facing?: string,
  ) => {
    const dim =
      viewFilter === 'free-seats' ||
      (viewFilter === 'free-stalls' && stall.registered);
    const highlight = viewFilter === 'free-stalls' && !stall.registered;
    const label = stall.registered
      ? `Gian ${stall.code}: ${stall.company}`
      : `Gian ${stall.code} (còn trống)`;
    const tip = stall.registered
      ? `Gian ${stall.code} · ${stall.company}`
      : `Gian ${stall.code} · Còn trống, bấm để đăng ký`;
    return (
      <button
        key={stall.id}
        type='button'
        className={`st-stall-btn${facing ? ` is-bar-${facing}` : ''}${stall.registered ? ' is-taken' : ''}${dim ? ' is-dim' : ''}${highlight ? ' is-highlight' : ''}`}
        style={style}
        onClick={() => setActiveStallId(stall.id)}
        data-tip={tip}
        aria-label={label}
      >
        <span>{stall.code}</span>
      </button>
    );
  };

  const activeTableTaken = activeTable
    ? activeTable.seats.filter((seat) => seat.registered)
    : [];
  const activeRep = activeTable?.rep ?? null;
  const activeRepSeat = activeRep?.seatId
    ? (activeTable?.seats.find((seat) => seat.id === activeRep.seatId) ?? null)
    : null;
  // Một người có thể đại diện nhiều bàn: so theo mã VN, không có mã thì theo tên.
  const repKey = (rep: { actaCode?: string; name: string }) =>
    rep.actaCode
      ? `c:${rep.actaCode.toUpperCase()}`
      : `n:${normText(rep.name)}`;
  const activeRepOtherTables =
    activeTable && activeRep
      ? layout.tables
          .filter(
            (t) =>
              t.no !== activeTable.no &&
              t.rep &&
              repKey(t.rep) === repKey(activeRep),
          )
          .map((t) => t.no)
      : [];
  const activeSeatInvitation = activeSeatEntry
    ? myInvitations.find((inv) => inv.seat?.id === activeSeatEntry.seat.id)
    : undefined;
  const isGuestFormSeat =
    Boolean(activeSeatEntry) && activeSeatEntry?.seat.id === guestFormSeatId;
  // Sơ đồ có thể làm mới trước khi máy chủ trả thiệp: đang gửi thì vẫn giữ biểu mẫu.
  const isActiveSeatOpen = Boolean(
    activeSeatEntry &&
    (!activeSeatEntry.seat.registered ||
      (isGuestFormSeat && bookGuestMutation.isPending)),
  );
  const isGuestSeatLost =
    isGuestFormSeat && !isActiveSeatOpen && !activeSeatInvitation;

  return (
    <section
      id='seating-section'
      className='st-section'
      aria-labelledby='seating-title'
    >
      <div className='st-shell'>
        <header className='dh-head'>
          <h2 id='seating-title'>Chọn chỗ ngồi của Quý vị</h2>
          <GalaDivider />
          <p>
            {layout.tables.length} bàn tiệc, mỗi bàn 10 ghế. Chạm vào bàn còn
            chỗ, chọn ghế trống rồi xác nhận{' '}
            {letterOn ? 'để nhận thiệp.' : 'là xong.'}
          </p>
        </header>

        {myInvitations.map((invitation) => {
          if (!invitation.seat) return null;
          const isAccount = invitation === layout.myInvitation;
          return (
            <div key={invitation.id} className='st-my-seat'>
              <span className='st-my-seat-icon' aria-hidden='true'>
                <Armchair />
              </span>
              <p className='st-my-seat-text'>
                <span className='st-my-seat-label'>
                  {isAccount
                    ? 'Chỗ ngồi của Quý vị'
                    : 'Chỗ đã giữ trên máy này'}
                </span>{' '}
                <strong className='st-my-seat-name'>
                  {invitation.fullName}
                </strong>
              </p>
              <span className='st-my-seat-badge'>
                Bàn {pad2(invitation.seat.tableNo)} · Ghế{' '}
                {invitation.seat.seatNo}
              </span>
              {letterOn && (
                <button
                  type='button'
                  className='dh-btn dh-btn-gold'
                  onClick={() => onOpenMyInvitation(invitation)}
                >
                  {isAccount ? 'Mở thiệp của tôi' : 'Mở thiệp'}
                </button>
              )}
              {!isAccount && letterOn && (
                <button
                  type='button'
                  className='st-link-btn'
                  onClick={() => {
                    if (
                      window.confirm(
                        `Ẩn thiệp của ${invitation.fullName} khỏi máy này? Chỗ vẫn được giữ, nhưng máy này sẽ không mở lại được thiệp. Quý vị nhớ lưu ảnh thiệp trước.`,
                      )
                    ) {
                      onForgetGuestInvitation(invitation.slug);
                    }
                  }}
                >
                  Ẩn khỏi máy này
                </button>
              )}
            </div>
          );
        })}

        <div className='st-panel'>
          <dl className='st-stats'>
            <div>
              <dt>Chỗ còn trống</dt>
              <dd>{layout.stats.free}</dd>
            </div>
            <div>
              <dt>Khách đã đăng ký</dt>
              <dd>
                {layout.stats.taken}
                <span>/{layout.stats.totalSeats}</span>
              </dd>
            </div>
            <div>
              <dt>Bàn đã đầy</dt>
              <dd>
                {layout.stats.fullTables}
                <span>/{layout.stats.totalTables}</span>
              </dd>
            </div>
            <div>
              <dt>Gian hàng đã đăng ký</dt>
              <dd>
                {layout.stats.registeredStalls}
                <span>/{layout.stats.totalStalls}</span>
              </dd>
            </div>
          </dl>

          <div className='st-controls'>
            <div className='st-search'>
              <Search aria-hidden='true' />
              <input
                id='gala-seat-search'
                type='search'
                aria-label='Tìm khách hoặc gian hàng'
                placeholder='Tìm tên, mã ACTA, công ty…'
                autoComplete='off'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type='button'
                  className='st-search-clear'
                  onClick={() => setSearchQuery('')}
                  aria-label='Xóa tìm kiếm'
                >
                  <X aria-hidden='true' />
                </button>
              )}
              {searchQuery.trim().length >= 2 && (
                <div className='st-search-results'>
                  {searchResults.length === 0 ? (
                    <p className='st-empty'>
                      Không tìm thấy khách hoặc gian hàng phù hợp.
                    </p>
                  ) : (
                    searchResults.map((item) =>
                      item.kind === 'seat' ? (
                        <button
                          key={item.seat.id}
                          type='button'
                          onClick={() => {
                            setSearchQuery('');
                            setActiveSeatId(item.seat.id);
                          }}
                        >
                          <strong>{item.seat.name}</strong>
                          <span>
                            Bàn {pad2(item.tableNo)} · Ghế {item.seat.no}
                            {item.seat.actaCode
                              ? ` · ${item.seat.actaCode}`
                              : ''}
                          </span>
                        </button>
                      ) : (
                        <button
                          key={item.stall.id}
                          type='button'
                          onClick={() => {
                            setSearchQuery('');
                            setActiveStallId(item.stall.id);
                          }}
                        >
                          <strong>{item.stall.company}</strong>
                          <span>Gian {item.stall.code}</span>
                        </button>
                      ),
                    )
                  )}
                </div>
              )}
            </div>

            <div
              className='st-filters'
              role='group'
              aria-label='Lọc nhanh sơ đồ'
            >
              {(
                [
                  ['all', 'Tất cả', null],
                  [
                    'free-seats',
                    'Bàn còn chỗ',
                    layout.stats.totalTables - layout.stats.fullTables,
                  ],
                  ['free-stalls', 'Gian trống', layout.stats.freeStalls],
                ] as const
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type='button'
                  aria-pressed={viewFilter === value}
                  onClick={() => setViewFilter(value)}
                >
                  {label}
                  {count !== null && <span> ({count})</span>}
                </button>
              ))}
            </div>
          </div>

          <div className='st-plan-bar'>
            <ul className='st-legend' aria-label='Chú thích'>
              <li>
                <i className='st-dot' />
                Ghế trống
              </li>
              <li>
                <i className='st-dot is-taken' />
                Đã đăng ký
              </li>
              <li>
                <i className='st-dot is-checked-in' />
                Đã có mặt
              </li>
              {mySeatIds.size > 0 && (
                <li>
                  <i className='st-dot is-mine' />
                  Ghế của tôi
                </li>
              )}
            </ul>
            <p className='st-tap-hint'>
              {zoomIdx === 0 ? 'Chạm bàn để chọn ghế' : 'Kéo để xem thêm'}
            </p>
            <div className='st-zoom' role='group' aria-label='Thu phóng sơ đồ'>
              <button
                type='button'
                disabled={zoomIdx === 0}
                onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
                aria-label='Thu nhỏ'
              >
                <Minus aria-hidden='true' />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type='button'
                disabled={zoomIdx === ZOOM_STEPS.length - 1}
                onClick={() =>
                  setZoomIdx((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))
                }
                aria-label='Phóng to'
              >
                <Plus aria-hidden='true' />
              </button>
            </div>
          </div>

          <div ref={planRef} className='st-plan'>
            <div
              ref={floorRef}
              className='st-venue'
              style={{ ['--plan-zoom' as string]: zoom }}
            >
              <div
                className='st-floor'
                style={{ aspectRatio: galaPlanRatio(planFrame) }}
                role='group'
                aria-label='Mặt bằng sảnh Cattleya'
              >
                {GALA_FIXTURES.map((fixture, i) =>
                  galaFixtureShown(fixture, planFrame) ? (
                    <div
                      key={i}
                      className={`st-fx is-${fixture.kind}${galaFixtureTip(fixture) ? ' has-tip' : ''}`}
                      style={galaPlace(fixture, planFrame)}
                      data-tip={galaFixtureTip(fixture)}
                      aria-hidden='true'
                    >
                      {fixture.label && (
                        <span>
                          {fixture.label}
                          {fixture.note && <small>{fixture.note}</small>}
                        </span>
                      )}
                    </div>
                  ) : null,
                )}

                {placedStalls.map(({ stall, box, zone }) =>
                  !wholeVenue && zone === 'lobby'
                    ? null
                    : renderStall(
                        stall,
                        galaPlace(box, planFrame),
                        GALA_STALL_WALL[zone],
                      ),
                )}

                {layout.tables.map((table) => {
                  const free = table.seats.filter(
                    (seat) => !seat.registered,
                  ).length;
                  const isFull = table.seats.length > 0 && free === 0;
                  const isMyTable = table.seats.some((seat) =>
                    mySeatIds.has(seat.id),
                  );
                  const dimTable =
                    (viewFilter === 'free-seats' && isFull) ||
                    viewFilter === 'free-stalls';

                  return (
                    <div
                      key={table.no}
                      className={`st-table${isFull ? ' is-full' : ''}${isMyTable ? ' is-mine' : ''}${dimTable ? ' is-dim' : ''}`}
                      style={galaPlace(galaTableBox(table.no), planFrame)}
                    >
                      <div className='st-mini'>
                        <button
                          type='button'
                          className='st-mini-center'
                          style={{
                            ['--rim' as string]: rimGradient(table.seats),
                          }}
                          onClick={() => setActiveTableNo(table.no)}
                          data-tip={`Bàn ${pad2(table.no)}${table.rep ? ` · Đại diện: ${table.rep.name}` : ''} · ${isFull ? `Đã đầy ${table.seats.length}/${table.seats.length}` : `Còn ${free}/${table.seats.length} chỗ trống`}`}
                          aria-label={`Bàn ${pad2(table.no)}, ${isFull ? 'đã đầy' : `còn ${free} chỗ`}`}
                        >
                          <span>{pad2(table.no)}</span>
                        </button>
                        {table.seats.map((seat, i) => {
                          const angle =
                            ((360 / table.seats.length) * i - 90) *
                            (Math.PI / 180);
                          const r = 39;
                          const x = `${(50 + r * Math.cos(angle)).toFixed(2)}%`;
                          const y = `${(50 + r * Math.sin(angle)).toFixed(2)}%`;
                          const isRep = seat.id === table.rep?.seatId;
                          const label = seat.registered
                            ? `Bàn ${pad2(table.no)} · Ghế ${seat.no}: ${seat.name}${isRep ? ' · Đại diện bàn' : ''}${seat.checkedIn ? ' (đã có mặt)' : ''}`
                            : `Bàn ${pad2(table.no)} · Ghế ${seat.no}, còn trống`;
                          return (
                            <button
                              key={seat.id}
                              type='button'
                              className={`st-mini-seat${seatStateClass(seat, mySeatIds)}${isRep ? ' is-rep' : ''}`}
                              style={{
                                ['--x' as string]: x,
                                ['--y' as string]: y,
                              }}
                              onClick={() => setActiveSeatId(seat.id)}
                              data-tip={label}
                              aria-label={label}
                            >
                              {seat.no}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!wholeVenue && lobbyStalls.length > 0 && (
                <div
                  className='st-extra-stalls'
                  role='group'
                  aria-label='Gian hàng ngoài sảnh đón'
                >
                  <span>Ngoài sảnh đón:</span>
                  {lobbyStalls.map((stall) => renderStall(stall))}
                </div>
              )}

              {unplacedStalls.length > 0 && (
                <div
                  className='st-extra-stalls'
                  role='group'
                  aria-label='Gian hàng khác'
                >
                  {unplacedStalls.map((stall) => renderStall(stall))}
                </div>
              )}
            </div>
          </div>

          <GalaPlanTooltip targetRef={floorRef} />

          <button
            type='button'
            className='st-venue-toggle'
            aria-expanded={wholeVenue}
            onClick={() => setWholeVenue((v) => !v)}
          >
            {wholeVenue ? (
              <>
                Thu gọn về hội trường <ChevronUp aria-hidden='true' />
              </>
            ) : (
              <>
                <span>
                  Xem toàn bộ mặt bằng
                  <span className='st-venue-toggle-more'>
                    : sảnh đón, WC, thang máy
                  </span>
                </span>
                <ChevronDown aria-hidden='true' />
              </>
            )}
          </button>

          <p className='st-note'>
            Sơ đồ đúng mặt bằng sảnh Cattleya. Số ở giữa là số bàn, bàn 01 gần
            sân khấu nhất. Gian hàng A01–A20, B01–B20 nằm dọc tường và ngoài
            sảnh đón. Bấm + để phóng to.
          </p>
        </div>
      </div>

      {activeTable && !activeSeatEntry && (
        <GalaSheet
          wide
          title={`Bàn ${pad2(activeTable.no)}`}
          subtitle={
            activeTableTaken.length === activeTable.seats.length
              ? 'Bàn đã đầy'
              : `Còn ${activeTable.seats.length - activeTableTaken.length} chỗ, chạm ghế trống để chọn`
          }
          onClose={() => setActiveTableNo(null)}
        >
          <div className='st-table-detail'>
            <div className='st-table-side'>
              <section
                className={`st-rep-card${activeRep ? '' : ' is-empty'}`}
                aria-label='Đại diện bàn'
              >
                <p className='st-rep-head'>
                  <Crown aria-hidden='true' />
                  Đại diện bàn
                </p>
                {activeRep ? (
                  <div className='st-rep-body'>
                    {activeRepSeat || activeRep.photoUrl ? (
                      <GuestAvatar
                        name={activeRep.name}
                        photoUrl={
                          activeRepSeat?.photoUrl || activeRep.photoUrl || ''
                        }
                      />
                    ) : (
                      <span className='st-rep-icon' aria-hidden='true'>
                        <Crown />
                      </span>
                    )}
                    <div className='st-rep-text'>
                      <strong>{activeRep.name}</strong>
                      {activeRep.jobTitle && <span>{activeRep.jobTitle}</span>}
                      {activeRep.company && <small>{activeRep.company}</small>}
                      {activeRepOtherTables.length > 0 && (
                        <em className='st-rep-more'>
                          Cũng đại diện{' '}
                          {activeRepOtherTables
                            .map((no) => `Bàn ${pad2(no)}`)
                            .join(', ')}
                        </em>
                      )}
                    </div>
                    {activeRepSeat && (
                      <button
                        type='button'
                        className='st-rep-seat'
                        onClick={() => setActiveSeatId(activeRepSeat.id)}
                        aria-label={`Xem ghế ${activeRepSeat.no} của đại diện bàn`}
                      >
                        Ghế {activeRepSeat.no}
                      </button>
                    )}
                  </div>
                ) : (
                  <p className='st-rep-empty'>
                    Ban tổ chức sẽ cập nhật người đại diện của bàn này.
                  </p>
                )}
              </section>
              <div className='st-round'>
                <div
                  className='st-round-rim'
                  style={{
                    ['--rim' as string]: rimGradient(activeTable.seats),
                  }}
                >
                  <div>
                    <small>Bàn</small>
                    <strong>{pad2(activeTable.no)}</strong>
                  </div>
                </div>
                {activeTable.seats.map((seat, i) => {
                  const angle =
                    ((360 / activeTable.seats.length) * i - 90) *
                    (Math.PI / 180);
                  const r = 41;
                  const x = `${(50 + r * Math.cos(angle)).toFixed(2)}%`;
                  const y = `${(50 + r * Math.sin(angle)).toFixed(2)}%`;
                  const bx = `${(50 - Math.cos(angle) * 58).toFixed(1)}%`;
                  const by = `${(50 - Math.sin(angle) * 58).toFixed(1)}%`;
                  return (
                    <button
                      key={seat.id}
                      type='button'
                      className={`st-round-seat${seatStateClass(seat, mySeatIds)}`}
                      style={{ ['--x' as string]: x, ['--y' as string]: y }}
                      onClick={() => setActiveSeatId(seat.id)}
                      aria-label={
                        seat.registered
                          ? `Ghế ${seat.no}: ${seat.name}${seat.id === activeRep?.seatId ? ', đại diện bàn' : ''}`
                          : `Ghế ${seat.no}, còn trống`
                      }
                    >
                      {seat.id === activeRep?.seatId && (
                        <span className='st-rep-crown' aria-hidden='true'>
                          <Crown />
                        </span>
                      )}
                      {seat.registered ? (
                        <>
                          <GuestAvatar
                            name={seat.name}
                            photoUrl={seat.photoUrl}
                          />
                          <span
                            className='st-seat-badge'
                            style={{
                              ['--bx' as string]: bx,
                              ['--by' as string]: by,
                            }}
                          >
                            {seat.no}
                          </span>
                        </>
                      ) : (
                        seat.no
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className='st-guests'>
              <h4>
                Khách cùng bàn{' '}
                <span>
                  {activeTableTaken.length}/{activeTable.seats.length}
                </span>
              </h4>
              {activeTableTaken.length === 0 ? (
                <p className='st-empty'>
                  Bàn này chưa có khách. Quý vị có thể là người đầu tiên.
                </p>
              ) : (
                <ul>
                  {activeTableTaken.map((seat) => (
                    <li key={seat.id}>
                      <button
                        type='button'
                        onClick={() => setActiveSeatId(seat.id)}
                      >
                        <GuestAvatar
                          name={seat.name}
                          photoUrl={seat.photoUrl}
                        />
                        <span className='st-guest-text'>
                          <strong>
                            {seat.name}
                            {seat.id === activeRep?.seatId && (
                              <em className='st-rep-tag'>
                                <Crown aria-hidden='true' />
                                Đại diện
                              </em>
                            )}
                          </strong>
                          <small>
                            {[
                              `Ghế ${seat.no}`,
                              seat.actaCode,
                              seat.jobTitle,
                              seat.company,
                              seat.province,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                          {seat.invitedBy && (
                            <em className='st-invited-by'>
                              Khách mời của {seat.invitedBy}
                            </em>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </GalaSheet>
      )}

      {activeSeatEntry && (
        <GalaSheet
          title={isActiveSeatOpen ? 'Xác nhận chỗ ngồi' : 'Thông tin chỗ ngồi'}
          backLabel={`Về Bàn ${pad2(activeSeatEntry.table.no)}`}
          onBack={() => {
            setActiveTableNo(activeSeatEntry.table.no);
            setActiveSeatId(null);
          }}
          onClose={() => {
            setActiveSeatId(null);
            setActiveTableNo(null);
          }}
        >
          <SeatPlate
            tableNo={activeSeatEntry.table.no}
            seatNo={activeSeatEntry.seat.no}
          />
          {isGuestSeatLost && (
            <div className='st-alert is-top' role='alert'>
              <p>
                Ghế này vừa có khách khác giữ. Thông tin Quý vị đã điền vẫn còn,
                chỉ cần chọn ghế khác.
              </p>
              <button
                type='button'
                className='dh-btn dh-btn-navy'
                onClick={() => {
                  setGuestFormSeatId(null);
                  setActiveTableNo(activeSeatEntry.table.no);
                  setActiveSeatId(null);
                }}
              >
                Chọn ghế khác
              </button>
            </div>
          )}
          {!isActiveSeatOpen ? (
            <div className='st-card'>
              <GuestAvatar
                large
                name={activeSeatEntry.seat.name}
                photoUrl={activeSeatEntry.seat.photoUrl}
              />
              <h4>{activeSeatEntry.seat.name}</h4>
              {(activeSeatEntry.seat.jobTitle ||
                activeSeatEntry.seat.company) && (
                <p>
                  {[activeSeatEntry.seat.jobTitle, activeSeatEntry.seat.company]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {(activeSeatEntry.seat.actaCode ||
                activeSeatEntry.seat.province) && (
                <p>
                  {[
                    activeSeatEntry.seat.actaCode &&
                      `Mã ACTA ${activeSeatEntry.seat.actaCode}`,
                    activeSeatEntry.seat.province,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {activeSeatEntry.seat.invitedBy && (
                <p className='st-invited-by'>
                  Khách mời của {activeSeatEntry.seat.invitedBy}
                </p>
              )}
              <p
                className={`st-tag${activeSeatEntry.seat.checkedIn ? ' is-checked-in' : ''}`}
              >
                <Check aria-hidden='true' />
                {activeSeatEntry.seat.checkedIn ? 'Đã có mặt' : 'Đã đăng ký'}
              </p>
              {activeSeatInvitation && !letterOn ? (
                <p className='st-hint'>
                  Đây là chỗ của Quý vị. Hẹn gặp Quý vị tại Đại hội!
                </p>
              ) : activeSeatInvitation ? (
                <button
                  type='button'
                  className='dh-btn dh-btn-gold dh-btn-lg'
                  onClick={() => {
                    setActiveSeatId(null);
                    onOpenMyInvitation(activeSeatInvitation);
                  }}
                >
                  {activeSeatInvitation === layout.myInvitation
                    ? 'Mở thiệp của tôi'
                    : 'Mở thiệp'}
                </button>
              ) : (
                <p className='st-hint'>
                  Thông tin liên hệ của khách được bảo mật. Cần thay đổi chỗ
                  ngồi, vui lòng liên hệ Ban tổ chức.
                </p>
              )}
            </div>
          ) : !layout.currentGuest ? (
            isGuestFormOpen ? (
              <GalaGuestBookingForm
                key={activeSeatEntry.seat.id}
                draft={guestDraft}
                loginHref={loginHrefForSeat(activeSeatEntry.seat.id)}
                withInvitation={letterOn}
                isPending={bookGuestMutation.isPending}
                error={isGuestFormSeat ? bookGuestMutation.error : null}
                onDraftChange={(change) => {
                  bookGuestMutation.reset();
                  setGuestFormSeatId(activeSeatEntry.seat.id);
                  setGuestDraft((prev) => ({ ...prev, ...change }));
                }}
                onSubmit={() => handleGuestBooking(activeSeatEntry.seat)}
              />
            ) : (
              <SignedOutSeatOptions
                loginHref={loginHrefForSeat(activeSeatEntry.seat.id)}
                onChooseGuest={() => openGuestForm(activeSeatEntry.seat.id)}
              />
            )
          ) : (
            <EmptySeatOneTapConfirm
              currentGuest={layout.currentGuest}
              myInvitation={layout.myInvitation}
              canOpenInvitation={letterOn}
              isPending={confirmSeatMutation.isPending}
              onConfirm={() => handleConfirmOneTap(activeSeatEntry.seat)}
              onOpenMyInvitation={() => {
                if (layout.myInvitation) {
                  setActiveSeatId(null);
                  onOpenMyInvitation(layout.myInvitation);
                }
              }}
            />
          )}
        </GalaSheet>
      )}

      {activeStall && (
        <GalaSheet
          title={`Gian hàng ${activeStall.code}`}
          subtitle={galaStallPlaceLabel(activeStall)}
          onClose={() => {
            setActiveStallId(null);
            registerStallMutation.reset();
          }}
        >
          {activeStall.registered ? (
            <div className='st-card'>
              <h4>{activeStall.company}</h4>
              {activeStall.contactName && (
                <p>Người đại diện: {activeStall.contactName}</p>
              )}
              {activeStall.description && (
                <p className='st-stall-desc'>{activeStall.description}</p>
              )}
              {activeStall.website && (
                <a
                  href={normalizeWebsite(activeStall.website)}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='dh-text-link'
                >
                  <Globe aria-hidden='true' />
                  {activeStall.website.replace(/^https?:\/\//i, '')}
                </a>
              )}
              {activeStall.images.length > 0 && (
                <div className='st-gallery'>
                  {activeStall.images.map((image, idx) => (
                    <button
                      key={image.id}
                      type='button'
                      aria-label={`Xem ảnh ${idx + 1} của ${activeStall.company}`}
                      onClick={() => {
                        setLightboxImgs(activeStall.images.map((x) => x.url));
                        setLightboxIdx(idx);
                      }}
                    >
                      <img src={image.url} alt='' loading='lazy' />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <GalaStallRegistrationForm
              key={activeStall.id}
              stallCode={activeStall.code}
              isPending={registerStallMutation.isPending}
              error={registerStallMutation.error}
              onSubmit={async (payload) => {
                try {
                  await registerStallMutation.mutateAsync({
                    ...payload,
                    stallId: activeStall.id,
                  });
                  // Sơ đồ tải lại nên hộp thoại chuyển sang thông tin gian vừa đăng ký.
                  toast.success(
                    `Đã đăng ký gian ${activeStall.code}. Ban tổ chức sẽ liên hệ để xác nhận.`,
                  );
                  return true;
                } catch {
                  // Biểu mẫu hiện lỗi từ registerStallMutation.error.
                  return false;
                }
              }}
            />
          )}
        </GalaSheet>
      )}

      {lightboxImgs && (
        <div
          className='st-lightbox'
          role='dialog'
          aria-modal='true'
          aria-label='Ảnh gian hàng'
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxImgs(null);
          }}
        >
          <button
            type='button'
            className='st-lb-btn is-close'
            onClick={() => setLightboxImgs(null)}
            aria-label='Đóng ảnh'
          >
            <X aria-hidden='true' />
          </button>
          {lightboxImgs.length > 1 && (
            <button
              type='button'
              className='st-lb-btn is-prev'
              onClick={() =>
                setLightboxIdx(
                  (i) => (i - 1 + lightboxImgs.length) % lightboxImgs.length,
                )
              }
              aria-label='Ảnh trước'
            >
              <ArrowLeft aria-hidden='true' />
            </button>
          )}
          <img src={lightboxImgs[lightboxIdx]} alt='' />
          {lightboxImgs.length > 1 && (
            <button
              type='button'
              className='st-lb-btn is-next'
              onClick={() =>
                setLightboxIdx((i) => (i + 1) % lightboxImgs.length)
              }
              aria-label='Ảnh sau'
            >
              <ArrowRight aria-hidden='true' />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Ảnh khách lấy từ máy chủ ngoài, có thể chậm vài giây: luôn có chữ cái đầu ở dưới. */
/**
 * Chú thích khi rê chuột (hoặc chạm) vào cột, tủ, cửa… trên sơ đồ. Tự giữ
 * trạng thái để di chuột không vẽ lại cả sơ đồ 420 ghế.
 */
function GalaPlanTooltip({
  targetRef,
}: {
  targetRef: RefObject<HTMLDivElement | null>;
}) {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(
    null,
  );

  useEffect(() => {
    const floor = targetRef.current;
    if (!floor) return;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const show = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(
        '[data-tip]',
      );
      const text = el?.dataset.tip;
      if (!text || (e.pointerType !== 'mouse' && el?.tagName === 'BUTTON')) {
        setTip(null);
        return;
      }
      setTip({ text, x: e.clientX, y: e.clientY });
      clearTimeout(hideTimer);
      // Màn cảm ứng không có "rời chuột": tự ẩn sau một lúc.
      if (e.pointerType !== 'mouse') {
        hideTimer = setTimeout(() => setTip(null), 2200);
      }
    };
    const hide = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setTip(null);
    };
    const hideNow = () => setTip(null);
    floor.addEventListener('pointermove', show);
    floor.addEventListener('pointerdown', show);
    floor.addEventListener('pointerleave', hide);
    window.addEventListener('scroll', hideNow, { passive: true });
    return () => {
      clearTimeout(hideTimer);
      floor.removeEventListener('pointermove', show);
      floor.removeEventListener('pointerdown', show);
      floor.removeEventListener('pointerleave', hide);
      window.removeEventListener('scroll', hideNow);
    };
  }, [targetRef]);

  if (!tip) return null;
  return createPortal(
    <div
      className='st-plan-tip'
      role='tooltip'
      // Giữ chú thích trong màn hình khi rê sát mép.
      style={{
        left: Math.min(Math.max(tip.x, 136), window.innerWidth - 136),
        top: tip.y,
      }}
    >
      {tip.text}
    </div>,
    document.body,
  );
}

function GuestAvatar({
  name,
  photoUrl,
  large = false,
}: {
  name: string;
  photoUrl: string;
  large?: boolean;
}) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  return (
    <span className={`st-ava${large ? ' is-large' : ''}`}>
      {initials(name)}
      {photoUrl && status !== 'failed' && (
        <img
          key={photoUrl}
          src={photoUrl}
          alt=''
          loading='lazy'
          decoding='async'
          className={status === 'ready' ? 'is-ready' : undefined}
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('failed')}
        />
      )}
    </span>
  );
}

/** Biển bàn – ghế, cùng kiểu hàng thông tin có vạch vàng trên thư mời. */
function SeatPlate({ tableNo, seatNo }: { tableNo: number; seatNo: number }) {
  return (
    <p className='st-plate'>
      <span>
        Bàn <strong>{pad2(tableNo)}</strong>
      </span>
      <span>
        Ghế <strong>{seatNo}</strong>
      </span>
    </p>
  );
}

function GalaSheet({
  title,
  subtitle,
  wide = false,
  backLabel,
  onBack,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  backLabel?: string;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();

  useGalaScrollLock();

  // Đưa focus vào hộp thoại và trả lại chỗ cũ khi đóng.
  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    sheetRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const keepFocusInside = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !sheetRef.current) return;
    const items = Array.from(
      sheetRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]):not([hidden])',
      ),
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === sheetRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className='st-overlay'
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className={`st-sheet${wide ? ' is-wide' : ''}`}
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keepFocusInside}
      >
        <header className='st-sheet-head'>
          {onBack && (
            <button
              type='button'
              className='st-icon-btn'
              onClick={onBack}
              aria-label={backLabel}
            >
              <ArrowLeft aria-hidden='true' />
            </button>
          )}
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type='button'
            className='st-icon-btn'
            onClick={onClose}
            aria-label='Đóng'
          >
            <X aria-hidden='true' />
          </button>
        </header>
        <div className='st-sheet-body'>{children}</div>
      </div>
    </div>
  );
}

function loginHrefForSeat(seatId: string): string {
  return memberLoginHref(`/?seat=${seatId}`);
}

/** Chưa đăng nhập: khách có tài khoản thì đăng nhập, khách ngoài thì điền biểu mẫu. */
function SignedOutSeatOptions({
  loginHref,
  onChooseGuest,
}: {
  loginHref: string;
  onChooseGuest: () => void;
}) {
  return (
    <div className='st-card'>
      <h4>Quý vị đã có tài khoản ACTA chưa?</h4>
      <Link href={loginHref} className='dh-btn dh-btn-gold dh-btn-lg'>
        Đã có, đăng nhập
      </Link>
      <button
        type='button'
        className='dh-btn dh-btn-line dh-btn-lg'
        onClick={onChooseGuest}
      >
        Chưa có, điền thông tin
      </button>
      <p className='st-hint'>Chỉ cần họ tên, số điện thoại và ảnh chân dung.</p>
    </div>
  );
}

function EmptySeatOneTapConfirm({
  currentGuest,
  myInvitation,
  canOpenInvitation,
  isPending,
  onConfirm,
  onOpenMyInvitation,
}: {
  currentGuest: GalaCurrentGuest;
  myInvitation: GalaInvitationView | null;
  canOpenInvitation: boolean;
  isPending: boolean;
  onConfirm: () => void;
  onOpenMyInvitation: () => void;
}) {
  // Đã đăng nhập và đã chốt ghế khác.
  if (myInvitation?.seat) {
    return (
      <div className='st-card'>
        <h4>
          Quý vị đã có chỗ tại Bàn {pad2(myInvitation.seat.tableNo)} · Ghế{' '}
          {myInvitation.seat.seatNo}
        </h4>
        <p>
          Mỗi tài khoản ACTA giữ một chỗ cố định. Cần đổi chỗ, vui lòng liên hệ
          Ban tổ chức.
        </p>
        {canOpenInvitation && (
          <button
            type='button'
            className='dh-btn dh-btn-gold dh-btn-lg'
            onClick={onOpenMyInvitation}
          >
            Mở thiệp của tôi
          </button>
        )}
      </div>
    );
  }

  // Đã đăng nhập, chưa có ghế: xác nhận một chạm, không nhập biểu mẫu.
  return (
    <div className='st-card'>
      <p
        className={`dh-script${currentGuest.fullName.length > 18 ? ' is-long' : ''}`}
      >
        {currentGuest.fullName}
      </p>
      <p>
        {[
          currentGuest.referenceId &&
            `Mã ACTA ${currentGuest.referenceId.toUpperCase()}`,
          currentGuest.phoneNumber,
          currentGuest.province,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className='st-hint'>
        <Lock aria-hidden='true' />
        Sau khi xác nhận, chỗ ngồi được chốt cứng và không tự đổi được.
      </p>
      <button
        type='button'
        className='dh-btn dh-btn-gold dh-btn-lg'
        disabled={isPending}
        onClick={onConfirm}
      >
        {canOpenInvitation
          ? isPending
            ? 'Đang chốt chỗ và tạo thiệp…'
            : 'Xác nhận và nhận thiệp'
          : isPending
            ? 'Đang chốt chỗ…'
            : 'Xác nhận chỗ ngồi'}
      </button>
    </div>
  );
}
