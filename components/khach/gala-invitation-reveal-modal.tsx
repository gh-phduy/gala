'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Copy,
  Download,
  MapPin,
  RotateCcw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { GALA_DEFAULT_SLUG, galaEventApi } from '@/lib/khach/api';
import type { GalaInvitationView } from '@/types/gala-event.type';
import {
  formatGalaPhone,
  GALA_CARD_BACKGROUND,
  GALA_CARD_HEIGHT,
  GALA_CARD_WIDTH,
  getGalaHonorific,
  renderGalaInvitationCard,
} from './gala-invitation-card';
import { GALA_ART, GalaBanner } from './gala-ornaments';
import { useGalaScrollLock } from './use-gala-scroll-lock';

interface GalaInvitationRevealModalProps {
  invitation: GalaInvitationView;
  open: boolean;
  onClose?: () => void;
  /** Khi ở trang share /thiep/[slug], có thể ẩn nút đóng */
  allowClose?: boolean;
}

const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(
    'Luxury Palace, 171 Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh',
  );

/**
 * Vẽ thiệp thành ảnh. Bắt đầu ngay khi mở màn thư (phong bì còn đóng) để mở ra
 * là có thiệp, và chỉ vẽ lại khi nội dung trên thiệp thay đổi.
 */
function useInvitationCard(invitation: GalaInvitationView, open: boolean) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [card, setCard] = useState<string | null>(null);
  // Giữ ảnh gốc để chép thẳng vào bộ nhớ tạm, không phải tải lại từ link.
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const invitationRef = useRef(invitation);
  invitationRef.current = invitation;

  const contentKey = JSON.stringify([
    invitation.fullName,
    invitation.gender,
    invitation.actaCode,
    invitation.phoneNumber,
    invitation.seat,
  ]);

  useEffect(() => {
    if (!open || !rootRef.current) return;
    let active = true;
    let url = '';
    const styles = window.getComputedStyle(rootRef.current);
    const font = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;

    setCard(null);
    setCardBlob(null);
    setFailed(false);
    renderGalaInvitationCard(invitationRef.current, {
      sans: font('--font-gala-sans', '"Be Vietnam Pro", sans-serif'),
      script: font('--font-gala-script', '"Great Vibes", cursive'),
    })
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setCard(url);
        setCardBlob(blob);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, contentKey, attempt]);

  return {
    rootRef,
    card,
    cardBlob,
    failed,
    retry: () => setAttempt((value) => value + 1),
  };
}

/** Hai dải lụa và khung viền của màn thư chưa mở. */
function SealedBackdrop() {
  return (
    <>
      <img
        src={`${GALA_ART}/lua-goc.webp`}
        alt=''
        aria-hidden='true'
        className='gi-ribbon'
      />
      <img
        src={`${GALA_ART}/lua-goc.webp`}
        alt=''
        aria-hidden='true'
        className='gi-ribbon is-bottom'
      />
      <span className='dh-frame' aria-hidden='true' />
    </>
  );
}

/**
 * Mặt trước phong bì. Vẽ sẵn miệng chữ V: cắt bằng clip-path thì khi thư chuyển
 * động Edge và Chrome có lúc bỏ mất đường cắt.
 */
function EnvelopeFront() {
  return (
    <svg
      className='gi-envelope-front'
      viewBox='0 0 440 301'
      preserveAspectRatio='none'
      aria-hidden='true'
    >
      <defs>
        <linearGradient id='gi-front' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#fffaf0' />
          <stop offset='1' stopColor='#fdebc0' />
        </linearGradient>
      </defs>
      <path
        d='M0 0 220 163 440 0V287a14 14 0 0 1-14 14H14a14 14 0 0 1-14-14Z'
        fill='url(#gi-front)'
      />
      <path
        d='M0 0 220 163 440 0M4 296 143 106M436 296 297 106'
        fill='none'
        stroke='#d9a53c'
        strokeWidth='1.5'
      />
    </svg>
  );
}

