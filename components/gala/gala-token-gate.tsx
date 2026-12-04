'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import axios from 'axios';
import { KeyRound, Loader2, LogOut } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { SUPER_ADMIN_ROLE, type AuthUser } from '@/lib/auth';
import {
  galaApiUrl,
  useGalaSession,
  type GalaCredentials,
} from '@/lib/session';

/** Người dùng hay copy kèm dấu ngoặc của JSON hoặc chữ "Bearer". */
function cleanToken(raw: string): string {
  return raw
    .trim()
    .replace(/^"accessToken"\s*:\s*/i, '')
    .replace(/^["']|["'],?$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

/** Đọc hạn của JWT để Ban tổ chức biết khi nào phải dán token mới. */
function tokenExpiry(token: string): Date | null {
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return typeof exp === 'number' ? new Date(exp * 1000) : null;
  } catch {
    return null;
  }
}

async function fetchCurrentUser(credentials: GalaCredentials) {
  const res = await axios.get<AuthUser>('/auth/current-user', {
    baseURL: credentials.apiUrl,
    timeout: 15_000,
    headers: { Authorization: `Bearer ${credentials.accessToken}` },
  });
  return res.data;
}

function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 403) {
      return 'Tài khoản này không phải Super admin ACTA nên không vào được trang quản lý.';
    }
    if (status === 401) {
      return 'Token không hợp lệ hoặc đã hết hạn. Lấy token mới từ admin.acta.vn.';
    }
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (status && typeof message === 'string') return message;
    if (status) return `Máy chủ trả lỗi ${status}. Vui lòng thử lại.`;
    return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  }
  return 'Không kiểm tra được token. Vui lòng thử lại.';
}

const fieldClass =
  'w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring';

