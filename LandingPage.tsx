import {
  Activity,
  ArrowRight,
  BellRing,
  Cpu,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
  Thermometer,
  UserCheck,
  Watch,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';

function SafeImage({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#DCEDE2] via-[#FAF9F6] to-[#D9D0F0]/50 text-[#343A40] p-6 ${className ?? ''}`}
      >
        <HeartPulse className="w-8 h-8 text-[#496F56]" />
        <span className="text-sm font-medium">{fallbackTitle}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function LandingPage() {
  return (
    <div id="home" className="min-h-screen bg-[#FAF9F6] text-[#343A40]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E8E4DC]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display font-bold text-xl tracking-tight text-[#343A40] whitespace-nowrap shrink-0"
          >
            PulseCare
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#495057]">
            <a href="#home" className="hover:text-[#343A40] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#features" className="hover:text-[#343A40] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#343A40] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link
              to="/research"
              className="hover:text-[#343A40] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Research
            </Link>
            <Link
              to="/portals"
              className="hover:text-[#343A40] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Login
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to="/portals"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#343A40] text-white text-sm font-medium hover:bg-[#23272B] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#4A6B54]">
              PulseCare · VitaGuard Adaptive Clinical Engine
            </p>
            <h1 className="font-display font-bold text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.1] tracking-tight text-[#343A40] text-balance">
              Your Health, Connected. Your Care, Smarter.
            </h1>
            <p className="text-base sm:text-lg text-[#5B636B] leading-relaxed max-w-xl">
              Monitor your health in real time, protect personal resting baselines against false drift, and deliver explainable NEWS2-assisted clinical triage across offline and connected environments.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/portals"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#A8C3AD] text-[#1D3524] font-semibold text-sm hover:bg-[#97B79D] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/research"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white border border-[#E2DDD3] text-[#343A40] font-medium text-sm hover:bg-[#F5F2EC] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Research Validation</span>
              </Link>
            </div>
            <div className="pt-4 border-t border-[#E8E4DC] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6C757D]">
              <span>Protected Dual-Anchor Baselines</span>
              <span aria-hidden="true">·</span>
              <span>NEWS2 Decision Fusion</span>
              <span aria-hidden="true">·</span>
              <span>Offline Queue Sync &amp; SOS</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-[22px] overflow-hidden border border-[#E8E4DC] bg-white shadow-[0_12px_40px_rgba(52,58,64,0.06)]">
              <SafeImage
                src="/src/assets/images/hero_wearable_dashboard_1796902006687.jpg"
                alt="Minimalist sage smartwatch paired with a live PulseCare vital monitoring tablet"
                fallbackTitle="PulseCare Wearable Telemetry"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Why PulseCare? */}
      <section id="about" className="bg-white border-y border-[#ECE8DF] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-medium text-[#4A6B54]">Why PulseCare?</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#343A40] text-balance">
              Continuous visibility between checkups without clinical clutter.
            </h2>
            <p className="text-base text-[#5B636B] leading-relaxed">
              Early changes in heart rate, blood oxygen, temperature, and blood pressure often happen at home. PulseCare turns wearable telemetry into clear, calm updates for patients and actionable review queues for doctors.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-[20px] bg-[#FAF9F6] border border-[#E8E4DC] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#DCEDE2] text-[#24432F] flex items-center justify-center">
                <Watch className="w-5 h-5" />
              </div>
              <h3 className="font-display font-semibold text-lg text-[#343A40]">
                Wearable-Ready Collection
              </h3>
              <p className="text-sm text-[#5B636B] leading-relaxed">
                Supports physical ESP32 and MAX30102 optical sensors over authenticated APIs alongside a built-in realistic wearable demonstration simulator.
              </p>
            </div>

            <div className="rounded-[20px] bg-[#FAF9F6] border border-[#E8E4DC] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#D9D0F0] text-[#332757] flex items-center justify-center">
                <BellRing className="w-5 h-5" />
              </div>
              <h3 className="font-display font-semibold text-lg text-[#343A40]">
                Automated Pattern Detection
              </h3>
              <p className="text-sm text-[#5B636B] leading-relaxed">
                Every incoming reading is validated against configurable thresholds, flagging warning or critical anomalies and persisting complete historical logs.
              </p>
            </div>

            <div className="rounded-[20px] bg-[#FAF9F6] border border-[#E8E4DC] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#C9DFF0] text-[#1D425C] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-display font-semibold text-lg text-[#343A40]">
                Three Dedicated Portals
              </h3>
              <p className="text-sm text-[#5B636B] leading-relaxed">
                Strict role isolation ensures patients view only their own vitals, approved doctors monitor assigned patients, and administrators govern care assignments.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Sections 2, 3, 4, 5: Smart Monitoring, Real-Time Insights, Intelligent Alerts, Connected Care */}
      <section id="features" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-medium text-[#4A6B54]">Core Platform Capabilities</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#343A40]">
              Built from sensor ingestion to clinician follow-up.
            </h2>
          </div>
          <Link
            to="/portals"
            className="text-sm font-semibold text-[#2E5B3E] hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open a Portal</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Smart Health Monitoring (Asymmetric wide card) */}
          <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] overflow-hidden grid grid-cols-1 sm:grid-cols-2">
            <div className="p-7 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <span className="text-xs font-medium text-[#4A6B54]">
                  01 · Smart Health Monitoring
                </span>
                <h3 className="font-display font-bold text-xl text-[#343A40]">
                  Five vital dimensions tracked continuously
                </h3>
                <p className="text-sm text-[#5B636B] leading-relaxed">
                  Collects Heart Rate (BPM), Blood Oxygen (SpO2), Body Temperature, Systolic &amp; Diastolic Blood Pressure, and daily Activity steps with full timestamped history.
                </p>
              </div>
              <div className="text-xs text-[#6C757D] pt-2 border-t border-[#F0ECE3]">
                ESP32 + MAX30102 Ready · Demo Mode Included
              </div>
            </div>
            <div className="min-h-[220px] bg-[#FAF9F6]">
              <SafeImage
                src="/src/assets/images/wearable_sensor_hardware_1796902005785.jpg"
                alt="Wearable biometric sensor band and optical oximeter hardware module"
                fallbackTitle="Wearable Sensor Hardware"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Real-Time Health Insights */}
          <div className="lg:col-span-5 rounded-[20px] bg-[#DCEDE2]/45 border border-[#C6DEC9] p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#254A33] flex items-center justify-center">
                <Activity className="w-5 h-5" />
              </div>
              <span className="block text-xs font-medium text-[#254A33]">
                02 · Real-Time Health Insights
              </span>
              <h3 className="font-display font-bold text-xl text-[#343A40]">
                Live WebSocket telemetry and trend charts
              </h3>
              <p className="text-sm text-[#4A555C] leading-relaxed">
                Incoming wearable readings stream directly to patient and clinician charts across Today, 7-Day, 30-Day, and custom date ranges—with one-click PDF report exports.
              </p>
            </div>
            <p className="text-xs text-[#254A33] font-medium">
              Automatic chart updates · No manual refresh
            </p>
          </div>

          {/* Intelligent Alert System */}
          <div className="lg:col-span-5 rounded-[20px] bg-[#F5D5C5]/45 border border-[#EBC2AD] p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#66311A] flex items-center justify-center">
                <Thermometer className="w-5 h-5" />
              </div>
              <span className="block text-xs font-medium text-[#66311A]">
                03 · Intelligent Alert System
              </span>
              <h3 className="font-display font-bold text-xl text-[#343A40]">
                Threshold-backed warning &amp; critical alerts
              </h3>
              <p className="text-sm text-[#563D31] leading-relaxed">
                When readings cross configured demonstration bounds, PulseCare generates severity-tagged alerts, notifies both patient and assigned doctor, and tracks resolution remarks.
              </p>
            </div>
            <p className="text-xs text-[#66311A] font-medium">
              Configurable demonstration thresholds
            </p>
          </div>

          {/* Connected Patient-Doctor Care */}
          <div className="lg:col-span-7 rounded-[20px] bg-[#D9D0F0]/35 border border-[#C9BEE8] p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#332757] flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <span className="block text-xs font-medium text-[#332757]">
                04 · Connected Patient-Doctor Care
              </span>
              <h3 className="font-display font-bold text-xl text-[#343A40]">
                Verified clinician oversight and follow-up notes
              </h3>
              <p className="text-sm text-[#4B455C] leading-relaxed">
                Every doctor registration is verified by an administrator before accessing patient telemetry. Approved doctors review alerts, record follow-up notes, and export clinical summaries.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[#C9BEE8]/70 text-xs text-[#332757]">
              <div>
                <span className="block font-mono font-semibold text-base tabular-nums">3 Portals</span>
                <span>Patient · Doctor · Admin</span>
              </div>
              <div>
                <span className="block font-mono font-semibold text-base tabular-nums">5 Vitals</span>
                <span>HR · SpO2 · Temp · BP · Steps</span>
              </div>
              <div>
                <span className="block font-mono font-semibold text-base tabular-nums">PDF</span>
                <span>Clinical Report Export</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: How It Works */}
      <section id="how-it-works" className="bg-white border-y border-[#ECE8DF] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-medium text-[#4A6B54]">How It Works</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#343A40]">
              From wearable sensor to clinical follow-up in four steps.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                num: '01.',
                title: 'Pair Wearable or Demo Mode',
                desc: 'Patients link a registered hardware node or activate the built-in wearable simulator.',
                bg: 'bg-[#FAF9F6]',
              },
              {
                num: '02.',
                title: 'Stream & Validate Vitals',
                desc: 'Backend APIs validate incoming BPM, SpO2, temperature, BP, and steps into PostgreSQL.',
                bg: 'bg-[#DCEDE2]/45',
              },
              {
                num: '03.',
                title: 'Detect Unusual Readings',
                desc: 'The alert engine compares metrics against thresholds and routes real-time notifications.',
                bg: 'bg-[#F5D5C5]/45',
              },
              {
                num: '04.',
                title: 'Review & Follow Up',
                desc: 'Assigned doctors inspect charts, resolve alerts with remarks, and share guidance.',
                bg: 'bg-[#C9DFF0]/45',
              },
            ].map((step) => (
              <div
                key={step.num}
                className={`rounded-[20px] ${step.bg} border border-[#E8E4DC] p-6 space-y-2.5`}
              >
                <span className="font-mono text-sm font-semibold text-[#4A6B54]">{step.num}</span>
                <h3 className="font-display font-semibold text-base text-[#343A40]">{step.title}</h3>
                <p className="text-sm text-[#5B636B] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sections 7 & 8: Patient Benefits & Doctor Benefits */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Patient Benefits */}
          <div className="rounded-[22px] bg-white border border-[#E8E4DC] overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <SafeImage
                src="/src/assets/images/patient_portal_care_1796902005092.jpg"
                alt="Calm sunlit wellness room with minimalist wearable health band"
                fallbackTitle="Patient Wellness Portal"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#4A6B54]">For Patients</p>
                <h3 className="font-display font-bold text-2xl text-[#343A40]">
                  Calm daily clarity over your vitals
                </h3>
                <ul className="space-y-2 text-sm text-[#5B636B]">
                  <li className="flex items-start gap-2">
                    <UserCheck className="w-4 h-4 mt-0.5 text-[#4A6B54] shrink-0" />
                    <span>Live Heart Rate, SpO2, Temperature, Blood Pressure, and Step cards.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <UserCheck className="w-4 h-4 mt-0.5 text-[#4A6B54] shrink-0" />
                    <span>Immediate notices when readings step outside normal demonstration bounds.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <UserCheck className="w-4 h-4 mt-0.5 text-[#4A6B54] shrink-0" />
                    <span>Direct visibility into assigned doctor details and clinical follow-up notes.</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/patient/register"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#DCEDE2] text-[#24432F] font-semibold text-sm hover:bg-[#CBE3D3] transition-colors w-fit whitespace-nowrap"
              >
                <span>Register as Patient</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Doctor Benefits */}
          <div className="rounded-[22px] bg-white border border-[#E8E4DC] overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <SafeImage
                src="/src/assets/images/doctor_clinical_review_1796902006479.jpg"
                alt="Clinician desk with powder blue tablet showing patient vitals"
                fallbackTitle="Doctor Clinical Portal"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#3D2F66]">For Doctors</p>
                <h3 className="font-display font-bold text-2xl text-[#343A40]">
                  Focused clinical triage for assigned patients
                </h3>
                <ul className="space-y-2 text-sm text-[#5B636B]">
                  <li className="flex items-start gap-2">
                    <Cpu className="w-4 h-4 mt-0.5 text-[#3D2F66] shrink-0" />
                    <span>Prioritized patient roster sorted by Stable, Needs Attention, and Critical Alert.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Cpu className="w-4 h-4 mt-0.5 text-[#3D2F66] shrink-0" />
                    <span>Multi-vital trend charts with date filters and one-click PDF report exports.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Cpu className="w-4 h-4 mt-0.5 text-[#3D2F66] shrink-0" />
                    <span>Alert resolution workflow with clinical remarks and patient notifications.</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/doctor/register"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D9D0F0] text-[#332757] font-semibold text-sm hover:bg-[#CBC0EA] transition-colors w-fit whitespace-nowrap"
              >
                <span>Apply as Clinician</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E8E4DC] py-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <span className="font-display font-bold text-lg text-[#343A40]">PulseCare</span>
            <p className="text-xs text-[#6C757D] leading-relaxed">
              Smart Wearable Patient Health Monitoring Platform. Thresholds are configurable demonstration settings and do not diagnose medical conditions. Seek professional medical advice for concerning readings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm font-medium text-[#495057]">
            <Link to="/patient/login" className="hover:text-[#343A40] whitespace-nowrap">
              Patient Portal
            </Link>
            <Link to="/doctor/login" className="hover:text-[#343A40] whitespace-nowrap">
              Doctor Portal
            </Link>
            <Link to="/admin/login" className="hover:text-[#343A40] whitespace-nowrap">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
