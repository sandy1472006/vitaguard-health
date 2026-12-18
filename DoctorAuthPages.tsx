import { ArrowLeft, Clock, KeyRound, Loader2, Stethoscope } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function DoctorLoginPage() {
  const navigate = useNavigate();
  const { setSession, signInGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pendingNotice, setPendingNotice] = useState('');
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
    setPendingNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, expectedRole: 'doctor' }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.approvalStatus === 'pending') {
          setPendingNotice(data.error);
        } else {
          setError(data.error ?? 'Sign in failed.');
        }
        return;
      }
      setSession(data.token, data.user);
      navigate('/doctor/dashboard');
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setPendingNotice('');
    setLoading(true);
    try {
      const idToken = await signInGoogle();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ role: 'doctor' }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.approvalStatus === 'pending') {
          setPendingNotice(data.error);
        } else {
          setError(data.error ?? 'Google sign-in failed.');
        }
        return;
      }
      if (data.needsOnboarding) {
        navigate('/doctor/register', {
          state: { googleToken: idToken, email: data.email, fullName: data.fullName },
        });
        return;
      }
      setSession(idToken, data.user);
      navigate('/doctor/dashboard');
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
          role: 'doctor',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Password reset failed.');
        return;
      }
      setResetMsg(data.message);
      setShowReset(false);
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] grid grid-cols-1 lg:grid-cols-12">
      {/* Clinical Login Area */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 order-2 lg:order-1">
        <div className="w-full max-w-md bg-white rounded-[22px] border border-[#DCD6EC] p-7 sm:p-9 shadow-[0_10px_30px_rgba(52,58,64,0.04)] space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#D9D0F0] text-[#332757] flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display font-bold text-xl text-[#343A40]">Clinician Sign In</h2>
              <p className="text-xs text-[#6C757D]">PulseCare Doctor Monitoring Portal</p>
            </div>
          </div>

          {pendingNotice && (
            <div className="rounded-xl bg-[#F6E5AE]/70 border border-[#E2CD84] px-4 py-3 text-sm text-[#5A440A] flex items-start gap-2.5">
              <Clock className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{pendingNotice}</span>
            </div>
          )}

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
                <label className="block text-xs font-medium text-[#495057] mb-1.5">Clinician Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dr.sharma@clinic.org"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#C9DFF0]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#495057]">Password</label>
                  <button
                    type="button"
                    onClick={() => setShowReset(true)}
                    className="text-xs font-medium text-[#3D2F66] hover:underline cursor-pointer"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#C9DFF0]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C9DFF0] text-[#1D425C] font-semibold text-sm hover:bg-[#B8D4EA] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In to Doctor Portal</span>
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
                className="w-full py-2.5 px-4 rounded-xl bg-white border border-[#DCD6EC] text-[#343A40] font-medium text-sm hover:bg-[#FAF9F6] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#343A40]">
                <KeyRound className="w-4 h-4 text-[#3D2F66]" />
                <span>Clinician Password Reset</span>
              </div>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Registered clinician email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
              <input
                type="tel"
                required
                value={resetPhone}
                onChange={(e) => setResetPhone(e.target.value)}
                placeholder="Registered phone number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
              <input
                type="password"
                required
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-[#C9DFF0] text-[#1D425C] font-semibold text-sm cursor-pointer"
                >
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#DCD6EC] text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-[#6C757D]">
            New clinician?{' '}
            <Link to="/doctor/register" className="font-semibold text-[#3D2F66] hover:underline">
              Submit registration for approval
            </Link>
          </p>
        </div>
      </div>

      {/* Lavender & Powder Blue Side Panel */}
      <div className="lg:col-span-5 bg-gradient-to-br from-[#D9D0F0]/75 via-[#FFFFFF] to-[#C9DFF0]/75 p-8 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-l border-[#E6E2D8] order-1 lg:order-2">
        <div className="space-y-6">
          <Link to="/portals" className="inline-flex items-center gap-2 text-sm font-medium text-[#332757]">
            <ArrowLeft className="w-4 h-4" />
            <span>All Portals</span>
          </Link>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#3D2F66]">Clinical Monitoring Network</p>
            <h1 className="font-display font-bold text-3xl text-[#343A40]">
              Connected patient telemetry &amp; alert triage.
            </h1>
            <p className="text-sm text-[#565E66] leading-relaxed">
              Review real-time wearable vitals for assigned patients, resolve threshold alerts with clinical remarks, and export PDF summaries.
            </p>
          </div>
        </div>

        <div className="hidden lg:block rounded-[20px] overflow-hidden border border-white/80 shadow-sm mt-8 h-64">
          <img
            src="/src/assets/images/doctor_clinical_review_1796902006479.jpg"
            alt="Doctor workspace with medical tablet"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}

export function DoctorRegisterPage() {
  const location = useLocation();
  const googleState = (location.state as { googleToken?: string; email?: string; fullName?: string } | null) ?? null;
  const isGoogleOnboarding = Boolean(googleState?.googleToken);
  const [form, setForm] = useState({
    fullName: googleState?.fullName ?? '',
    email: googleState?.email ?? '',
    password: '',
    confirmPassword: '',
    specialization: '',
    medicalRegNumber: '',
    hospitalClinic: '',
    phoneNumber: '',
  });
  const [error, setError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');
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
            role: 'doctor',
            profile: {
              fullName: form.fullName,
              specialization: form.specialization,
              medicalRegNumber: form.medicalRegNumber,
              hospitalClinic: form.hospitalClinic,
              phoneNumber: form.phoneNumber,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? 'Clinician onboarding failed.');
          return;
        }
        setSubmittedMsg(data.message);
        return;
      }

      const res = await fetch('/api/auth/doctor/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Clinician registration failed.');
        return;
      }
      setSubmittedMsg(data.message);
    } catch {
      setError('Network error during submission.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] py-10 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl bg-white rounded-[22px] border border-[#DCD6EC] p-7 sm:p-10 shadow-[0_10px_30px_rgba(52,58,64,0.04)] space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#D9D0F0] text-[#332757] flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display font-bold text-2xl text-[#343A40]">Doctor Registration</h1>
              <p className="text-xs text-[#6C757D]">
                Clinician accounts require administrator approval before patient access
              </p>
            </div>
          </div>
          <Link to="/doctor/login" className="text-xs font-medium text-[#3D2F66] hover:underline">
            Back to Sign In
          </Link>
        </div>

        {submittedMsg ? (
          <div className="rounded-2xl bg-[#DCEDE2]/70 border border-[#B8D7C2] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#24432F]">
              Registration Submitted for Verification
            </h2>
            <p className="text-sm text-[#2F4E3A]">{submittedMsg}</p>
            <div className="flex items-center gap-3">
              <Link
                to="/doctor/login"
                className="px-5 py-2.5 rounded-xl bg-[#C9DFF0] text-[#1D425C] font-semibold text-sm"
              >
                Return to Doctor Login
              </Link>
              <Link to="/" className="px-4 py-2.5 rounded-xl border border-[#DFDCD2] text-sm">
                Home
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {error && (
              <div className="sm:col-span-2 rounded-xl bg-[#F2B8B5]/45 border border-[#E69D99] px-4 py-3 text-sm text-[#681D1A]">
                {error}
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#495057] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Dr. Meera Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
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
                placeholder="dr.meera@hospital.org"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#495057] mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                placeholder="+91 98201 44120"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#495057] mb-1">Specialization</label>
              <input
                type="text"
                required
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                placeholder="Cardiology / Internal Medicine"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#495057] mb-1">
                Medical Registration Number
              </label>
              <input
                type="text"
                required
                value={form.medicalRegNumber}
                onChange={(e) => setForm({ ...form, medicalRegNumber: e.target.value })}
                placeholder="MCI-2026-84192"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#495057] mb-1">Hospital or Clinic</label>
              <input
                type="text"
                required
                value={form.hospitalClinic}
                onChange={(e) => setForm({ ...form, hospitalClinic: e.target.value })}
                placeholder="PulseCare Connected Care Clinic"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
              />
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#D9D0F0] text-[#332757] font-semibold text-sm hover:bg-[#CBC0EA] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Submit Clinician Application</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