function TokenForm() {
  const { setSession, signOutReason } = useGalaSession();
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Chạy thử trên máy (wrangler dev có GALA_DEV_LOGIN=1): vào thẳng, khỏi dán token.
  useEffect(() => {
    if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return;
    let cancelled = false;
    const apiUrl = galaApiUrl();
    axios
      .get<{ accessToken: string }>('/auth/dev-login', {
        baseURL: apiUrl,
        timeout: 5_000,
      })
      .then(async ({ data }) => {
        const credentials = { apiUrl, accessToken: data.accessToken };
        const user = await fetchCurrentUser(credentials);
        if (!cancelled) setSession(credentials, user);
      })
      .catch(() => {
        // Không bật chế độ thử: giữ ô dán token như bình thường.
      });
    return () => {
      cancelled = true;
    };
  }, [setSession]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const url = galaApiUrl();
    const accessToken = cleanToken(token);
    if (accessToken.split('.').length !== 3) {
      setError('Token chưa đúng dạng JWT (ba đoạn nối bằng dấu chấm).');
      return;
    }
    const expiry = tokenExpiry(accessToken);
    if (expiry && expiry.getTime() <= Date.now()) {
      setError('Token này đã hết hạn. Lấy token mới từ trang admin.');
      return;
    }
    setChecking(true);
    setError(null);
    const credentials = { apiUrl: url, accessToken };
    try {
      const user = await fetchCurrentUser(credentials);
      setToken('');
      setSession(credentials, user);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className='flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-8'>
      <form
        onSubmit={submit}
        className='w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-sm'
      >
        <div className='space-y-1.5'>
          <div className='flex items-center gap-2 text-primary'>
            <KeyRound className='size-5' aria-hidden />
            <h1 className='text-xl font-semibold'>Quản lý Đại hội ACTA</h1>
          </div>
          <p className='text-sm text-muted-foreground'>
            Dán token Super admin lấy từ admin.acta.vn để quản lý soát vé, sơ đồ
            bàn và gian hàng.
          </p>
        </div>

        {signOutReason && (
          <p
            className='rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-100'
            role='status'
          >
            {signOutReason}
          </p>
        )}

        <label className='block space-y-1.5'>
          <span className='text-sm font-medium'>Token admin (accessToken)</span>
          <input
            className={fieldClass}
            type='password'
            autoComplete='off'
            spellCheck={false}
            placeholder='eyJhbGciOi…'
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
          />
        </label>

        <details className='rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground'>
          <summary className='cursor-pointer font-medium text-foreground'>
            Lấy token ở đâu?
          </summary>
          <ol className='mt-2 list-decimal space-y-1 pl-5'>
            <li>Mở admin.acta.vn bằng tài khoản Super admin trên Chrome.</li>
            <li>
              Vào địa chỉ <code>admin.acta.vn/api/auth/session</code>.
            </li>
            <li>
              Copy giá trị của <code>accessToken</code> và dán vào ô trên.
            </li>
          </ol>
          <p className='mt-2'>
            Token chỉ lưu trên máy này. Dùng xong bấm “Xóa token”.
          </p>
        </details>

        {error && (
          <p className='text-sm text-destructive' role='alert'>
            {error}
          </p>
        )}

        <Button
          type='submit'
          className='h-11 w-full text-base'
          disabled={checking}
        >
          {checking && <Loader2 className='size-4 animate-spin' aria-hidden />}
          {checking ? 'Đang kiểm tra token…' : 'Vào trang soát vé'}
        </Button>
      </form>
    </main>
  );
}

function SessionBar() {
  const { credentials, user, clearSession } = useGalaSession();
  const [confirming, setConfirming] = useState(false);
  const expiry = credentials ? tokenExpiry(credentials.accessToken) : null;
  const role = user?.role === SUPER_ADMIN_ROLE ? 'Super admin' : 'Ban tổ chức';

  return (
    <div className='flex items-center justify-between gap-3 border-b bg-card px-4 py-2 text-sm'>
      <p className='min-w-0 flex-1 truncate text-muted-foreground'>
        <span className='font-medium text-foreground'>{user?.fullName}</span>
        {' · '}
        {role}
        {expiry && (
          <span className='hidden sm:inline'>
            {' · '}token hết hạn {expiry.toLocaleDateString('vi-VN')}
          </span>
        )}
      </p>
      <Button variant='outline' size='sm' onClick={() => setConfirming(true)}>
        <LogOut className='size-4' aria-hidden />
        Xóa token
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa token trên máy này?</AlertDialogTitle>
            <AlertDialogDescription>
              Muốn dùng lại phải dán token mới. Token vẫn còn hiệu lực ở nơi
              khác cho tới khi hết hạn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={() => clearSession()}>
              Xóa token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FullScreenMessage({ children }: { children: ReactNode }) {
  return (
    <main className='flex min-h-dvh items-center justify-center px-4 text-muted-foreground'>
      {children}
    </main>
  );
}

/** Chưa có token thì hiện ô dán; có rồi thì kiểm lại tài khoản rồi mở trang. */
export function GalaTokenGate({ children }: { children: ReactNode }) {
  const { credentials, user, setSession, clearSession } = useGalaSession();
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!credentials || user) return;
    let cancelled = false;
    setLoadError(null);
    fetchCurrentUser(credentials)
      .then((loaded) => {
        if (!cancelled) setSession(credentials, loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = axios.isAxiosError(err)
          ? err.response?.status
          : undefined;
        if (status === 401 || status === 403) {
          clearSession(describeError(err));
        } else {
          setLoadError(describeError(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [credentials, user, setSession, clearSession]);

  if (credentials === undefined) {
    return <FullScreenMessage>Đang tải…</FullScreenMessage>;
  }
  if (!credentials) return <TokenForm />;
  if (!user) {
    return (
      <FullScreenMessage>
        {loadError ? (
          <div className='space-y-3 text-center'>
            <p role='alert'>{loadError}</p>
            <div className='flex justify-center gap-2'>
              <Button onClick={() => window.location.reload()}>Thử lại</Button>
              <Button variant='outline' onClick={() => clearSession()}>
                Dán token khác
              </Button>
            </div>
          </div>
        ) : (
          'Đang kiểm tra token…'
        )}
      </FullScreenMessage>
    );
  }
  return (
    <>
      <SessionBar />
      {children}
    </>
  );
}
