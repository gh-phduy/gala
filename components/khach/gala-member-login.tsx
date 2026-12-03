'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { loginActaMember } from '@/lib/khach/api';
import {
  clearMemberToken,
  safeCallbackUrl,
  saveMemberToken,
  useMemberSession,
} from '@/lib/khach/member-session';
import { GalaEmblem } from './gala-ornaments';

/**
 * Hội viên ACTA đăng nhập ngay trên web Đại hội: gọi thẳng máy chủ ACTA, giữ
 * accessToken trên máy này rồi quay lại trang đang xem (thường là ghế đã chọn).
 */
export function GalaMemberLogin() {
  const id = useId();
  const searchParams = useSearchParams();
  const { isLoggedIn, ready } = useMemberSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const goBack = () => {
    window.location.assign(safeCallbackUrl(searchParams.get('callbackUrl')));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const user = username.trim();
    if (!user || password.trim().length < 6) {
      setError('Vui lòng nhập tài khoản và mật khẩu (ít nhất 6 ký tự).');
      return;
    }
    setPending(true);
    setError('');
    const result = await loginActaMember(user, password);
    if (result.ok && result.accessToken) {
      saveMemberToken(result.accessToken);
      setPassword('');
      goBack();
      return;
    }
    setPending(false);
    setError(result.message || 'Sai tài khoản hoặc mật khẩu.');
  };

  return (
    <div className='gala-page-shell dh-state dh-login'>
      <span className='dh-frame' aria-hidden='true' />
      <div className='dh-state-body dh-login-body'>
        <GalaEmblem className='dh-state-emblem dh-login-emblem' />
        <h1>Đăng nhập hội viên ACTA</h1>
        <p className='dh-login-lead'>
          Dùng tài khoản ACTA để giữ chỗ một chạm và nhận thiệp mang tên Quý vị.
        </p>

        {ready && isLoggedIn ? (
          <div className='st-card dh-login-card'>
            <p>Quý vị đang đăng nhập trên máy này.</p>
            <button
              type='button'
              className='dh-btn dh-btn-gold dh-btn-lg'
              onClick={goBack}
            >
              Quay lại trang Đại hội
            </button>
            <button
              type='button'
              className='dh-btn dh-btn-navy'
              onClick={clearMemberToken}
            >
              Đăng xuất
            </button>
          </div>
        ) : (
          <form className='st-form dh-login-card' onSubmit={submit} noValidate>
            <div className='st-field'>
              <label htmlFor={`${id}-user`} className='st-label'>
                Số điện thoại, email hoặc mã ACTA
              </label>
              <input
                id={`${id}-user`}
                type='text'
                autoComplete='username'
                autoCapitalize='none'
                spellCheck={false}
                placeholder='09xx xxx xxx hoặc VN-xxxxx'
                value={username}
                disabled={pending}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className='st-field'>
              <label htmlFor={`${id}-pass`} className='st-label'>
                Mật khẩu
              </label>
              <input
                id={`${id}-pass`}
                type='password'
                autoComplete='current-password'
                value={password}
                disabled={pending}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className='st-alert' role='alert'>
                <p>{error}</p>
              </div>
            )}

            <button
              type='submit'
              className='dh-btn dh-btn-gold dh-btn-lg'
              disabled={pending}
            >
              {pending && <Loader2 className='is-spinning' aria-hidden='true' />}
              {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
            <p className='st-hint'>
              Chưa có tài khoản ACTA? Quay lại sơ đồ và chọn giữ chỗ cho khách
              mời, không cần tài khoản.
            </p>
          </form>
        )}

        <Link href='/' className='dh-login-back'>
          ← Về trang Đại hội
        </Link>
      </div>
    </div>
  );
}
