'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Clock3,
  MapPin,
  MessageCircle,
  Navigation,
} from 'lucide-react';
import {
  useGalaEventLayout,
  useGalaGuestInvitations,
} from '@/hooks/khach/use-gala-event';
import { GALA_DEFAULT_SLUG } from '@/lib/khach/api';
import { ZALO_SUPPORT_URL } from '@/lib/khach/support';
import {
  clearMemberToken,
  loginHref as memberLoginHref,
} from '@/lib/khach/member-session';
import type { GalaInvitationView } from '@/types/gala-event.type';
import { GalaSeatingSection } from './gala-seating-section';
import {
  GALA_CARD_BACKGROUND,
  GALA_CARD_HEIGHT,
  GALA_CARD_WIDTH,
} from './gala-invitation-card';
import { GalaInvitationRevealModal } from './gala-invitation-reveal-modal';
import {
  GALA_ART,
  GalaBanner,
  GalaDivider,
  GalaEmblem,
  GalaLoadingScreen,
} from './gala-ornaments';

/** Cùng một mảng cho mọi lần vẽ, tránh tính lại sơ đồ khi chưa có thiệp. */
const NO_INVITATIONS: GalaInvitationView[] = [];
const EVENT_START_MS = Date.parse('2026-12-05T15:00:00+07:00');
const ZALO_SUPPORT_LABEL = '0912.880.330';
const ACTA_HOME_URL = 'https://acta.vn';
const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(
    'Luxury Palace, 171 Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh',
  );

function calcRemaining() {
  const diff = Math.max(0, EVENT_START_MS - Date.now());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
  };
}

function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as CSSProperties;
}

const NAV_SECTIONS = [
  { id: 'anniversary', label: '7 năm' },
  { id: 'our-journey-blocks', label: 'Hành trình' },
  { id: 'embroidered-timeline', label: 'Chương trình' },
  { id: 'event-details', label: 'Địa điểm' },
  { id: 'seating-section', label: 'Sơ đồ bàn' },
  { id: 'faq', label: 'Lưu ý' },
] as const;

const JOURNEY_CHAPTERS = [
  {
    word: 'Hội tụ',
    title: 'Chung một hành trình',
    text: 'Bảy năm kết nối những người đồng hành trong Liên minh Cộng đồng Affiliate Thực Chiến.',
  },
  {
    word: 'Tri ân',
    title: 'Trân trọng đồng hành',
    text: 'Dành lời cảm ơn cho sự tin tưởng, gắn bó và những giá trị mỗi thành viên đã cùng vun đắp.',
  },
  {
    word: 'Tôn vinh',
    title: 'Lan tỏa giá trị',
    text: 'Cùng nhìn lại hành trình 7 năm kiến tạo và lan tỏa giá trị hạnh phúc.',
  },
  {
    word: 'Vươn tầm',
    title: 'Cùng hướng tương lai',
    text: 'Gặp gỡ, sẻ chia và nâng ly cho những kết nối bền lâu trên chặng đường phía trước.',
  },
] as const;

const PROGRAMME_PARTS = [
  {
    part: 'Phần I',
    title: 'Hội tụ',
    text: 'Đón tiếp, gặp gỡ và kết nối những người đồng hành.',
  },
  {
    part: 'Phần II',
    title: 'Khai tiệc',
    text: 'Chào mừng đại tiệc kỷ niệm 7 năm của cộng đồng.',
  },
  {
    part: 'Phần III',
    title: 'Nhìn lại',
    text: 'Chia sẻ hành trình kiến tạo và lan tỏa giá trị hạnh phúc.',
  },
  {
    part: 'Phần IV',
    title: 'Kết nối',
    text: 'Tri ân, tôn vinh và sẻ chia cùng những người đồng hành.',
  },
  {
    part: 'Phần V',
    title: 'Nâng ly',
    text: 'Thưởng tiệc và cùng chúc mừng dấu mốc 7 năm.',
  },
] as const;

const BOOKING_STEPS = [
  {
    title: 'Chọn bàn',
    text: 'Chạm vào một bàn trên sơ đồ để xem đủ 10 vị trí quanh bàn.',
  },
  {
    title: 'Chọn ghế trống',
    text: 'Có tài khoản ACTA thì đăng nhập là đủ. Chưa có thì điền họ tên, số điện thoại và ảnh chân dung.',
  },
  {
    title: 'Xác nhận và nhận thiệp',
    text: 'Chỗ ngồi được chốt, thiệp mang tên Quý vị hiện ra ngay để lưu về máy.',
  },
] as const;