/**
 * Khung chờ khi mở thư bằng link chia sẻ: đúng bố cục phong bì chưa mở, chỉ thay
 * tên khách và số ghế bằng vệt sáng, để thư tải xong hiện vào chỗ mà không nhảy.
 */
export function GalaInvitationSkeleton() {
  return (
    <div className='gi-modal' role='status' aria-live='polite'>
      <SealedBackdrop />
      <div className='flex min-h-full w-full items-center justify-center overflow-clip p-3 py-6 pb-20 sm:p-6'>
        <div className='gi-sealed'>
          <GalaBanner>Thư mời</GalaBanner>
          <p className='gi-sealed-label'>Trân trọng kính mời</p>
          <span className='gi-skel gi-skel-name' aria-hidden='true' />
          <div className='gi-envelope is-skeleton' aria-hidden='true'>
            <span className='gi-envelope-pocket'>
              <span
                className='gi-envelope-letter'
                style={{ backgroundImage: `url('${GALA_CARD_BACKGROUND}')` }}
              />
            </span>
            <EnvelopeFront />
            <span className='gi-envelope-flap' />
            <span className='gi-envelope-seal'>
              <img src='/logo.png' alt='' />
            </span>
          </div>
          <span className='gi-skel gi-skel-seat' aria-hidden='true' />
          <p>Đang mở thiệp mời của Quý vị…</p>
        </div>
      </div>
    </div>
  );
}

