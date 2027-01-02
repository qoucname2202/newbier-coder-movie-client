/**
 * @file pages/auth/login.tsx
 */
import { useState, useEffect, useRef, useCallback, useSyncExternalStore, ChangeEvent, FormEvent, MouseEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { signIn } from 'next-auth/react';
import { toast, ToastContainer } from 'react-toastify';
import { useAuth, type AuthResult } from '@/context/AuthContext';
import { getMemoryAccessToken } from '@/utils/accessTokenStore';
import { isSessionTerminated } from '@/auth/authToken';
import { AUTH_CONFIG } from '@/config/authConfig';
import styles from '@/styles/Login.module.css';
import type { NextPage } from 'next';
import type { ReactElement } from 'react';

import {
  FaRegEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
  FaExclamationCircle,
  FaCheckCircle,
  FaSpinner
} from 'react-icons/fa';

/**
 * The delays between the automatic retries, in milliseconds.
 *
 * The backend is hosted on the free tier of Render, so a cold start can
 * take a while. The delays grow after every attempt, so the server is not
 * hammered while it is booting.
 */
const SERVER_RETRY_DELAYS_MS = [3000, 6000, 12000, 20000, 30000];

const emptySubscribe = (): (() => void) => () => {};

const Login: NextPage & { getLayout?: (page: ReactElement) => ReactElement } = () => {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const router = useRouter();
  const { login, isAuthenticated, loading: authLoading, user } = useAuth();
  const t = AUTH_CONFIG.login;

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);
  const [isEmailEditable, setIsEmailEditable] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [rememberMe, setRememberMe] = useState<boolean>(false);
  const [artworkSrc, setArtworkSrc] = useState<string>(
    AUTH_CONFIG.artwork?.defaultLoginImage || AUTH_CONFIG.defaultLoginArtwork
  );

  // The state of the "the server is still starting" flow.
  const [serverStarting, setServerStarting] = useState<boolean>(false);
  const [serverRetryAttempt, setServerRetryAttempt] = useState<number>(0);
  const [serverRetryFailed, setServerRetryFailed] = useState<boolean>(false);
  // The retry timer, so it can be cancelled when the component unmounts or
  // when the user leaves the page.
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The attempt counter, so the automatic retry knows when to stop.
  const retryCountRef = useRef<number>(0);
  // The retry scheduler, kept in a ref so it can call itself recursively.
  const scheduleRetryRef = useRef<((attempt: number) => void) | null>(null);
  // The credentials of the form, mirrored into refs so the automatic retry
  // always uses the latest values.
  const emailRef = useRef<string>('');
  const passwordRef = useRef<string>('');
  const rememberMeRef = useRef<boolean>(false);

  // Re-hydrate the remember-me checkbox from localStorage so the choice
  // persists across visits when the user previously opted in.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setRememberMe(localStorage.getItem('remember_me') === '1');
    } catch {
      /* localStorage may be disabled */
    }
  }, []);

  // If the visitor is already authenticated, send them straight to the
  // post-login destination so the Login form is never shown to a logged-in
  // user. We wait for `authLoading` to settle so we never redirect based on
  // a stale null user before the auth context finishes restoring the
  // session.
  useEffect(() => {
    if (authLoading) return;
    if (isSessionTerminated()) return;
    // CRITICAL: Only redirect away from login if user actually has an active access token!
    // A stale user in storage without access token must stay on login.
    if (!isAuthenticated || !getMemoryAccessToken()) return;
    if (typeof window === 'undefined') return;
    const redirectQuery = router.query.redirect;
    const redirectUrl =
      typeof redirectQuery === 'string' && redirectQuery ? redirectQuery : '/';
    if (redirectUrl.startsWith('/auth/login')) return;
    router.replace(redirectUrl);
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (router.query.registered) {
      setMessage(t.notifications.registeredSuccess);
    }
  }, [router.query, t.notifications.registeredSuccess]);

  // Cancels the pending retry when the component unmounts.
  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  /**
   * Performs ONE login attempt.
   *
   * It is separated from `handleLogin` so the automatic retry (used when the
   * backend is still starting) can call exactly the same code path.
   *
   * @returns The result of the login.
   */
  const attemptLogin = useCallback(async (): Promise<AuthResult> => {
    // The credentials are read from the refs, so a retry that fires after the
    // component re-rendered always uses the latest values (and never a
    // stale closure).
    const identifier = (emailRef.current ?? '').trim();
    const result = await login({
      username: identifier,
      email: identifier,
      password: passwordRef.current,
      rememberMe: rememberMeRef.current
    });

    if (result.success) {
      setServerStarting(false);
      setServerRetryFailed(false);
      setMessage(t.notifications.loginSuccess);
      toast.success(t.notifications.loginSuccess, {
        toastId: 'login-success-toast',
        position: 'top-right',
        autoClose: 2000,
        theme: 'dark'
      });
      setTimeout(() => {
        const redirectQuery = router.query.redirect;
        const redirectUrl =
          typeof redirectQuery === 'string' && redirectQuery ? redirectQuery : '/';
        router.push(redirectUrl);
      }, 800);
    }

    return result;
  }, [login, router, t.notifications.loginSuccess]);

  // The credentials are mirrored into refs, so the retry always uses the
  // values that are currently in the form.
  useEffect(() => {
    emailRef.current = email;
    passwordRef.current = password;
    rememberMeRef.current = rememberMe;
  }, [email, password, rememberMe]);

  /**
   * Schedules the next automatic attempt.
   *
   * The delays grow after every attempt, so the backend is not hammered
   * while it is booting. When every delay is used, the retry stops and the
   * user is invited to try again by hand.
   *
   * The function is kept in a ref, so it can call itself without the
   * "accessed before it is declared" problem of a recursive `useCallback`.
   *
   * @param attempt - The number of the attempt that just failed (1-based).
   */
  const scheduleRetry = useCallback((attempt: number): void => {
    const delay = SERVER_RETRY_DELAYS_MS[attempt - 1];

    if (!delay) {
      setServerRetryFailed(true);
      setServerStarting(false);
      setIsLoading(false);
      setError('Máy chủ phản hồi chậm hoặc đang khởi động. Quý khách vui lòng thử kết nối lại sau ít phút.');
      return;
    }

    setServerRetryAttempt(attempt);
    setServerStarting(true);

    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      void (async () => {
        setIsLoading(true);
        try {
          const result = await attemptLogin();
          if (!result.success && result.serverStarting) {
            retryCountRef.current = attempt + 1;
            scheduleRetryRef.current?.(attempt + 1);
            return;
          }
          if (!result.success) {
            setServerStarting(false);
            setServerRetryFailed(false);
            setError(result.error || t.validation.invalidCredentials);
          }
        } catch (err) {
          const e = err as { code?: string; message?: string };
          if (e?.code === 'SERVER_STARTING') {
            retryCountRef.current = attempt + 1;
            scheduleRetryRef.current?.(attempt + 1);
            return;
          }
          setServerStarting(false);
          setServerRetryFailed(false);
          setError(e?.message || t.validation.invalidCredentials);
        } finally {
          setIsLoading(false);
        }
      })();
    }, delay);
  }, [attemptLogin, t.validation.invalidCredentials]);

  // The retry function is also kept in a ref, so the recursive call inside
  // it does not depend on the declaration order.
  useEffect(() => {
    scheduleRetryRef.current = scheduleRetry;
  }, [scheduleRetry]);

  const handleLogin = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setError('');
    setMessage('');

    const trimmedEmail = email.trim();
    const nextFieldErrors: { email?: string; password?: string } = {};

    if (!trimmedEmail) {
      nextFieldErrors.email = (t.validation as Record<string, string>)?.requiredEmail || 'Vui lòng nhập email hoặc tên đăng nhập';
    }
    if (!password) {
      nextFieldErrors.password = (t.validation as Record<string, string>)?.requiredPassword || 'Vui lòng nhập mật khẩu';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});

    // A new attempt starts a new retry cycle.
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryCountRef.current = 0;
    setServerRetryFailed(false);

    try {
      if (isLoading || serverStarting) return;
      setIsLoading(true);
      const result = await attemptLogin();

      if (result.success) return;

      // The backend did not answer: it is still starting. The notice is
      // shown and the login is retried automatically.
      if (result.serverStarting) {
        setServerStarting(true);
        setError('');
        retryCountRef.current = 1;
        scheduleRetry(1);
        return;
      }

      setServerStarting(false);
      setError(result.error || t.validation.invalidCredentials || t.validation.wrongPassword);
    } catch (apiError) {
      const err = apiError as Error & { code?: string };
      if (err.code === 'SERVER_STARTING') {
        setServerStarting(true);
        setError('');
        retryCountRef.current = 1;
        scheduleRetry(1);
        return;
      }
      if (err.message?.includes('Failed to fetch')) {
        setError(t.validation.serverError);
      } else {
        setError(err.message || t.validation.invalidCredentials || t.validation.wrongPassword);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    try {
      setSocialLoading('google');
      setError('');
      const redirectQuery = router.query.redirect;
      const redirectUrl =
        typeof redirectQuery === 'string' && redirectQuery ? redirectQuery : '/';

      const result = await signIn('google', {
        callbackUrl: redirectUrl,
        redirect: false
      });

      if (result?.error) {
        setError(`${t.social.googleFailed}: ${result.error}`);
      } else if (result?.url) {
        router.push(result.url);
      }
    } catch (err) {

      setError(t.social.googleConnectError);
    } finally {
      setSocialLoading(null);
    }
  };

  const handleGithubSignIn = async (): Promise<void> => {
    try {
      setSocialLoading('github');
      setError('');
      const redirectQuery = router.query.redirect;
      const redirectUrl =
        typeof redirectQuery === 'string' && redirectQuery ? redirectQuery : '/';

      const result = await signIn('github', {
        callbackUrl: redirectUrl,
        redirect: false
      });

      if (result?.error) {
        setError(t.social.githubDisabled);
      } else if (result?.url) {
        router.push(result.url);
      }
    } catch (err) {
      const _ = err;
      setError(t.social.githubUpdating);
    } finally {
      setSocialLoading(null);
    }
  };

  const handleLinkedinSignIn = (): void => {
    setError(t.social.linkedinUpdating);
  };

  const handleEmailChange = (e: ChangeEvent<HTMLInputElement>): void => {
    setEmail(e.target.value);
    if (fieldErrors.email) {
      setFieldErrors((prev) => ({ ...prev, email: undefined }));
    }
    if (error) setError('');
  };

  const handlePasswordChange = (e: ChangeEvent<HTMLInputElement>): void => {
    setPassword(e.target.value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (error) setError('');
  };

  const handleEmailBlur = (): void => {
    if (!email.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        email: (t.validation as Record<string, string>)?.requiredEmail || 'Vui lòng nhập email hoặc tên đăng nhập'
      }));
    }
  };

  const handlePasswordBlur = (): void => {
    if (!password) {
      setFieldErrors((prev) => ({
        ...prev,
        password: (t.validation as Record<string, string>)?.requiredPassword || 'Vui lòng nhập mật khẩu'
      }));
    }
  };
  const toggleShowPassword = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    setShowPassword((p) => !p);
  };
  const handleArtworkError = (): void => {
    if (artworkSrc !== '/img/chantay.jpg') setArtworkSrc('/img/chantay.jpg');
  };

  // Show a short loading state while the auth context finishes restoring
  // an existing session, or when we are about to redirect a logged-in user
  // away from this page. This prevents the Login form from flashing on
  // top of an already-authenticated session.
  if (!isClient) {
    return <div className={styles.pageShell} />;
  }

  if (authLoading || (isAuthenticated && !!user)) {
    return (
      <div className={styles.pageShell} suppressHydrationWarning>
        <Head>
          <title>Đăng nhập | xomphim</title>
          <meta name="description" content={t.meta.description} />
        </Head>
        <div
          aria-hidden="true"
          className={styles.bgImageLayer}
          style={{ backgroundImage: 'url("/img/background/bg-more-movie.jpg")' }}
        />
        <div aria-hidden="true" className={styles.bgTintLayer} />
        <div aria-hidden="true" className={styles.bgGradientLayer} />
        <main className={styles.mainContainer}>
          <div className={styles.authCard} suppressHydrationWarning>
            <div className={styles.brandHeader}>
              <h1 className={styles.brandTitle}>
                xom<span className={styles.brandTitleAccent}>phim</span>
              </h1>
              <p className={styles.brandSubtitle}>Đang khôi phục phiên đăng nhập…</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const canSubmit = Boolean(email.trim() && password) && !isLoading && !serverStarting;

  return (
    <div className={styles.pageShell} suppressHydrationWarning>
      <Head>
        <title>Đăng nhập | xomphim</title>
        <meta name="description" content={t.meta.description} />
      </Head>

      <ToastContainer position="top-right" autoClose={4000} theme="dark" hideProgressBar={false} />

      {/* Background layers */}
      <div
        aria-hidden="true"
        className={styles.bgImageLayer}
        style={{ backgroundImage: 'url("/img/background/bg-more-movie.jpg")' }}
      />
      <div aria-hidden="true" className={styles.bgTintLayer} />
      <div aria-hidden="true" className={styles.bgGradientLayer} />
      <div aria-hidden="true" className={styles.bgGridLayer} />
      <div aria-hidden="true" className={`${styles.ambientGlow} ${styles.ambientGlowRed}`} />
      <div aria-hidden="true" className={`${styles.ambientGlow} ${styles.ambientGlowBlue}`} />

      <main className={styles.mainContainer}>
        <div className={styles.authCard}>
          {/* Brand Header */}
          <div className={styles.brandHeader}>
            <Link href="/" className={styles.brandLink} aria-label="Xóm Phim">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/img/logo/xom-phim.png"
                alt="Xóm Phim"
                className={styles.brandLogoImg}
              />
            </Link>
            <div className={styles.brandBadge}>
              <span className={styles.brandBadgeDot} aria-hidden="true" />
              <span>Rạp phim trực tuyến HD &amp; Vietsub</span>
            </div>
            <p className={styles.brandSubtitle}>
              Cùng thưởng thức những bộ phim tuyệt vời nhất.
            </p>
          </div>

          <form className={styles.form} onSubmit={handleLogin} autoComplete="off" noValidate>
            {/* Email / Username */}
            <div className={styles.fieldGroup}>
              <label htmlFor="login-account" className={styles.fieldLabel}>
                Tài khoản
              </label>
              <div className={`${styles.fieldBox} ${fieldErrors.email ? styles.fieldBoxError : ''}`}>
                <span className={styles.fieldIcon} aria-hidden="true">
                  <FaRegEnvelope />
                </span>
                <input
                  type="text"
                  name="account_identifier"
                  id="login-account"
                  className={styles.inputControl}
                  placeholder="Email hoặc Tên đăng nhập"
                  value={email}
                  onChange={handleEmailChange}
                  onFocus={() => setIsEmailEditable(true)}
                  onBlur={handleEmailBlur}
                  readOnly={!isEmailEditable}
                  disabled={isLoading || serverStarting}
                  autoComplete="off"
                  required
                />
              </div>
              {fieldErrors.email && (
                <div className={styles.fieldErrorMsg} role="alert">
                  <FaExclamationCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.email}</span>
                </div>
              )}
            </div>

            {/* Password */}
            <div className={styles.fieldGroup}>
              <label htmlFor="login-password" className={styles.fieldLabel}>
                Mật khẩu
              </label>
              <div className={`${styles.fieldBox} ${fieldErrors.password || error ? styles.fieldBoxError : ''}`}>
                <span className={styles.fieldIcon} aria-hidden="true">
                  <FaLock />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  id="login-password"
                  className={styles.inputControl}
                  placeholder="Mật khẩu"
                  value={password}
                  onChange={handlePasswordChange}
                  onBlur={handlePasswordBlur}
                  disabled={isLoading || serverStarting}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={toggleShowPassword}
                  aria-label={showPassword ? t.accessibility.hidePassword : t.accessibility.showPassword}
                  title={showPassword ? t.accessibility.hidePassword : t.accessibility.showPassword}
                >
                  {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                </button>
              </div>
              {fieldErrors.password && (
                <div className={styles.fieldErrorMsg} role="alert">
                  <FaExclamationCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.password}</span>
                </div>
              )}
            </div>

            {/* Remember Me + Forgot Password */}
            <div className={styles.metaRow}>
              <label className={styles.rememberLabel} htmlFor="login-remember">
                <input
                  type="checkbox"
                  id="login-remember"
                  className={styles.rememberCheckbox}
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isLoading || serverStarting}
                  aria-label={t.remember.ariaLabel}
                />
                <span>{t.remember.label}</span>
              </label>

              <Link href="/auth/forgot-password" className={styles.forgotLink}>
                Quên mật khẩu?
              </Link>
            </div>

            {error && (
              <div className={styles.alertError} role="alert">
                <FaExclamationCircle size={14} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {message && (
              <div className={styles.alertSuccess} role="status">
                <FaCheckCircle size={14} aria-hidden="true" />
                <span>{message}</span>
              </div>
            )}

            {/* Submit Button */}
            <div className={styles.submitWrap}>
              <button
                type="submit"
                id="login-submit"
                className={`${styles.submitBtn} ${!canSubmit ? styles.submitBtnMuted : ''}`}
                disabled={isLoading || serverStarting}
              >
                <span aria-hidden="true" className={styles.submitShine} />
                {isLoading || serverStarting ? (
                  <span className={styles.btnLoadingContent}>
                    <FaSpinner className={styles.spinner} size={14} aria-hidden="true" />
                    <span>Đang xử lý...</span>
                  </span>
                ) : (
                  <span>Đăng nhập ngay</span>
                )}
              </button>
            </div>
          </form>

          <div className={styles.cardFooterNote}>
            <span className={styles.cardFooterLine} aria-hidden="true" />
            <span>Đăng nhập an toàn • Trải nghiệm không giới hạn</span>
            <span className={styles.cardFooterLine} aria-hidden="true" />
          </div>

          {/* Preserved legacy social handlers */}
          <div style={{ display: 'none' }} aria-hidden>
            <button type="button" onClick={() => void handleGoogleSignIn()} disabled={socialLoading === 'google'}>
              Google
            </button>
            <button type="button" onClick={handleGithubSignIn}>GitHub</button>
            <button type="button" onClick={handleLinkedinSignIn}>LinkedIn</button>
          </div>
        </div>
      </main>

      <div className={styles.bottomSpacer} />
    </div>
  );
};

// Bypasses root Layout navbar/footer to keep the split-screen view clean and full-bleed
(Login as NextPage & { getLayout?: (page: ReactElement) => ReactElement }).getLayout = (page) => page;

export default Login;
