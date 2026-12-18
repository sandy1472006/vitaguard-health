import { ArrowLeft, ArrowRight, HeartPulse, ShieldCheck, Stethoscope, User } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';

export default function PortalSelectorPage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#343A40] flex flex-col">
      <header className="border-b border-[#E8E4DC] bg-[#FAF9F6]">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-6">
          <Link to="/" className="font-display font-bold text-xl tracking-tight text-[#343A40]">
            PulseCare
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#495057] hover:text-[#343A40]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-6 py-12 lg:py-20 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-medium text-[#4A6B54]">Portal Access</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#343A40]">
            Choose your PulseCare workspace
          </h1>
          <p className="text-base text-[#5B636B]">
            Each portal operates with dedicated authentication, role-enforced data isolation, and tailored clinical or wellness tools.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Patient Portal Card */}
          <div className="rounded-[22px] bg-[#FFFFFF] border border-[#D7E5D9] p-7 flex flex-col justify-between space-y-6 shadow-[0_6px_24px_rgba(52,58,64,0.04)]">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#DCEDE2] text-[#24432F] flex items-center justify-center">
                <User className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#4A6B54]">Sage &amp; Peach Wellness</p>
                <h2 className="font-display font-bold text-xl text-[#343A40]">Patient Portal</h2>
                <p className="text-sm text-[#5B636B] leading-relaxed">
                  Track your heart rate, SpO2, temperature, blood pressure, and wearable sync status, and review updates from your doctor.
                </p>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <Link
                to="/patient/login"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#A8C3AD] text-[#1D3524] font-semibold text-sm hover:bg-[#97B79D] transition-colors"
              >
                <span>Patient Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/patient/register"
                className="w-full inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#F5D5C5]/55 text-[#5E3622] font-medium text-sm hover:bg-[#F5D5C5]/80 transition-colors"
              >
                Create Patient Account
              </Link>
            </div>
          </div>

          {/* Doctor Portal Card */}
          <div className="rounded-[22px] bg-[#FFFFFF] border border-[#D4CCE8] p-7 flex flex-col justify-between space-y-6 shadow-[0_6px_24px_rgba(52,58,64,0.04)]">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D9D0F0] text-[#332757] flex items-center justify-center">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#4A3B78]">Lavender &amp; Powder Blue</p>
                <h2 className="font-display font-bold text-xl text-[#343A40]">Doctor Portal</h2>
                <p className="text-sm text-[#5B636B] leading-relaxed">
                  Monitor assigned patients in real time, triage abnormal health alerts, write follow-up notes, and export clinical PDF reports.
                </p>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <Link
                to="/doctor/login"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C9DFF0] text-[#1D425C] font-semibold text-sm hover:bg-[#B8D4EA] transition-colors"
              >
                <span>Doctor Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/doctor/register"
                className="w-full inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#D9D0F0]/55 text-[#332757] font-medium text-sm hover:bg-[#D9D0F0]/80 transition-colors"
              >
                Register as Clinician
              </Link>
            </div>
          </div>

          {/* Admin Portal Card */}
          <div className="rounded-[22px] bg-[#FFFFFF] border border-[#DFDCD2] p-7 flex flex-col justify-between space-y-6 shadow-[0_6px_24px_rgba(52,58,64,0.04)]">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#ECE8F7] text-[#332757] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#4A6B54]">System Governance</p>
                <h2 className="font-display font-bold text-xl text-[#343A40]">Administrator Portal</h2>
                <p className="text-sm text-[#5B636B] leading-relaxed">
                  Approve clinician applications, assign patients to doctors, oversee wearable devices, configure thresholds, and inspect analytics.
                </p>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <Link
                to="/admin/login"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#343A40] text-white font-semibold text-sm hover:bg-[#23272B] transition-colors"
              >
                <span>Administrator Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <div className="px-3 py-2 rounded-xl bg-[#FAF9F6] text-xs text-[#6C757D] text-center">
                Protected by server-side credential verification
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-5 flex items-center gap-3 text-xs sm:text-sm text-[#5B636B]">
            <HeartPulse className="w-5 h-5 text-[#4A6B54] shrink-0" />
            <span>
              Exploring for a live demo? Sign in to the Administrator Portal to seed sample clinical telemetry and assign patients, or register new accounts directly.
            </span>
          </div>
          <Link
            to="/research"
            className="rounded-[18px] bg-[#C9DFF0]/45 border border-[#B0CCE3] p-5 flex items-center justify-between gap-4 hover:bg-[#C9DFF0]/65 transition-colors"
          >
            <div>
              <p className="font-display font-semibold text-sm text-[#1D425C]">
                Research &amp; Engineering Validation Dashboard
              </p>
              <p className="text-xs text-[#34566F] mt-0.5">
                Compare 6 baseline &amp; alerting engines across synthetic clinical scenarios
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#1D425C] shrink-0" />
          </Link>
        </div>
      </main>
    </div>
  );
}
