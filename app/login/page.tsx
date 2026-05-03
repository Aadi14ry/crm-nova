'use client';

import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
} from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type PasswordTone = 'idle' | 'weak' | 'medium' | 'strong';

function getPasswordSignal(password: string): {
  tone: PasswordTone;
  label: string;
  helper: string;
  bars: number;
} {
  const length = password.length;

  if (!length) {
    return {
      tone: 'idle',
      label: 'Awaiting input',
      helper: 'Start typing your password to activate live security feedback.',
      bars: 0,
    };
  }

  if (length < 6) {
    return {
      tone: 'weak',
      label: 'Building security',
      helper: 'Add more characters for stronger account protection.',
      bars: Math.min(12, Math.max(3, length + 1)),
    };
  }

  if (length < 10) {
    return {
      tone: 'medium',
      label: 'Good coverage',
      helper: 'Strong progress. Continue for a highly resilient passphrase.',
      bars: Math.min(12, length + 2),
    };
  }

  return {
    tone: 'strong',
    label: 'Excellent security',
    helper: 'Great password depth detected. You are ready to sign in securely.',
    bars: 12,
  };
}

function extractAuthErrorCodeFromUrl(url: string | null | undefined) {
  if (!url) {
    return undefined;
  }

  try {
    const parsed = new URL(url, 'http://localhost');
    const code = parsed.searchParams.get('error')?.trim();
    return code || undefined;
  } catch {
    return undefined;
  }
}

function resolveAuthErrorMessage(errorCode: string | null | undefined) {
  if (!errorCode) {
    return '';
  }

  if (errorCode === 'CredentialsSignin') {
    return 'Invalid email/username or password';
  }

  if (errorCode === 'AuthServiceError') {
    return 'Authentication service is temporarily unavailable. Please try again.';
  }

  return 'Sign in failed. Please try again.';
}