const GALA_FAQ_ITEMS = [
  {
    q: 'Đón tiếp và gửi xe tại Luxury Palace như thế nào?',
    a: 'Khu vực đón tiếp mở cửa từ 15:00 tại sảnh chính Luxury Palace (171 Đ. Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh). Quý vị vui lòng làm theo hướng dẫn của đội ngũ điều phối và nhân viên bãi xe.',
  },
  {
    q: 'Làm sao xác nhận chỗ ngồi và nhận Thiệp Mời?',
    a: 'Quý vị chạm trực tiếp vào ghế còn trống trên sơ đồ bàn phía trên và bấm Xác nhận. Nếu đã đăng nhập, hệ thống tự động lấy thông tin tài khoản ACTA và trả Thiệp Mời cá nhân hóa để lưu về máy ngay lập tức.',
  },
  {
    q: 'Chưa có tài khoản ACTA thì giữ chỗ thế nào?',
    a: 'Quý vị chạm vào ghế còn trống, chọn “Chưa có, điền thông tin”, rồi điền họ tên, số điện thoại và ảnh chân dung. Thiệp hiện ra ngay khi giữ chỗ xong, Quý vị nhớ lưu về máy để đưa ra ở cửa. Mỗi số điện thoại giữ một chỗ.',
  },
  {
    q: 'Sau khi xác nhận chỗ ngồi có đổi ghế được không?',
    a: 'Chỗ ngồi sau khi xác nhận được chốt cứng để Ban tổ chức sắp xếp chu đáo. Nếu có thay đổi đặc biệt, vui lòng liên hệ trực tiếp Ban tổ chức Đại hội ACTA 2026.',
  },
] as const;

