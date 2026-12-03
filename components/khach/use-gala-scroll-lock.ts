'use client';

import { useEffect } from 'react';

/**
 * Khóa cuộn nền khi mở hộp thoại Gala, trên đúng phần tử đang cuộn trang
 * (`document.scrollingElement`) chứ không phải `body`. Trang social đặt
 * `overflow-x: hidden` cho `html` nên `html` tự cuộn: khóa `body` khi đó làm
 * trang co lại còn một màn hình và nhảy về đầu. Giữ chỗ thanh cuộn để nền không
 * xô sang ngang. Hộp thoại lồng nhau trả lại đúng giá trị trước đó của nhau.
 */
export function useGalaScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const root =
      (document.scrollingElement as HTMLElement | null) ??
      document.documentElement;
    const prevOverflow = root.style.overflow;
    const prevGutter = root.style.scrollbarGutter;
    if (root.scrollHeight > root.clientHeight) {
      root.style.scrollbarGutter = 'stable';
    }
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = prevOverflow;
      root.style.scrollbarGutter = prevGutter;
    };
  }, [active]);
}