export function GalaInvitationRevealModal({
  invitation,
  open,
  onClose,
  allowClose = true,
}: GalaInvitationRevealModalProps) {
  const [phase, setPhase] = useState<'sealed' | 'opening' | 'revealed'>(
    'sealed',
  );
  const [copied, setCopied] = useState(false);
  const [imageCopied, setImageCopied] = useState(false);
  const { rootRef, card, cardBlob, failed, retry } = useInvitationCard(
    invitation,
    open,
  );
  const envelopeRef = useRef<HTMLButtonElement | null>(null);
  const letterRef = useRef<HTMLSpanElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  /** Chỗ lá thư đứng sau khi rút khỏi phong bì, để thiệp đi tiếp từ đó. */
  const letterRectRef = useRef<DOMRect | null>(null);

  const seatLabel = invitation.seat
    ? `Bàn ${String(invitation.seat.tableNo).padStart(2, '0')} · Ghế ${invitation.seat.seatNo}`
    : 'Khách mời đặc biệt';
  const fullFormalName = `${getGalaHonorific(invitation.gender)} ${invitation.fullName}`;
  const phoneDisplay = formatGalaPhone(invitation.phoneNumber);
  const cardAlt = [
    `Thư mời Đại hội ACTA 2026, trân trọng kính mời ${fullFormalName}`,
    seatLabel,
    phoneDisplay && `Điện thoại ${phoneDisplay}`,
    invitation.actaCode && `Mã ACTA ${invitation.actaCode.toUpperCase()}`,
    'Thứ Bảy 05/12/2026, 15:00 đến 21:00, Luxury Palace, 171 Nguyễn Thái Sơn, TP. Hồ Chí Minh',
  ]
    .filter(Boolean)
    .join('. ');

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/thiep/${invitation.slug}`
      : `/thiep/${invitation.slug}`;

  useEffect(() => {
    if (!open) return;
    setPhase('sealed');
  }, [open, invitation.id]);

  useGalaScrollLock(open);

  // Thiệp phóng to từ đúng chỗ lá thư vừa rút ra rồi về vị trí của nó.
  useLayoutEffect(() => {
    if (phase !== 'revealed') return;
    rootRef.current?.scrollTo(0, 0);
    const from = letterRectRef.current;
    letterRectRef.current = null;
    const el = cardRef.current;
    if (!from || !el) return;
    const to = el.getBoundingClientRect();
    el.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
        },
        { transformOrigin: '0 0', transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 700, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' },
    );
  }, [phase, rootRef]);

  if (!open) return null;

  const handleOpenEnvelope = () => {
    if (phase !== 'sealed') return;
    galaEventApi
      .recordInvitationOpen(invitation.slug, GALA_DEFAULT_SLUG)
      .catch(() => {});

    const envelope = envelopeRef.current;
    const letter = letterRef.current;
    if (
      !envelope ||
      !letter ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setPhase('revealed');
      return;
    }

    // Quãng đường tính theo màn hình thật: nắp mở ra vẫn đủ chỗ, phong bì trượt
    // hẳn ra ngoài và lá thư dừng ở giữa màn hình.
    const viewport = window.innerHeight;
    const box = envelope.getBoundingClientRect();
    const paper = letter.getBoundingClientRect();
    const flap = box.height * 0.62;
    const scale = Math.min(1, (viewport - 32) / paper.height);
    const settle =
      Math.max(16, (viewport - box.height - flap) / 2) + flap - box.top;
    const leave = viewport + flap + 80 - box.top;
    const rise = (viewport - paper.height * scale) / 2 - paper.top - leave;
    envelope.style.setProperty('--gi-settle', `${settle}px`);
    envelope.style.setProperty('--gi-leave', `${leave}px`);
    envelope.style.setProperty('--gi-rise', `${rise}px`);
    envelope.style.setProperty('--gi-scale', String(scale));
    setPhase('opening');
  };

  const handleLetterOut = () => {
    letterRectRef.current = letterRef.current?.getBoundingClientRect() ?? null;
    setPhase('revealed');
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Đã sao chép đường link thiệp mời của bạn!');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Không sao chép được link, vui lòng thử lại.');
    }
  };

  // Chép ảnh thiệp để dán thẳng vào khung chat Zalo. Phải gọi ngay trong lần bấm,
  // nên ảnh đã vẽ sẵn từ trước. Trình duyệt trong Zalo hay máy cũ có thể không
  // cho chép ảnh: khi đó chỉ người dùng tải thiệp về máy.
  const handleCopyImage = async () => {
    if (!cardBlob) return;
    const cannotCopy =
      'Máy này chưa cho sao chép ảnh. Vui lòng bấm "Tải thiệp về máy" rồi gửi ảnh qua Zalo.';
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      toast.error(cannotCopy);
      return;
    }
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ [cardBlob.type || 'image/png']: cardBlob }),
      ]);
      setImageCopied(true);
      toast.success(
        'Đã sao chép ảnh thiệp. Mở Zalo và dán vào khung chat để gửi.',
      );
      window.setTimeout(() => setImageCopied(false), 2500);
    } catch {
      toast.error(cannotCopy);
    }
  };

  // Thiệp vẽ chưa xong thì lá thư vẫn có nền thiệp, không bao giờ là giấy trắng.
  const paperStyle = failed
    ? undefined
    : { backgroundImage: `url('${GALA_CARD_BACKGROUND}')` };

  return (
    <div
      ref={rootRef}
      className={`gi-modal${phase === 'opening' ? ' is-opening' : ''}`}
      role='dialog'
      aria-modal='true'
      aria-label='Thư mời Đại hội ACTA 2026 & Tiệc mừng Hành trình 7 năm'
    >
      {phase !== 'revealed' && <SealedBackdrop />}

      {allowClose && onClose && (
        <button
          type='button'
          onClick={onClose}
          className='gi-close'
          aria-label='Đóng thiệp mời'
        >
          <X aria-hidden='true' />
        </button>
      )}

      <div
        className={`flex min-h-full w-full items-center justify-center overflow-clip p-3 pb-20 sm:p-6 ${
          phase === 'revealed' && allowClose ? 'pt-[72px] lg:pt-6' : 'py-6'
        }`}
      >
        {phase !== 'revealed' ? (
          <div className='gi-sealed'>
            <GalaBanner>Thư mời</GalaBanner>
            <p className='gi-sealed-label'>Trân trọng kính mời</p>
            <p
              className={`dh-script${fullFormalName.length > 18 ? ' is-long' : ''}`}
            >
              {fullFormalName}
            </p>
            <button
              ref={envelopeRef}
              type='button'
              onClick={handleOpenEnvelope}
              className='gi-envelope'
              aria-label='Mở thư mời'
            >
              <span className='gi-envelope-pocket' aria-hidden='true'>
                <span
                  ref={letterRef}
                  className='gi-envelope-letter'
                  style={paperStyle}
                  onAnimationEnd={handleLetterOut}
                >
                  {card && (
                    <img
                      src={card}
                      alt=''
                      width={GALA_CARD_WIDTH}
                      height={GALA_CARD_HEIGHT}
                    />
                  )}
                </span>
              </span>
              <EnvelopeFront />
              <span className='gi-envelope-flap' aria-hidden='true' />
              <span className='gi-envelope-seal'>
                <img src='/logo.png' alt='' />
              </span>
            </button>
            <p className='gi-sealed-seat'>{seatLabel}</p>
            <p>Chạm vào phong bì để mở thư</p>
          </div>
        ) : (
          <div className='flex w-full max-w-[490px] flex-col items-center lg:max-w-[870px] lg:flex-row lg:items-center lg:justify-center lg:gap-8'>
            <div ref={cardRef} className='gi-card' style={paperStyle}>
              {card && (
                <img
                  src={card}
                  alt={cardAlt}
                  decoding='sync'
                  width={GALA_CARD_WIDTH}
                  height={GALA_CARD_HEIGHT}
                />
              )}
              {failed && (
                <div className='gi-card-error' role='alert'>
                  <p>Chưa tạo được ảnh thiệp. Vui lòng kiểm tra mạng.</p>
                  <button
                    type='button'
                    onClick={retry}
                    className='dh-btn dh-btn-navy'
                  >
                    Thử lại
                  </button>
                </div>
              )}
              {!card && !failed && (
                <p className='gi-card-wait' role='status'>
                  Đang tạo thiệp…
                </p>
              )}
            </div>

            {/* Thanh nút: dính đáy trên mobile, cột bên phải trên desktop */}
            <div className='gi-panel'>
              <div className='gi-panel-info'>
                <h2>Thiệp của Quý vị</h2>
                <p>Lưu thiệp về máy để đưa ra khi vào cửa.</p>
              </div>

              {card ? (
                <a
                  href={card}
                  download={`Thiep-Moi-ACTA-2026-${invitation.ticketCode}.png`}
                  className='dh-btn dh-btn-gold dh-btn-lg'
                >
                  <Download aria-hidden='true' />
                  Tải thiệp về máy
                </a>
              ) : (
                <button
                  type='button'
                  disabled
                  className='dh-btn dh-btn-gold dh-btn-lg'
                >
                  <Download aria-hidden='true' />
                  {failed ? 'Chưa có thiệp để tải' : 'Đang tạo thiệp…'}
                </button>
              )}

              <button
                type='button'
                onClick={handleCopyImage}
                disabled={!cardBlob}
                className='dh-btn dh-btn-line gi-copy-image'
              >
                {imageCopied ? (
                  <Check aria-hidden='true' />
                ) : (
                  <ClipboardCopy aria-hidden='true' />
                )}
                {imageCopied ? 'Đã chép ảnh' : 'Sao chép ảnh'}
              </button>

              <div className='gi-panel-actions'>
                <button
                  type='button'
                  onClick={handleCopyShareLink}
                  className='dh-btn dh-btn-line'
                >
                  {copied ? (
                    <Check aria-hidden='true' />
                  ) : (
                    <Copy aria-hidden='true' />
                  )}
                  {copied ? 'Đã chép' : 'Chép link'}
                </button>
                <a
                  href={MAPS_URL}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='dh-btn dh-btn-line'
                >
                  <MapPin aria-hidden='true' />
                  Chỉ đường
                </a>
              </div>

              <div className='gi-panel-links'>
                <button type='button' onClick={() => setPhase('sealed')}>
                  <RotateCcw aria-hidden='true' />
                  Gấp thư, mở lại
                </button>
                {allowClose && onClose && (
                  <button type='button' onClick={onClose}>
                    Về sơ đồ bàn
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
