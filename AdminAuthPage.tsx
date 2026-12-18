import { ArrowLeft, Loader2, Lock, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function AdminAuthPage() {
  const navigate = useNavigate();
  const { setSession, signInGoogle } = useAuth();
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsClaim, setNeedsClaim] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/admin/status')
      .then((r) => r.json())
      .then((data: { hasConfiguredPasscode?: boolean; hasClaimedAdmin?: boolean }) => {
        setNeedsClaim(!data.hasConfiguredPasscode && !data.hasClaimedAdmin);
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Unable to create administrator account.');
        return;
      }
      setSession(data.token, data.user);
      navigate('/admin/dashboard');
    } catch {
      setError('Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Invalid administrator credentials.');
        return;
      }
      setSession(data.token, data.user);
      navigate('/admin/dashboard');
    } catch {
      setError('Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdmin = async () => {
    setError('');
    setSubmitting(true);
    try {
      const idToken = await signInGoogle();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ role: 'admin' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Google administrator sign-in failed.');
        return;
      }
      setSession(idToken, data.user);
      navigate('/admin/dashboard');
    } catch {
      setError('Google sign-in failed or was cancelled.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between border-b border-[#E8E4DC]">
        <Link to="/portals" className="inline-flex items-center gap-2 text-sm font-medium text-[#495057]">
          <ArrowLeft className="w-4 h-4" />
          <span>All Portals</span>
        </Link>
        <span className="font-display font-bold text-lg text-[#343A40]">PulseCare Governance</span>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[22px] bg-white border border-[#DEDBD2] p-8 shadow-[0_12px_32px_rgba(52,58,64,0.05)] space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#DCEDE2] to-[#D9D0F0] text-[#332757] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display font-bold text-xl text-[#343A40]">
                {needsClaim ? 'First-Run Admin Setup' : 'Administrator Sign In'}
              </h1>
              <p className="text-xs text-[#6C757D]">
                {needsClaim
                  ? 'Claim the primary administrator account for this workspace'
                  : 'Authorized system administration access only'}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#F2B8B5]/45 border border-[#E69D99] px-4 py-3 text-sm text-[#681D1A]">
              {error}
            </div>
          )}

          {statusLoading ? (
            <div className="py-8 flex items-center justify-center text-sm text-[#6C757D] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Verifying administrator status…</span>
            </div>
          ) : needsClaim ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="rounded-xl bg-[#DCEDE2]/55 border border-[#C3DBC9] px-4 py-3 text-xs text-[#24432F]">
                No administrator credential has been provisioned yet. Set your primary administrator login below—this setup locks automatically once claimed.
              </div>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="System Administrator"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@pulsecare.org"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#343A40] text-white font-semibold text-sm hover:bg-[#23272B] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create &amp; Sign In as Administrator</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@pulsecare.org"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Password / Passcode</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator credential"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#343A40] text-white font-semibold text-sm hover:bg-[#23272B] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <Lock className="w-4 h-4" />
                <span>Sign In to Admin Control</span>
              </button>
            </form>
          )}

          <div className="relative py-1 flex items-center">
            <div className="flex-grow border-t border-[#ECE8DF]" />
            <span className="px-3 text-xs text-[#6C757D]">or</span>
            <div className="flex-grow border-t border-[#ECE8DF]" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleAdmin}
            className="w-full py-2.5 px-4 rounded-xl bg-[#FAF9F6] border border-[#DFDCD2] text-[#343A40] font-medium text-sm hover:bg-[#F1EEE7] transition-colors cursor-pointer"
          >
            Sign In with Authorized Google Account
          </button>
        </div>
      </main>
    </div>
  );
}
