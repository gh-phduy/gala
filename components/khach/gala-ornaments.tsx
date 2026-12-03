import type { ReactNode } from 'react';

export const GALA_ART = '/dai-hoi-5-12/hoa-tiet';

/** Vạch vàng – hình thoi – vạch vàng, lấy từ thư mời. */
export function GalaDivider({ className = '' }: { className?: string }) {
  return (
    <span className={`dh-divider ${className}`} aria-hidden='true'>
      <i />
    </span>
  );
}

/** Băng rôn vàng chữ xanh navy. */
export function GalaBanner({ children }: { children: ReactNode }) {
  return (
    <p className='dh-banner'>
      <img
        src={`${GALA_ART}/bang-ron.webp`}
        alt=''
        aria-hidden='true'
        width={1000}
        height={242}
      />
      <span>{children}</span>
    </p>
  );
}

/** Số 7 dập nổi trong vòng nguyệt quế. */
export function GalaEmblem({ className = '' }: { className?: string }) {
  return (
    <div
      className={`dh-emblem ${className}`}
      role='img'
      aria-label='Kỷ niệm 7 năm'
    >
      <img
        src={`${GALA_ART}/nguyet-que.webp`}
        alt=''
        className='dh-emblem-laurel'
        width={1200}
        height={768}
      />
      <span className='dh-emblem-seven'>
        <img src={`${GALA_ART}/so-7.webp`} alt='' width={720} height={800} />
        <i aria-hidden='true' />
      </span>
    </div>
  );
}

/** Màn hình chờ dùng chung cho trang sự kiện và trang thiệp cá nhân. */
export function GalaLoadingScreen({ message }: { message: string }) {
  return (
    <div className='gala-page-shell dh-state' role='status'>
      <span className='dh-frame' aria-hidden='true' />
      <div className='dh-state-body'>
        <GalaEmblem className='dh-state-emblem' />
        <p>{message}</p>
      </div>
    </div>
  );
}
