import { ArrowLeft, HeartPulse, KeyRound, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function PatientLoginPage() {
  const navigate = useNavigate();
  const { setSession, signInGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, expectedRole: 'patient' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Sign in failed.');
        return;
      }
      setSession(data.token, data.user);
      navigate('/patient/dashboard');
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const idToken = await signInGoogle();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ role: 'patient' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Google sign-in failed.');
        return;
      }
      if (data.needsOnboarding) {
        navigate('/patient/register', {
          state: { googleToken: idToken, email: data.email, fullName: data.fullName },
        });
        return;
      }
      setSession(idToken, data.user);
      navigate('/patient/dashboard');
    } catch {
      setError('Google sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          phoneNumber: resetPhone,
          newPassword: resetPassword,
          confirmPassword: resetConfirm,
          role: 'patient',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Unable to reset password.');
        return;
      }
      setResetMsg(data.message);
      setShowReset(false);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] grid grid-cols-1 lg:grid-cols-12">
      {/* Patient Sage & Peach Wellness Side Panel */}
      <div className="lg:col-span-5 bg-gradient-to-br from-[#DCEDE2] via-[#FAF9F6] to-[#F5D5C5]/75 p-8 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E6E2D8]">
        <div className="space-y-6">
          <Link to="/portals" className="inline-flex items-center gap-2 text-sm font-medium text-[#2F4E3A]">
            <ArrowLeft className="w-4 h-4" />
            <span>All Portals</span>
          </Link>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#4A6B54]">PulseCare Patient Wellness</p>
            <h1 className="font-display font-bold text-3xl text-[#343A40]">
              Your daily vitals, calm and clear.
            </h1>
            <p className="text-sm text-[#565E66] leading-relaxed">
              Check your wearable readings, view your activity goals, and stay connected with your assigned clinician.
            </p>
          </div>
        </div>

        <div className="hidden lg:block rounded-[20px] overflow-hidden border border-white/80 shadow-sm mt-8 h-64">
          <img
            src="/src/assets/images/patient_portal_care_1796902005092.jpg"
            alt="Patient wearable tracker in sunlit room"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Login Form Area */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-[22px] border border-[#E8E4DC] p-7 sm:p-9 shadow-[0_10px_30px_rgba(52,58,64,0.04)] space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#DCEDE2] text-[#24432F] flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display font-bold text-xl text-[#343A40]">Patient Sign In</h2>
              <p className="text-xs text-[#6C757D]">Access your personal health dashboard</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#F2B8B5]/45 border border-[#E69D99] px-4 py-3 text-sm text-[#681D1A]">
              {error}
            </div>
          )}
          {resetMsg && (
            <div className="rounded-xl bg-[#DCEDE2] border border-[#B8D7C2] px-4 py-3 text-sm text-[#24432F]">
              {resetMsg}
            </div>
          )}

          {!showReset ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#A8C3AD]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#495057]">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReset(true);
                      setError('');
                    }}
                    className="text-xs font-medium text-[#4A6B54] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#A8C3AD]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#A8C3AD] text-[#1D3524] font-semibold text-sm hover:bg-[#97B79D] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In to Patient Portal</span>
              </button>

              <div className="relative py-2 flex items-center">
                <div className="flex-grow border-t border-[#ECE8DF]" />
                <span className="px-3 text-xs text-[#6C757D]">or</span>
                <div className="flex-grow border-t border-[#ECE8DF]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="w-full py-2.5 px-4 rounded-xl bg-white border border-[#DFDCD2] text-[#343A40] font-medium text-sm hover:bg-[#FAF9F6] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#343A40]">
                <KeyRound className="w-4 h-4 text-[#4A6B54]" />
                <span>Verify &amp; Reset Password</span>
              </div>
              <p className="text-xs text-[#6C757D]">
                Enter your registered email and phone number to verify your patient account and set a new password.
              </p>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Registered email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
              />
              <input
                type="tel"
                required
                value={resetPhone}
                onChange={(e) => setResetPhone(e.target.value)}
                placeholder="Registered phone number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
              />
              <input
                type="password"
                required
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-[#A8C3AD] text-[#1D3524] font-semibold text-sm cursor-pointer"
                >
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#DFDCD2] text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-[#6C757D]">
            New to PulseCare?{' '}
            <Link to="/patient/register" className="font-semibold text-[#2E5B3E] hover:underline">
              Create a patient account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function PatientRegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const googleState = (location.state as { googleToken?: string; email?: string; fullName?: string } | null) ?? null;
  const isGoogleOnboarding = Boolean(googleState?.googleToken);
  const { setSession } = useAuth();
  const [form, setForm] = useState({
    fullName: googleState?.fullName ?? '',
    email: googleState?.email ?? '',
    password: '',
    confirmPassword: '',
    age: '',
    gender: 'Prefer not to say',
    phoneNumber: '',
    emergencyContact: '',
    medicalHistory: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isGoogleOnboarding && form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      if (isGoogleOnboarding && googleState?.googleToken) {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${googleState.googleToken}`,
          },
          body: JSON.stringify({
            role: 'patient',
            profile: {
              fullName: form.fullName,
              age: Number(form.age),
              gender: form.gender,
              phoneNumber: form.phoneNumber,
              emergencyContact: form.emergencyContact,
              medicalHistory: form.medicalHistory,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? 'Onboarding failed.');
          return;
        }
        setSession(googleState.googleToken, data.user);
        navigate('/patient/dashboard');
        return;
      }

      const res = await fetch('/api/auth/patient/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          age: Number(form.age),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Registration failed.');
        return;
      }
      setSession(data.token, data.user);
      navigate('/patient/dashboard');
    } catch {
      setError('Network error during registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] py-10 px-4 sm:px-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl bg-white rounded-[22px] border border-[#E8E4DC] p-7 sm:p-10 shadow-[0_10px_30px_rgba(52,58,64,0.04)] space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#F5D5C5] text-[#5E3622] flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display font-bold text-2xl text-[#343A40]">Patient Registration</h1>
              <p className="text-xs text-[#6C757D]">
                {isGoogleOnboarding
                  ? 'Complete your health profile to finish Google Sign-In'
                  : 'Create your personal wearable monitoring profile'}
              </p>
            </div>
          </div>
          <Link to="/patient/login" className="text-xs font-medium text-[#4A6B54] hover:underline">
            Already registered? Sign In
          </Link>
        </div>

        {error && (
          <div className="rounded-xl bg-[#F2B8B5]/45 border border-[#E69D99] px-4 py-3 text-sm text-[#681D1A]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#495057] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Aarav Patel"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#495057] mb-1">Email</label>
            <input
              type="email"
              required
              disabled={isGoogleOnboarding}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="aarav@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm disabled:opacity-70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#495057] mb-1">Phone Number</label>
            <input
              type="tel"
              required
              value={form.phoneNumber}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              placeholder="+91 98112 30981"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            />
          </div>

          {!isGoogleOnboarding && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#495057] mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#495057] mb-1">Age</label>
            <input
              type="number"
              required
              min={1}
              max={120}
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              placeholder="34"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#495057] mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#495057] mb-1">Emergency Contact</label>
            <input
              type="text"
              required
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              placeholder="Name & phone number (e.g., Priya Patel · +91 98112 30982)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#495057] mb-1">
              Medical History (Optional)
            </label>
            <textarea
              rows={3}
              value={form.medicalHistory}
              onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
              placeholder="Allergies, ongoing conditions, or wearable monitoring goals"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
            />
          </div>

          <div className="sm:col-span-2 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#A8C3AD] text-[#1D3524] font-semibold text-sm hover:bg-[#97B79D] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Complete Patient Registration</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
