'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { GALA_DEFAULT_SLUG, galaEventApi } from '@/lib/khach/api';
import type { GalaInvitationView } from '@/types/gala-event.type';
import {
  GalaInvitationRevealModal,
  GalaInvitationSkeleton,
} from './gala-invitation-reveal-modal';

/**
 * Đường dẫn chia sẻ là `/thiep/<slug>`; Worker chuyển sang `/thiep?ma=<slug>`
 * vì trang tĩnh không có tham số động (router của Next sẽ báo 404 nếu giữ
 * nguyên đường dẫn). Vẫn đọc dạng cũ phòng khi mở thẳng file tĩnh.
 */
function readInvitationSlug(): string {
  const fromQuery = new URLSearchParams(window.location.search).get('ma');
  if (fromQuery) return fromQuery.trim();
  const match = /^\/thiep\/([^/?#]+)\/?$/.exec(window.location.pathname);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return '';
  }
}

const NOT_FOUND = {
  title: 'Không tìm thấy thiệp mời',
  text: 'Không tìm thấy thiệp mời này hoặc đường dẫn không hợp lệ.',
};

/** Trang thiệp chia sẻ (trước là /dai-hoi-5-12/thiep/[slug] của acta-social). */
export function GalaPersonalInvitation() {
  const [invitation, setInvitation] = useState<GalaInvitationView | null>(null);
  const [error, setError] = useState<{ title: string; text: string } | null>(
    null,
  );

  useEffect(() => {
    const invitationSlug = readInvitationSlug();
    if (!invitationSlug) {
      setError(NOT_FOUND);
      return;
    }
    galaEventApi
      .getPublicInvitation(invitationSlug, GALA_DEFAULT_SLUG)
      .then(setInvitation)
      .catch(() => setError(NOT_FOUND));
  }, []);

  if (error) {
    return (
      <div className='gala-page-shell dh-state'>
        <span className='dh-frame' aria-hidden='true' />
        <div className='dh-state-body'>
          <h1>{error.title}</h1>
          <p>{error.text}</p>
          <Link href='/' className='dh-btn dh-btn-gold'>
            Xem trang Đại hội
          </Link>
        </div>
      </div>
    );
  }

  if (!invitation) {
    return <GalaInvitationSkeleton />;
  }

  // Super admin đang tắt thư mời: không mở thư, chỗ ngồi vẫn giữ nguyên.
  if (invitation.event.invitationEnabled === false) {
    return (
      <div className='gala-page-shell dh-state'>
        <span className='dh-frame' aria-hidden='true' />
        <div className='dh-state-body'>
          <h1>Thư mời đang tạm đóng</h1>
          <p>
            {invitation.seat
              ? `Chỗ của Quý vị vẫn được giữ: Bàn ${String(invitation.seat.tableNo).padStart(2, '0')} · Ghế ${invitation.seat.seatNo}.`
              : 'Chỗ ngồi của Quý vị vẫn được giữ nguyên.'}{' '}
            Ban tổ chức sẽ mở lại thư mời sớm.
          </p>
          <Link href='/' className='dh-btn dh-btn-gold'>
            Xem trang Đại hội
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className='gala-page-shell'>
      <GalaInvitationRevealModal
        invitation={invitation}
        open={true}
        allowClose={false}
      />
    </div>
  );
}