export function GalaLetterExperience() {
  const searchParams = useSearchParams();
  const initialSeatId = searchParams.get('seat');

  const {
    data: layout,
    isLoading,
    isError,
    refetch,
  } = useGalaEventLayout(GALA_DEFAULT_SLUG);
  const { invitations: guestInvitations = NO_INVITATIONS, forget } =
    useGalaGuestInvitations(GALA_DEFAULT_SLUG);
  const hasLayout = Boolean(layout);
  const [remaining, setRemaining] = useState(calcRemaining);
  const [navVisible, setNavVisible] = useState(false);
  const [seatingInView, setSeatingInView] = useState(false);
  const [activeNavId, setActiveNavId] = useState<string>('');
  const [openFaqIndices, setOpenFaqIndices] = useState<number[]>([0]);
  const [revealedInvitation, setRevealedInvitation] =
    useState<GalaInvitationView | null>(null);

  useEffect(() => {
    setRemaining(calcRemaining());
    const id = window.setInterval(() => setRemaining(calcRemaining()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Hiện dần từng khối, thanh điều hướng và dải lụa chạy theo vị trí cuộn.
  // Chỉ gắn một lần khi có dữ liệu; sơ đồ tự làm mới 15 giây/lần không gắn lại.
  useEffect(() => {
    if (!hasLayout) return;

    const reveals = Array.from(
      document.querySelectorAll<HTMLElement>('.dh-reveal'),
    );
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );
    reveals.forEach((el) => io.observe(el));

    const track = document.querySelector<HTMLElement>('.dh-journey-track');
    const chapters = track
      ? Array.from(track.querySelectorAll<HTMLElement>('.dh-chapter'))
      : [];
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const vh = window.innerHeight;
      const heroHeight = document.getElementById('home')?.offsetHeight || vh;
      setNavVisible(window.scrollY > heroHeight * 0.62);

      let current = '';
      for (const item of NAV_SECTIONS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= vh * 0.42)
          current = item.id;
      }
      setActiveNavId(current);

      const seating = document
        .getElementById('seating-section')
        ?.getBoundingClientRect();
      setSeatingInView(
        Boolean(seating && seating.top < vh * 0.8 && seating.bottom > vh * 0.3),
      );

      if (track) {
        const rect = track.getBoundingClientRect();
        const progress = Math.max(
          0,
          Math.min(1, (vh * 0.72 - rect.top) / Math.max(1, rect.height)),
        );
        track.style.setProperty('--journey', progress.toFixed(4));
        const tipY = rect.top + progress * rect.height;
        for (const chapter of chapters) {
          const box = chapter.getBoundingClientRect();
          chapter.classList.toggle(
            'is-reached',
            tipY >= box.top + box.height * 0.35,
          );
        }
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    return () => {
      io.disconnect();
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [hasLayout]);

  // Quay lại từ trang đăng nhập với ?seat=… thì cuộn thẳng tới sơ đồ.
  useEffect(() => {
    if (!initialSeatId || !hasLayout) return;
    const id = window.setTimeout(() => {
      document
        .getElementById('seating-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
    return () => window.clearTimeout(id);
  }, [initialSeatId, hasLayout]);

  if (isLoading) {
    return <GalaLoadingScreen message='Đang mở thư mời…' />;
  }

  if (isError || !layout) {
    return (
      <div className='gala-page-shell dh-state'>
        <span className='dh-frame' aria-hidden='true' />
        <div className='dh-state-body'>
          <h1>Chưa tải được thư mời</h1>
          <p>Vui lòng kiểm tra kết nối mạng rồi tải lại.</p>
          <button
            type='button'
            onClick={() => refetch()}
            className='dh-btn dh-btn-gold'
          >
            Tải lại
          </button>
        </div>
      </div>
    );
  }

  // Chưa đăng nhập thì lấy thiệp khách ngoài mới giữ gần nhất trên máy này.
  const myInvitation =
    layout.myInvitation ??
    (layout.currentGuest ? null : (guestInvitations[0] ?? null));
  const recipient =
    layout.currentGuest?.fullName || myInvitation?.fullName || 'Quý Khách Mời';
  const isLongName = recipient.length > 18;

  // Thư mời đang tắt: không mở phong bì, chỉ đưa khách tới chỗ ngồi của mình.
  const letterOn = layout.event.invitationEnabled !== false;

  const renderMainAction = (className: string, label = 'Chọn chỗ ngồi') =>
    myInvitation && letterOn ? (
      <button
        type='button'
        className={className}
        onClick={() => setRevealedInvitation(myInvitation)}
      >
        Mở thiệp của tôi
      </button>
    ) : (
      <a href='#seating-section' className={className}>
        {myInvitation ? 'Xem chỗ ngồi của tôi' : label}
      </a>
    );

  return (
    <div className='gala-page-shell'>
      <nav
        className={`dh-nav${navVisible ? ' is-visible' : ''}`}
        aria-label='Điều hướng thư mời'
      >
        <div className='dh-nav-inner'>
          <a href='#home' className='dh-nav-brand' title='Về đầu thư mời'>
            <img src='/logo.png' alt='ACTA' width={42} height={40} />
            <span>
              Đại hội ACTA 2026
              <small>05.12.2026</small>
            </span>
          </a>
          <div className='dh-nav-links'>
            {NAV_SECTIONS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={activeNavId === item.id ? 'is-active' : undefined}
                aria-current={activeNavId === item.id ? 'true' : undefined}
              >
                {item.label}
              </a>
            ))}
          </div>
          {renderMainAction('dh-btn dh-btn-gold dh-btn-sm')}
        </div>
      </nav>

      <main>
        {/* ── Bìa thư mời ─────────────────────────────────────────── */}
        <section id='home' className='dh-hero'>
          <img
            src={`${GALA_ART}/lua-goc.webp`}
            alt=''
            aria-hidden='true'
            className='dh-hero-corner'
            width={760}
            height={608}
          />
          <span className='dh-frame' aria-hidden='true' />
          {/* Web Đại hội đứng riêng: "Về ACTA" mở trang chủ ACTA. */}
          <a href={ACTA_HOME_URL} className='dh-hero-back'>
            <ArrowLeft aria-hidden='true' />
            Về ACTA
          </a>

          <header className='dh-hero-head'>
            <img
              src='/logo.png'
              alt='ACTA'
              className='dh-hero-logo'
              width={84}
              height={80}
            />
            <GalaBanner>Thư mời</GalaBanner>
            <h1>
              <span className='dh-hero-title'>
                Đại hội <span>ACTA 2026</span>
              </span>
              <span className='dh-hero-subtitle'>
                và tiệc mừng hành trình 7 năm
              </span>
            </h1>
          </header>

          <div className='dh-hero-stage'>
            <img
              src={`${GALA_ART}/lua-trai.webp`}
              alt=''
              aria-hidden='true'
              className='dh-silk dh-silk-left'
              width={1500}
              height={760}
            />
            <img
              src={`${GALA_ART}/lua-phai.webp`}
              alt=''
              aria-hidden='true'
              className='dh-silk dh-silk-right'
              width={1500}
              height={760}
            />
            <GalaEmblem className='dh-hero-emblem' />
            {[1, 2, 3, 2, 1, 3].map((shape, i) => (
              <img
                key={i}
                src={`${GALA_ART}/hoa-giay-${shape}.webp`}
                alt=''
                aria-hidden='true'
                className={`dh-confetti dh-confetti-${i + 1}`}
                width={150}
                height={150}
              />
            ))}
          </div>

          <div className='dh-hero-guest'>
            <p className='dh-hero-guest-label'>Trân trọng kính mời</p>
            <p className={`dh-script${isLongName ? ' is-long' : ''}`}>
              {recipient}
            </p>
            <GalaDivider />
            <div className='dh-hero-actions'>
              {renderMainAction('dh-btn dh-btn-gold dh-btn-lg')}
              <a href='#anniversary' className='dh-text-link'>
                Đọc thư mời
                <ArrowDown aria-hidden='true' />
              </a>
            </div>
          </div>

          <ul className='dh-facts'>
            <li>
              <CalendarDays aria-hidden='true' />
              <span>Thứ Bảy, 05/12/2026</span>
            </li>
            <li>
              <Clock3 aria-hidden='true' />
              <span>15:00 – 21:00</span>
            </li>
            <li>
              <MapPin aria-hidden='true' />
              <span>{layout.event.venueShort}, TP. Hồ Chí Minh</span>
            </li>
          </ul>
        </section>

        {/* ── Lời ngỏ ─────────────────────────────────────────────── */}
        <section
          id='anniversary'
          className='dh-letter'
          aria-labelledby='anniversary-title'
        >
          <div className='dh-wrap dh-letter-grid'>
            <h2 id='anniversary-title' className='dh-foil dh-reveal'>
              Kiến tạo <br />
              &amp; lan tỏa
            </h2>
            <div
              className='dh-letter-copy dh-reveal'
              style={cssVars({ '--delay': '120ms' })}
            >
              <img
                src={`${GALA_ART}/lua-goc.webp`}
                alt=''
                aria-hidden='true'
                className='dh-letter-ribbon'
                width={760}
                height={608}
              />
              <span className='dh-frame' aria-hidden='true' />
              <p className='dh-lede'>
                Bảy năm chung một hành trình, cùng kiến tạo và lan tỏa giá trị
                hạnh phúc.
              </p>
              <p>
                Một lời mời trở về bên những người đồng hành, nhìn lại chặng
                đường đã qua và cùng nâng ly cho những giá trị phía trước.
              </p>
              <GalaDivider className='is-left' />
              <p className='dh-signoff'>
                <span>Chủ tịch Liên minh ACTA</span>
                <strong>Tô Huy Thông</strong>
                <em>trân trọng kính mời</em>
              </p>
            </div>
          </div>
        </section>

        {/* ── Hành trình ──────────────────────────────────────────── */}
        <section
          id='our-journey-blocks'
          className='dh-journey'
          aria-labelledby='journey-title'
        >
          <div className='dh-wrap'>
            <header className='dh-head dh-reveal'>
              <h2 id='journey-title'>Bảy năm đồng hành</h2>
              <GalaDivider />
            </header>
            <div className='dh-journey-track'>
              <img
                src={`${GALA_ART}/lua-doc.webp`}
                alt=''
                aria-hidden='true'
                className='dh-journey-silk'
                width={620}
                height={2600}
              />
              {JOURNEY_CHAPTERS.map((chapter) => (
                <article key={chapter.word} className='dh-chapter'>
                  <p className='dh-chapter-word'>{chapter.word}</p>
                  <h3>{chapter.title}</h3>
                  <p>{chapter.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Chương trình ────────────────────────────────────────── */}
        <section
          id='embroidered-timeline'
          className='dh-programme'
          aria-labelledby='programme-title'
        >
          <div className='dh-wrap'>
            <header className='dh-head dh-reveal'>
              <h2 id='programme-title'>Một ngày đáng nhớ</h2>
              <GalaDivider />
              <p>Khung chương trình dự kiến</p>
            </header>

            <div className='dh-acts dh-reveal'>
              <div>
                <p className='dh-act-time'>15:00 – 18:00</p>
                <p className='dh-act-name'>Tiệc ngọt giao lưu</p>
              </div>
              <div>
                <p className='dh-act-time'>18:30 – 21:00</p>
                <p className='dh-act-name'>Tiệc mặn vinh danh</p>
              </div>
            </div>

            <ol className='dh-parts'>
              {PROGRAMME_PARTS.map((item, idx) => (
                <li
                  key={item.part}
                  className='dh-reveal'
                  style={cssVars({ '--delay': `${idx * 80}ms` })}
                >
                  <span className='dh-part-no'>{item.part}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Thời gian & địa điểm ────────────────────────────────── */}
        <section
          id='event-details'
          className='dh-venue'
          aria-labelledby='event-details-title'
        >
          <div className='dh-wrap'>
            <header className='dh-venue-head dh-reveal'>
              <h2 id='event-details-title'>Hẹn ngày hội ngộ</h2>
              <div
                className='dh-countdown'
                role='timer'
                aria-label={`Còn ${remaining.days} ngày ${remaining.hours} giờ ${remaining.minutes} phút`}
              >
                {[
                  { value: remaining.days, label: 'ngày' },
                  { value: remaining.hours, label: 'giờ' },
                  { value: remaining.minutes, label: 'phút' },
                ].map((unit) => (
                  <span key={unit.label}>
                    <strong>{String(unit.value).padStart(2, '0')}</strong>
                    <small>{unit.label}</small>
                  </span>
                ))}
              </div>
            </header>

            <div className='dh-venue-stage dh-reveal'>
              <figure className='dh-venue-photo'>
                <img
                  src='/dai-hoi-5-12/luxury-palace-venue.jpg'
                  alt='Mặt tiền Trung tâm Hội nghị và Tiệc cưới Luxury Palace lúc lên đèn'
                  loading='lazy'
                  width={1024}
                  height={685}
                />
              </figure>
              <div className='dh-venue-card'>
                <ul className='dh-rows'>
                  <li>
                    <CalendarDays aria-hidden='true' />
                    <p>
                      <time dateTime='2026-12-05T15:00:00+07:00'>
                        <strong>Thứ Bảy, 05/12/2026</strong>
                      </time>
                    </p>
                  </li>
                  <li>
                    <Clock3 aria-hidden='true' />
                    <p>
                      <span>
                        <b>15:00 – 18:00</b> Tiệc ngọt giao lưu
                      </span>
                      <span>
                        <b>18:30 – 21:00</b> Tiệc mặn vinh danh
                      </span>
                    </p>
                  </li>
                  <li>
                    <MapPin aria-hidden='true' />
                    <address>
                      <strong>{layout.event.venueShort}</strong>
                      <span>{layout.event.address}</span>
                    </address>
                  </li>
                </ul>
                <div className='dh-venue-actions'>
                  <a
                    href={MAPS_URL}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='dh-btn dh-btn-navy'
                  >
                    <Navigation aria-hidden='true' />
                    Chỉ đường
                  </a>
                  <a
                    href='/dai-hoi-5-12/acta-7-nam.ics'
                    download='Acta-7-nam-05-12-2026.ics'
                    className='dh-btn dh-btn-line'
                  >
                    <CalendarPlus aria-hidden='true' />
                    Lưu lịch
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Thiệp mang tên khách ────────────────────────────────── */}
        <section className='dh-keepsake' aria-labelledby='keepsake-title'>
          <div className='dh-wrap dh-keepsake-grid'>
            <div className='dh-keepsake-copy dh-reveal'>
              <h2 id='keepsake-title'>
                {myInvitation
                  ? 'Thiệp của Quý vị đã sẵn sàng'
                  : 'Một tấm thiệp mang tên Quý vị'}
              </h2>
              <ol className='dh-steps'>
                {BOOKING_STEPS.map((step) => (
                  <li key={step.title}>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </li>
                ))}
              </ol>
              {renderMainAction(
                'dh-btn dh-btn-gold dh-btn-lg',
                'Xem sơ đồ bàn',
              )}
            </div>

            <div
              className='dh-keepsake-art dh-reveal'
              style={cssVars({ '--delay': '140ms' })}
              aria-hidden='true'
            >
              <div className='dh-minicard is-back' />
              <div className='dh-minicard'>
                <img
                  src={GALA_CARD_BACKGROUND}
                  alt=''
                  loading='lazy'
                  width={GALA_CARD_WIDTH}
                  height={GALA_CARD_HEIGHT}
                />
                <img
                  src={`${GALA_ART}/so-7.webp`}
                  alt=''
                  loading='lazy'
                  className='dh-minicard-seven'
                  width={720}
                  height={800}
                />
                <div className='dh-minicard-body'>
                  <small>Trân trọng kính mời</small>
                  <p className={`dh-script${isLongName ? ' is-long' : ''}`}>
                    {recipient}
                  </p>
                  <GalaDivider />
                </div>
                <b className='dh-minicard-seat'>
                  {myInvitation?.seat
                    ? `BÀN ${String(myInvitation.seat.tableNo).padStart(2, '0')} · GHẾ ${myInvitation.seat.seatNo}`
                    : 'Bàn và ghế Quý vị chọn'}
                </b>
              </div>
            </div>
          </div>
        </section>

        {/* ── Sơ đồ bàn ───────────────────────────────────────────── */}
        <GalaSeatingSection
          layout={layout}
          guestInvitations={guestInvitations}
          onForgetGuestInvitation={forget}
          initialSeatId={initialSeatId}
          onOpenMyInvitation={(inv) => setRevealedInvitation(inv)}
        />

        {/* ── Lưu ý ───────────────────────────────────────────────── */}
        <section id='faq' className='dh-faq' aria-labelledby='faq-title'>
          <div className='dh-wrap dh-faq-grid'>
            <div className='dh-faq-intro dh-reveal'>
              <h2 id='faq-title'>Một vài lưu ý nhỏ</h2>
              <p>Cần hỗ trợ thêm, Quý vị nhắn Ban tổ chức qua Zalo.</p>
              <a
                href={ZALO_SUPPORT_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='dh-btn dh-btn-navy'
              >
                <MessageCircle aria-hidden='true' />
                Zalo {ZALO_SUPPORT_LABEL}
              </a>
            </div>
            <div
              className='dh-faq-list dh-reveal'
              style={cssVars({ '--delay': '100ms' })}
            >
              {GALA_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndices.includes(idx);
                return (
                  <div
                    key={item.q}
                    className={`dh-faq-item${isOpen ? ' is-open' : ''}`}
                  >
                    <h3>
                      <button
                        type='button'
                        aria-expanded={isOpen}
                        aria-controls={`gala-faq-${idx}`}
                        onClick={() =>
                          setOpenFaqIndices((prev) =>
                            prev.includes(idx)
                              ? prev.filter((i) => i !== idx)
                              : [...prev, idx],
                          )
                        }
                      >
                        <span>{item.q}</span>
                        <ChevronDown aria-hidden='true' />
                      </button>
                    </h3>
                    <div
                      id={`gala-faq-${idx}`}
                      className='dh-faq-answer'
                      inert={!isOpen}
                    >
                      <div>
                        <p>{item.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className='dh-footer'>
        <img
          src={`${GALA_ART}/song-chan-trang.webp`}
          alt=''
          aria-hidden='true'
          className='dh-footer-wave'
          loading='lazy'
          width={2560}
          height={620}
        />
        <div className='dh-footer-body'>
          <p className='dh-footer-title'>Hẹn gặp Quý vị tại đêm hội 7 năm</p>
          <p>{layout.event.theme}</p>
          <p className='dh-footer-org'>{layout.event.community}</p>
          <p className='dh-footer-account'>
            {layout.currentGuest ? (
              <>
                Đang đăng nhập: {layout.currentGuest.fullName} ·{' '}
                <button type='button' onClick={clearMemberToken}>
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                Hội viên ACTA?{' '}
                <Link href={memberLoginHref('/#seating-section')}>
                  Đăng nhập để giữ chỗ
                </Link>
              </>
            )}
          </p>
        </div>
      </footer>

      <div
        className={`dh-dock${navVisible && !seatingInView && !revealedInvitation ? ' is-visible' : ''}`}
      >
        {renderMainAction('dh-btn dh-btn-gold')}
      </div>

      {revealedInvitation && letterOn && (
        <GalaInvitationRevealModal
          invitation={revealedInvitation}
          open={Boolean(revealedInvitation)}
          onClose={() => setRevealedInvitation(null)}
        />
      )}
    </div>
  );
}
