import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, CheckCircle2, AlertCircle, ShieldAlert } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { getSupabaseClient } from '../lib/supabase';
import { useAppStore } from '../store/useAppStore';

const AUTH_DIORAMA = '/src/assets/images/auth_atelier_backdrop_1798446995948.jpg';

function AuthSplitLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F5F6F8] dark:bg-[#090B10]">
      {/* Left Editorial Atelier Visual Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#0E1322] text-white flex-col justify-between overflow-hidden p-10">
        <img
          src={AUTH_DIORAMA}
          alt="Modern Indian retail counter with warm brass pendant lamp, matte tablet ledger, linen account book, and cobalt ceramic cup"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-90"
          referrerPolicy="no-referrer"
        />
        <div className="relative z-10 space-y-6 bg-gradient-to-b from-[#0E1322]/90 via-[#0E1322]/60 to-transparent -m-10 p-10 pb-24">
          <Link to="/">
            <BrandLogo inverted />
          </Link>
          <div className="space-y-2.5 max-w-sm">
            <h2 className="font-display font-bold text-2xl leading-tight">
              Your Shop. Your Language. Your AI Business Partner.
            </h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Scan purchase invoices, record sales by voice in English, Telugu, or Hindi, and track true profits.
            </p>
          </div>
        </div>
        <div className="relative z-10 text-xs text-[#FBBF24] bg-[#0E1322]/85 backdrop-blur-sm rounded-lg p-4 border border-white/10">
          See Your Business. Understand Your Business. Grow Your Business.
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden mb-2">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>
          <div>
            <h1 className="font-display font-extrabold text-3xl text-[#0E1322] dark:text-white tracking-tight">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8]">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function SupabaseConfigBanner() {
  const { config, enterDemoWorkspace } = useAppStore();
  const navigate = useNavigate();

  if (config?.supabaseConfigured) return null;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 text-xs text-amber-900 dark:text-amber-100 space-y-2.5">
      <div className="flex items-start gap-2">
        <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Supabase credentials not configured yet.</strong> Add{' '}
          <code className="font-mono">SUPABASE_URL</code> and{' '}
          <code className="font-mono">SUPABASE_PUBLISHABLE_KEY</code> in Settings &gt; Secrets to enable live accounts.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          enterDemoWorkspace(true);
          navigate('/dashboard');
        }}
        className="w-full py-2 rounded-lg bg-[#0E1322] text-white text-xs font-semibold hover:bg-[#2553EB] transition-colors"
      >
        Open Local Demo Workspace (Isolated Preview)
      </button>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSupabaseUser, pushToast, config } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawNext = new URLSearchParams(location.search).get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        setError('Supabase authentication is not configured yet. Add Supabase secrets or open the Local Demo Workspace.');
        return;
      }
      const { data, error: authErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authErr) throw authErr;
      if (data.user) {
        const res = await setSupabaseUser({
          id: data.user.id,
          fullName: (data.user.user_metadata?.full_name as string) || email.split('@')[0],
          email: data.user.email || email,
          preferredLanguage: 'en',
          role: 'owner',
          status: 'active',
          createdAt: data.user.created_at,
        });
        pushToast({ variant: 'success', title: 'Signed in successfully' });
        if (safeNext === '/admin/dashboard') {
          navigate(useAppStore.getState().user?.role === 'platform_admin' ? '/admin/dashboard' : '/admin/login');
        } else if (safeNext) {
          navigate(safeNext);
        } else {
          navigate(res.needsOnboarding ? '/onboarding' : '/dashboard');
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      setError('Configure Supabase credentials to enable Google OAuth.');
      return;
    }
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  };

  return (
    <AuthSplitLayout
      title={safeNext === '/admin/dashboard' ? 'Admin Sign In' : 'Welcome Back'}
      subtitle={
        safeNext === '/admin/dashboard'
          ? 'Sign in with your Supabase administrator email and password to open the Platform Admin Console.'
          : 'Sign in to manage your shop inventory, bills, and profits.'
      }
    >
      <SupabaseConfigBanner />

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-4 py-3 text-xs text-red-700 dark:text-red-200 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-1.5">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@kirana.in"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
            required
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Password
            </label>
            <Link to="/forgot-password" className="text-xs font-medium text-[#2553EB] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-[#64748B]">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="rounded accent-[#2553EB]" />
          Remember me on this device
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-[#0E1322] text-white text-sm font-semibold hover:bg-[#2553EB] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
        >
          <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          {!loading && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      {config?.supabaseConfigured && (
        <button
          type="button"
          onClick={handleGoogleLogin}
          className="w-full py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm font-semibold hover:bg-[#F5F6F8] dark:hover:bg-white/5 transition-colors"
        >
          Continue with Google
        </button>
      )}

      <p className="text-center text-xs text-[#64748B]">
        New to VyaparVision AI?{' '}
        <Link to="/signup" className="font-semibold text-[#2553EB] hover:underline">
          Create a free account
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

export function SignupPage() {
  const navigate = useNavigate();
  const { setSupabaseUser } = useAppStore();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength =
    (password.length >= 8 ? 1 : 0) +
    (/[A-Z]/.test(password) ? 1 : 0) +
    (/[0-9]/.test(password) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(password) ? 1 : 0);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!accepted) {
      setError('Please acknowledge the terms and privacy notice.');
      return;
    }
    setLoading(true);
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        setError('Supabase is not configured yet. Add Supabase secrets in Settings > Secrets, or launch the Local Demo Workspace.');
        return;
      }
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (err) throw err;
      if (data.session?.user) {
        const u = data.session.user;
        const res = await setSupabaseUser({
          id: u.id,
          fullName: fullName.trim(),
          email: u.email || email.trim(),
          preferredLanguage: 'en',
          role: 'owner',
          status: 'active',
          createdAt: u.created_at,
        });
        navigate(res.needsOnboarding ? '/onboarding' : '/dashboard');
        return;
      }
      navigate('/verify-email', { state: { email: email.trim() } });
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Create your shop account" subtitle="Start managing your kirana store in English, Telugu, or Hindi.">
      <SupabaseConfigBanner />
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-200">
          {error}
        </div>
      )}
      <form onSubmit={handleSignup} className="space-y-4">
        <div>
          <label htmlFor="su-name" className="block text-xs font-semibold mb-1.5">Full name</label>
          <input
            id="su-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Siri Reddy"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
            required
          />
        </div>
        <div>
          <label htmlFor="su-email" className="block text-xs font-semibold mb-1.5">Email address</label>
          <input
            id="su-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@kirana.in"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
            required
          />
        </div>
        <div>
          <label htmlFor="su-pass" className="block text-xs font-semibold mb-1.5">Password</label>
          <input
            id="su-pass"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
            required
          />
          {password && (
            <div className="mt-2 flex items-center gap-1.5">
              {[1, 2, 3, 4].map((lvl) => (
                <div
                  key={lvl}
                  className={`h-1.5 flex-1 rounded-full ${
                    strength >= lvl
                      ? strength >= 3
                        ? 'bg-[#2553EB]'
                        : 'bg-[#F59E0B]'
                      : 'bg-[#E5E7EB] dark:bg-[#252D42]'
                  }`}
                />
              ))}
              <span className="text-[11px] text-[#64748B] ml-1">
                {strength >= 3 ? 'Strong' : strength === 2 ? 'Fair' : 'Weak'}
              </span>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="su-confirm" className="block text-xs font-semibold mb-1.5">Confirm password</label>
          <input
            id="su-confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter password"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
            required
          />
        </div>
        <label className="flex items-start gap-2 text-xs text-[#64748B]">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 rounded accent-[#2553EB]"
          />
          <span>I agree to the terms of use and understand my business data stays isolated inside my account.</span>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-[#0E1322] text-white text-sm font-semibold hover:bg-[#2553EB] disabled:opacity-60 transition-colors"
        >
          {loading ? 'Creating account...' : 'Create account'}
        </button>
      </form>
      <p className="text-center text-xs text-[#64748B]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#2553EB] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        setError('Supabase is not configured yet.');
        return;
      }
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) throw err;
      setSent(true);
    } catch (err: any) {
      setError(err?.message || 'Unable to send reset email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Reset your password" subtitle="Enter your registered email and we will send a recovery link.">
      {sent ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-[#2553EB] shrink-0" />
          <div>
            <p className="font-semibold">Check your inbox</p>
            <p className="text-xs mt-1">If an account exists for {email}, a password reset link has been sent.</p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="text-xs text-red-600">{error}</p>}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@kirana.in"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm"
            required
          />
          <button type="submit" disabled={loading} className="w-full py-2.5 rounded-xl bg-[#0E1322] text-white text-sm font-semibold">
            {loading ? 'Sending...' : 'Send recovery link'}
          </button>
        </form>
      )}
      <Link to="/login" className="block text-center text-xs font-semibold text-[#2553EB] hover:underline">
        Back to sign in
      </Link>
    </AuthSplitLayout>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    const supabase = await getSupabaseClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setError(err.message);
      return;
    }
    setDone(true);
    setTimeout(() => navigate('/login'), 1500);
  };

  return (
    <AuthSplitLayout title="Set a new password" subtitle="Choose a strong password for your VyaparVision AI account.">
      {done ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
          Password updated. Redirecting to sign in...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="text-xs text-red-600">{error}</p>}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm"
            required
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0E1322] text-white text-sm font-semibold">
            Update password
          </button>
        </form>
      )}
    </AuthSplitLayout>
  );
}

export function VerifyEmailPage() {
  const location = useLocation();
  const stateEmail = (location.state as { email?: string } | null)?.email || '';
  const [resent, setResent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleResend = async () => {
    setErr(null);
    if (!stateEmail) {
      setErr('Go back to signup and enter your email to resend.');
      return;
    }
    const supabase = await getSupabaseClient();
    if (!supabase) {
      setErr('Supabase is not configured.');
      return;
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: stateEmail,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setErr(error.message);
    else setResent(true);
  };

  return (
    <AuthSplitLayout title="Verify your email" subtitle="We sent a confirmation link to activate your VyaparVision AI account.">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white dark:bg-[#111520] p-5 text-sm space-y-3">
        <p className="text-[#475569] dark:text-[#94A3B8]">
          Open the link in {stateEmail ? <strong>{stateEmail}</strong> : 'your inbox'}, then continue to business onboarding.
        </p>
        {err && <p className="text-xs text-red-600">{err}</p>}
        <button
          type="button"
          onClick={handleResend}
          className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold hover:bg-[#F5F6F8]"
        >
          {resent ? 'Verification email sent again' : 'Resend verification email'}
        </button>
      </div>
      <Link to="/login" className="block text-center text-xs font-semibold text-[#2553EB] hover:underline">
        Return to login
      </Link>
    </AuthSplitLayout>
  );
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const { setSupabaseUser } = useAppStore();

  useEffect(() => {
    let active = true;
    (async () => {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        if (active) navigate('/login');
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session?.user) {
        const u = data.session.user;
        const res = await setSupabaseUser({
          id: u.id,
          fullName: (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || 'Owner',
          email: u.email || '',
          preferredLanguage: 'en',
          role: 'owner',
          status: 'active',
          createdAt: u.created_at,
        });
        if (active) navigate(res.needsOnboarding ? '/onboarding' : '/dashboard');
      } else {
        navigate('/login');
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate, setSupabaseUser]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8] text-sm text-[#475569]">
      Completing sign-in...
    </div>
  );
}