function LoginContent() {
  const searchParams = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const panelControls = useAnimationControls();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  useEffect(() => {
    // Force blank fields on page load to avoid browser-autofilled credentials being shown.
    setEmail('');
    setPassword('');
  }, []);

  const callbackUrl = searchParams.get('callbackUrl') || '/';
  const loginReason = searchParams.get('reason');
  const authErrorCode = searchParams.get('error');

  const authErrorMessage = resolveAuthErrorMessage(authErrorCode);

  const activeErrorMessage = error || authErrorMessage;
  const passwordSignal = useMemo(() => getPasswordSignal(password), [password]);

  const signalTheme =
    passwordSignal.tone === 'strong'
      ? {
          container: 'border-emerald-300/30 bg-emerald-300/10',
          label: 'text-emerald-200',
          helper: 'text-emerald-100/90',
          activeBar: 'from-emerald-300 to-emerald-500',
        }
      : passwordSignal.tone === 'medium'
        ? {
            container: 'border-sky-300/30 bg-sky-300/10',
            label: 'text-sky-200',
            helper: 'text-sky-100/90',
            activeBar: 'from-sky-300 to-cyan-500',
          }
        : passwordSignal.tone === 'weak'
          ? {
              container: 'border-amber-300/30 bg-amber-300/10',
              label: 'text-amber-200',
              helper: 'text-amber-100/90',
              activeBar: 'from-amber-200 to-orange-400',
            }
          : {
              container: 'border-white/10 bg-white/[0.03]',
              label: 'text-slate-300',
              helper: 'text-slate-400',
              activeBar: 'from-slate-300/60 to-slate-500/60',
            };

  const triggerErrorAnimation = async () => {
    if (shouldReduceMotion) {
      return;
    }

    await panelControls.start({
      x: [0, -10, 9, -7, 5, 0],
      transition: { duration: 0.45, ease: 'easeInOut' },
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!email.trim() || !password || isLoading || isSuccess) {
      return;
    }

    setError('');
    setIsLoading(true);
    setIsSuccess(false);

    try {
      const normalizedEmail = email.trim();

      const signInResult = await Promise.race([
        signIn('credentials', {
          email: normalizedEmail,
          password,
          remember: rememberMe ? 'true' : 'false',
          redirect: false,
          callbackUrl,
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => {
            reject(new Error('Login request timed out. Please try again.'));
          }, 15000);
        }),
      ]);

      const signInResponseErrorCodeRaw =
        signInResult?.error ?? extractAuthErrorCodeFromUrl(signInResult?.url);
      const signInResponseErrorCode =
        signInResponseErrorCodeRaw && signInResponseErrorCodeRaw !== 'undefined'
          ? signInResponseErrorCodeRaw
          : undefined;

      if (!signInResult) {
        setError('Unable to complete sign in. Please try again.');
        await triggerErrorAnimation();
      } else if (signInResponseErrorCode) {
        setError(resolveAuthErrorMessage(signInResponseErrorCode));
        await triggerErrorAnimation();
      } else if (signInResult.ok) {
        const targetUrl =
          typeof signInResult.url === 'string' && signInResult.url.trim().length > 0
            ? signInResult.url
            : callbackUrl;

        const redirectErrorCode = extractAuthErrorCodeFromUrl(targetUrl);
        if (redirectErrorCode) {
          setError(resolveAuthErrorMessage(redirectErrorCode));
          await triggerErrorAnimation();
          return;
        }

        setIsSuccess(true);

        if (!shouldReduceMotion) {
          await new Promise((resolve) => {
            setTimeout(resolve, 850);
          });
        }

        window.location.assign(targetUrl);
        return;
      } else {
        setError('Sign in failed. Please verify credentials and retry.');
        await triggerErrorAnimation();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An error occurred. Please try again.';
      setError(message);
      await triggerErrorAnimation();
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const liveRegionMessage =
    error ||
    (isSuccess
      ? 'Sign in successful. Redirecting to your workspace.'
      : isLoading
        ? 'Signing in. Please wait.'
        : authErrorMessage ||
          (loginReason === 'session-expired' ? 'Your session expired. Please sign in again.' : ''));

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
      <div className="absolute inset-0">
        <Image
          src="/office.jpg"
          alt=""
          fill
          priority
          className="object-cover object-center opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/95 via-slate-950/85 to-cyan-950/85" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_18%,rgba(45,212,191,0.22),transparent_34%),radial-gradient(circle_at_84%_0%,rgba(56,189,248,0.28),transparent_38%),radial-gradient(circle_at_100%_100%,rgba(37,99,235,0.2),transparent_45%)]" />

        {!shouldReduceMotion && (
          <>
            <motion.div
              className="absolute -left-24 top-6 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl"
              animate={{
                x: [0, 28, -10, 0],
                y: [0, -18, 20, 0],
                scale: [1, 1.14, 0.96, 1],
              }}
              transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.div
              className="absolute -right-20 bottom-10 h-80 w-80 rounded-full bg-blue-500/20 blur-3xl"
              animate={{
                x: [0, -24, 10, 0],
                y: [0, 20, -18, 0],
                scale: [1, 1.16, 0.94, 1],
              }}
              transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.div
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '120px 120px',
              }}
              animate={{ backgroundPosition: ['0px 0px', '120px 120px'] }}
              transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
            />
          </>
        )}
      </div>

      <main className="relative z-10 flex min-h-screen items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
        <motion.section
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.55, ease: 'easeOut' }}
          className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-white/15 bg-slate-950/55 shadow-[0_32px_90px_-35px_rgba(8,47,73,0.95)] backdrop-blur-xl lg:grid-cols-[1.05fr_0.95fr]"
        >
          <div className="relative hidden min-h-[640px] flex-col justify-between overflow-hidden border-r border-white/10 p-10 lg:flex">
            <div className="absolute inset-0 bg-gradient-to-b from-cyan-400/10 via-transparent to-blue-500/15" />

            <div className="relative space-y-8">
              <h2 className="inline-flex bg-gradient-to-r from-cyan-200 via-sky-300 to-blue-200 bg-clip-text text-4xl font-black leading-none tracking-tight text-transparent drop-shadow-[0_6px_24px_rgba(56,189,248,0.28)]">
                NovaAxis
              </h2>

              <div className="space-y-4">
                <p className="inline-flex items-center gap-2 rounded-full border border-cyan-200/35 bg-cyan-300/10 px-3 py-1 text-xs font-medium tracking-wide text-cyan-100">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Enterprise Secure Access
                </p>
                <h1 className="text-4xl font-semibold leading-tight text-white">
                  Welcome back to your NovaAxis workspace
                </h1>
                <p className="max-w-md text-sm leading-relaxed text-slate-200/85">
                  Sign in to continue managing users, conversations, analytics, and operations from a
                  single production-ready platform.
                </p>
              </div>
            </div>

            <div className="relative grid gap-4">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/80">Security</p>
                <p className="mt-2 text-sm text-white/90">
                  Live feedback states and protected credential workflow aligned with your current auth
                  policy.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/80">Performance</p>
                <p className="mt-2 text-sm text-white/90">
                  Responsive interface optimized for desktop and mobile without changing backend
                  authentication logic.
                </p>
              </div>
            </div>
          </div>

          <motion.div
            animate={panelControls}
            className="relative flex min-h-[640px] flex-col justify-center bg-gradient-to-b from-white/[0.06] to-white/[0.03] p-6 sm:p-8 lg:p-10"
          >
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <h2 className="bg-gradient-to-r from-cyan-200 via-sky-300 to-blue-200 bg-clip-text text-3xl font-black tracking-tight text-transparent drop-shadow-[0_6px_20px_rgba(56,189,248,0.28)]">
                NovaAxis
              </h2>
              <span className="rounded-full border border-cyan-200/30 bg-cyan-200/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-100">
                Secure Login
              </span>
            </div>

            <div className="mb-6 space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Sign in to continue
              </h2>
              <p className="text-sm text-slate-300">
                Use your assigned email/username and password to access the dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate autoComplete="off">
              <AnimatePresence>
                {loginReason === 'session-expired' && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.25 }}
                    className="flex gap-3 rounded-xl border border-amber-300/35 bg-amber-300/10 p-3"
                  >
                    <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-200" />
                    <p className="text-sm text-amber-100">Your session expired. Please sign in again.</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-2">
                <label htmlFor="email" className="block text-sm font-medium text-slate-100">
                  Email or Username
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="email"
                    type="text"
                    name="novaaxis-user-identifier"
                    autoComplete="off"
                    placeholder=""
                    spellCheck={false}
                    autoCapitalize="none"
                    value={email}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      setEmail(e.target.value);
                      if (error) {
                        setError('');
                      }
                    }}
                    disabled={isLoading || isSuccess}
                    aria-invalid={Boolean(activeErrorMessage)}
                    className={cn(
                      'h-11 rounded-xl border-white/15 bg-white/10 pl-10 text-white placeholder:text-slate-300/70 focus-visible:border-cyan-300 focus-visible:ring-cyan-300 focus-visible:ring-offset-slate-950',
                      activeErrorMessage && 'border-red-300/60 focus-visible:border-red-300 focus-visible:ring-red-300',
                    )}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="block text-sm font-medium text-slate-100">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    name="novaaxis-user-password"
                    autoComplete="off"
                    placeholder=""
                    spellCheck={false}
                    value={password}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      setPassword(e.target.value);
                      if (error) {
                        setError('');
                      }
                    }}
                    onKeyUp={(event: KeyboardEvent<HTMLInputElement>) => {
                      setCapsLockOn(event.getModifierState('CapsLock'));
                    }}
                    disabled={isLoading || isSuccess}
                    aria-invalid={Boolean(activeErrorMessage)}
                    className={cn(
                      'h-11 rounded-xl border-white/15 bg-white/10 pl-10 pr-24 text-white placeholder:text-slate-300/70 focus-visible:border-cyan-300 focus-visible:ring-cyan-300 focus-visible:ring-offset-slate-950',
                      activeErrorMessage && 'border-red-300/60 focus-visible:border-red-300 focus-visible:ring-red-300',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    onMouseDown={(event) => event.preventDefault()}
                    disabled={isLoading || isSuccess}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-md border border-white/10 bg-slate-900/40 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800/75 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>

              <motion.div
                initial={{ opacity: 0.85 }}
                animate={{ opacity: 1 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                className={cn('rounded-xl border p-3', signalTheme.container)}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('text-xs font-semibold uppercase tracking-[0.16em]', signalTheme.label)}>
                    Password Signal
                  </p>
                  <span className={cn('text-xs font-medium', signalTheme.label)}>
                    {passwordSignal.label}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-12 gap-1">
                  {Array.from({ length: 12 }).map((_, index) => {
                    const isActive = index < passwordSignal.bars;

                    return (
                      <motion.span
                        key={index}
                        className={cn(
                          'h-1.5 rounded-full',
                          isActive ? `bg-gradient-to-r ${signalTheme.activeBar}` : 'bg-white/10',
                        )}
                        animate={{ opacity: isActive ? 1 : 0.4, scaleY: isActive ? 1 : 0.82 }}
                        transition={{ duration: shouldReduceMotion ? 0 : 0.2, delay: shouldReduceMotion ? 0 : index * 0.015 }}
                      />
                    );
                  })}
                </div>

                <div className="mt-2 flex items-start gap-2">
                  <motion.div
                    animate={
                      shouldReduceMotion
                        ? undefined
                        : {
                            rotate: password ? [0, -6, 6, 0] : 0,
                            scale: password ? [1, 1.08, 1] : 1,
                          }
                    }
                    transition={{ duration: 0.5 }}
                    className="mt-[2px]"
                  >
                    <ShieldCheck className={cn('h-4 w-4', signalTheme.label)} />
                  </motion.div>
                  <p className={cn('text-xs leading-relaxed', signalTheme.helper)}>{passwordSignal.helper}</p>
                </div>

                {capsLockOn && (
                  <p className="mt-2 text-xs font-medium text-amber-200">
                    Caps Lock is enabled. Verify your password case before signing in.
                  </p>
                )}
              </motion.div>

              <label className="flex items-center gap-2 text-sm text-slate-200">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setRememberMe(e.target.checked)}
                  disabled={isLoading || isSuccess}
                  className="h-4 w-4 rounded border-white/20 bg-white/10 text-cyan-400 focus:ring-cyan-400"
                />
                Keep me signed in for 30 days
              </label>

              <AnimatePresence>
                {activeErrorMessage && (
                  <motion.div
                    key={activeErrorMessage}
                    role="alert"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
                    className="flex gap-3 rounded-xl border border-red-300/45 bg-red-300/10 p-3"
                  >
                    <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-200" />
                    <p className="text-sm text-red-100">{activeErrorMessage}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <Button
                type="submit"
                disabled={isLoading || isSuccess || !email.trim() || !password}
                className="group relative h-11 w-full overflow-hidden rounded-xl border border-cyan-300/40 bg-gradient-to-r from-cyan-500 to-blue-600 text-sm font-semibold text-white shadow-[0_18px_35px_-18px_rgba(14,116,144,0.95)] hover:from-cyan-400 hover:to-blue-500 focus-visible:ring-cyan-300"
              >
                {!shouldReduceMotion && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(255,255,255,0.32),transparent_40%)]"
                    animate={{ x: ['-15%', '22%', '-15%'] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}

                <AnimatePresence mode="wait" initial={false}>
                  {isLoading ? (
                    <motion.span
                      key="loading"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className="relative z-10 flex items-center gap-2"
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in...
                    </motion.span>
                  ) : isSuccess ? (
                    <motion.span
                      key="success"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="relative z-10 flex items-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Authenticated
                    </motion.span>
                  ) : (
                    <motion.span
                      key="idle"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className="relative z-10 flex items-center gap-2"
                    >
                      <Sparkles className="h-4 w-4" />
                      Sign in to dashboard
                    </motion.span>
                  )}
                </AnimatePresence>
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-center text-sm text-cyan-100/95">
              Contact your administrator if you do not have credentials.
            </div>

            <p aria-live="polite" className="sr-only">
              {liveRegionMessage}
            </p>
          </motion.div>
        </motion.section>
      </main>
    </div>
  );
}

function LoginFallback() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.2),transparent_35%),radial-gradient(circle_at_80%_0%,rgba(37,99,235,0.25),transparent_38%),linear-gradient(180deg,#020617_0%,#0b1120_100%)]" />
      <div className="relative w-full max-w-md rounded-2xl border border-white/15 bg-white/10 p-8 text-center backdrop-blur-xl">
        <p className="text-sm text-slate-100">Preparing secure login interface…</p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginContent />
    </Suspense>
  );
}
