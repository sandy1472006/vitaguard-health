import {
  Activity,
  AlertOctagon,
  Bell,
  CheckCircle2,
  ClipboardPlus,
  Download,
  Droplets,
  Footprints,
  HeartPulse,
  History,
  LayoutDashboard,
  Pill,
  Play,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Square,
  Stethoscope,
  Thermometer,
  User,
  Watch,
  Wind,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MedicationCareSection } from '../../components/medication/MedicationCareSection';
import {
  AlertCategoryTag,
  DataQualityTag,
  DemoDataNotice,
  EmptyState,
  MedicalDisclaimerBanner,
  OfflineSyncBar,
  PortalShell,
  StatusTag,
  type NavItem,
  type NotificationItem,
} from '../../components/ui/PastelPrimitives';
import { useAuth } from '../../context/AuthContext';
import type { MedicationHistoryEvent } from '../../lib/medicationUtils';
import {
  loadCachedDashboardSnapshot,
  saveCachedDashboardSnapshot,
  useOfflineSync,
} from '../../lib/offlineSync';
import { exportPatientHealthPdf } from '../../lib/pdfReport';

interface PatientProfile {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  age: number | null;
  gender: string | null;
  emergencyContact: string | null;
  medicalHistory: string | null;
  healthStatus: 'normal' | 'attention' | 'critical';
}

interface Reading {
  id: number;
  heartRate: number;
  spo2: number;
  bodyTemperature: number;
  skinTemperature: number | null;
  respiratoryRate: number | null;
  systolicBp: number;
  diastolicBp: number;
  steps: number;
  activityLevel: string;
  sleepContext: string;
  signalQualityScore: number;
  madScore: number;
  dataStatus: string;
  sensorSource: string;
  news2Score: number;
  environmentalPm25: number | null;
  environmentalMq9Ppm: number | null;
  isOfflineQueued: boolean;
  isSimulated: boolean;
  overallStatus: string;
  recordedAt: string;
}

interface WearableDevice {
  id: number;
  deviceIdentifier: string;
  deviceName: string;
  hardwareType: string;
  connectionStatus: 'connected' | 'disconnected' | 'simulating';
  operatingMode: 'simulation' | 'hardware' | 'disconnected';
  isSimulated: boolean;
  batteryLevel: number;
  firmwareVersion: string;
  hasPpg: boolean;
  hasImu: boolean;
  hasHaptic: boolean;
  hasSosButton: boolean;
  loraNodeId: string | null;
  lastHapticAt: string | null;
  lastSosAt: string | null;
  lastSyncAt: string | null;
}

interface AlertRow {
  id: number;
  parameterName: string;
  recordedValue: string;
  thresholdNote: string;
  severity: 'warning' | 'critical';
  alertCategory: string;
  status: 'open' | 'reviewed' | 'resolved';
  acknowledgementStatus: string;
  trustedBaselineSnapshot: string | null;
  adaptiveBaselineSnapshot: string | null;
  trendSummary: string | null;
  dataQuality: string;
  suggestedAction: string | null;
  doctorRemarks: string | null;
  isSimulated: boolean;
  createdAt: string;
}

interface BaselineRow {
  id: number;
  anchorType: 'awake_rest' | 'sleep_rest';
  parameterName: string;
  trustedMean: number;
  adaptiveMean: number;
  baselineMad: number;
  cusumPos: number;
  cusumNeg: number;
  cusumThreshold: number;
  isFrozen: boolean;
  driftDetected: boolean;
  recoveryStatus: string;
  frozenReason: string | null;
}

interface SymptomRow {
  id: number;
  symptoms: string;
  severity: string;
  notes: string | null;
  recordedAt: string;
}

interface MedicationRow {
  id: number;
  doctorId?: number | null;
  doctorName?: string | null;
  name: string;
  dosage: string;
  scheduleLabel: string;
  frequency?: string | null;
  reminderTime: string;
  reminderTimes?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  durationDays?: number | null;
  instructions: string | null;
  status?: string | null;
  isActive: boolean;
  discontinuedAt?: string | null;
  discontinuedReason?: string | null;
  createdAt?: string;
}

interface MedicationLogRow {
  id: number;
  medicationId: number;
  status: string;
  scheduledFor: string;
  acknowledgedAt: string | null;
  notes: string | null;
  createdAt: string;
}

interface EnvExposureRow {
  id: number;
  pm25: number;
  pm10: number;
  mq9Ppm: number;
  sensorStatus: string;
  isSimulated: boolean;
  correlatedVitalNote: string | null;
  notes: string | null;
  recordedAt: string;
}

interface RecheckRequestRow {
  id: number;
  requestedReason: string;
  status: 'pending' | 'completed';
  patientNotes: string | null;
  createdAt: string;
  completedAt: string | null;
}

interface SosEventRow {
  id: number;
  triggerSource: string;
  status: 'active' | 'acknowledged' | 'resolved';
  notes: string | null;
  hapticAckSent: boolean;
  createdAt: string;
}

interface DoctorInfo {
  doctorId: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  specialization: string;
  hospitalClinic: string;
  medicalRegNumber: string;
}

interface DoctorNote {
  id: number;
  note: string;
  followUpAction: string | null;
  createdAt: string;
  doctorName: string;
}

interface Threshold {
  parameterName: string;
  displayLabel: string;
  unit: string;
  normalMin: number;
  normalMax: number;
  warningMin: number | null;
  warningMax: number | null;
  criticalMin: number | null;
  criticalMax: number | null;
}

interface PatientDashboardData {
  patient: PatientProfile;
  latestReading: Reading | null;
  readings: Reading[];
  recentReadings: Reading[];
  devices: WearableDevice[];
  simulation: { active: boolean; deviceId: number | null; scenario: string | null; startedAt: string | null };
  alerts: AlertRow[];
  notifications: NotificationItem[];
  assignedDoctor: DoctorInfo | null;
  doctorNotes: DoctorNote[];
  thresholds: Threshold[];
  baselines: BaselineRow[];
  symptoms: SymptomRow[];
  medications: MedicationRow[];
  medicationLogs: MedicationLogRow[];
  medicationHistoryEvents?: MedicationHistoryEvent[];
  environmentalExposures: EnvExposureRow[];
  recheckRequests: RecheckRequestRow[];
  sosEvents: SosEventRow[];
}

const SIM_SCENARIOS = [
  { value: 'circadian', label: 'Circadian Baseline (Awake/Sleep)' },
  { value: 'gradual_deterioration', label: 'Gradual Deterioration (CUSUM Freeze)' },
  { value: 'acute_spike', label: 'Acute Vital Spike (SOS_URGENT)' },
  { value: 'noisy_artifact', label: 'Motion Artifact / Noisy PPG' },
  { value: 'missing_stale', label: 'Missing / Stale Telemetry Packet' },
  { value: 'env_mq9_spike', label: 'Indoor MQ-9 & PM2.5 Spike' },
  { value: 'exercise_normal', label: 'Exercise Active (Baseline Gated)' },
  { value: 'sleep_rest', label: 'Sleep Rest Anchor' },
] as const;

const SYMPTOM_OPTIONS = [
  'Shortness of breath',
  'Dizziness / Lightheaded',
  'Chest tightness',
  'Fatigue',
  'Fever / Chills',
  'Palpitations',
  'Cough',
  'Feeling well',
];

export default function PatientDashboard() {
  const { apiFetch, logout, lastEvent } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'custom'>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [cachedNotice, setCachedNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [simScenario, setSimScenario] = useState('circadian');

  // Manual reading / recheck forms
  const [manualReading, setManualReading] = useState({
    heartRate: '74',
    spo2: '98.0',
    bodyTemperature: '36.7',
    respiratoryRate: '16',
    systolicBp: '118',
    diastolicBp: '76',
    sleepContext: 'awake_rest' as 'awake_rest' | 'sleep_rest' | 'active',
  });
  const [recheckReply, setRecheckReply] = useState<Record<number, { hr: string; spo2: string; notes: string }>>({});

  // Symptom check-in form
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(['Feeling well']);
  const [symptomSeverity, setSymptomSeverity] = useState<'mild' | 'moderate' | 'severe'>('mild');
  const [symptomNotes, setSymptomNotes] = useState('');

  // Environmental exposure form
  const [envForm, setEnvForm] = useState({ pm25: '16.5', pm10: '28.0', mq9Ppm: '7.5', notes: '' });

  // Device registration
  const [newDevice, setNewDevice] = useState({
    deviceIdentifier: '',
    deviceName: '',
    hardwareType: 'simulated' as 'simulated' | 'esp32_max30102' | 'esp32_ppg_imu_lora' | 'smartwatch_api',
    loraNodeId: '',
  });
  const [provisionedKey, setProvisionedKey] = useState<string | null>(null);

  // Profile & password forms
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phoneNumber: '',
    age: '',
    gender: '',
    emergencyContact: '',
    medicalHistory: '',
  });
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && customFrom) qs.set('from', customFrom);
      if (range === 'custom' && customTo) qs.set('to', customTo);

      const res = await apiFetch(`/api/patient/dashboard?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Failed to load health dashboard.');
        return;
      }
      setData(json);
      setCachedNotice(null);
      saveCachedDashboardSnapshot('patient_dashboard', json);

      if (json.simulation?.scenario) {
        setSimScenario(json.simulation.scenario);
      }
      if (json.patient) {
        setProfileForm({
          fullName: json.patient.fullName ?? '',
          phoneNumber: json.patient.phoneNumber ?? '',
          age: json.patient.age ? String(json.patient.age) : '',
          gender: json.patient.gender ?? 'Prefer not to say',
          emergencyContact: json.patient.emergencyContact ?? '',
          medicalHistory: json.patient.medicalHistory ?? '',
        });
      }
    } catch {
      const cached = await loadCachedDashboardSnapshot<PatientDashboardData>('patient_dashboard');
      if (cached) {
        setData(cached.data);
        setCachedNotice(`Showing cached offline snapshot from ${new Date(cached.savedAt).toLocaleTimeString()}`);
      } else {
        setError('Unable to reach PulseCare server.');
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, range, customFrom, customTo]);

  const offline = useOfflineSync(apiFetch, () => {
    showToast('Offline queue synchronized with server.');
    loadDashboard();
  });

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!lastEvent) return;
    if (
      [
        'reading:new',
        'alert:new',
        'alert:updated',
        'notification:new',
        'device:status',
        'baseline:updated',
        'recheck:new',
        'sos:new',
        'sos:updated',
        'medication:updated',
      ].includes(lastEvent.type)
    ) {
      loadDashboard();
    }
  }, [lastEvent, loadDashboard]);

  const handleToggleSimulation = async () => {
    if (!data) return;
    const endpoint = data.simulation.active
      ? '/api/patient/simulator/stop'
      : '/api/patient/simulator/start';
    const res = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ scenario: simScenario }),
    });
    if (res.ok) {
      showToast(
        data.simulation.active
          ? 'Wearable simulation paused.'
          : `Wearable simulation active (${simScenario}).`,
      );
      loadDashboard();
    }
  };

  const handleTriggerScenarioTick = async (mode: string) => {
    const body =
      mode === 'warning' || mode === 'critical' ? { severity: mode } : { scenario: mode };
    const res = await apiFetch('/api/patient/simulator/anomaly', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.ok) {
      showToast(`Simulated telemetry tick (${mode}) processed.`);
      loadDashboard();
    }
  };

  const handleTriggerSos = async (triggerSource: 'portal_button' | 'wearable_sos_sim') => {
    const res = await apiFetch('/api/patient/sos', {
      method: 'POST',
      body: JSON.stringify({
        triggerSource,
        deviceId: data?.devices[0]?.id,
        notes:
          triggerSource === 'wearable_sos_sim'
            ? 'Triggered via simulated wearable tactile SOS button (haptic ack active).'
            : 'Triggered via Patient Portal SOS Urgent Help control.',
      }),
    });
    if (res.ok) {
      showToast('SOS Urgent Help dispatched. Haptic confirmation logged.');
      loadDashboard();
    } else {
      setError('Failed to dispatch SOS alert.');
    }
  };

  const handleSubmitManualReading = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      heartRate: Number(manualReading.heartRate),
      spo2: Number(manualReading.spo2),
      bodyTemperature: Number(manualReading.bodyTemperature),
      respiratoryRate: Number(manualReading.respiratoryRate),
      systolicBp: Number(manualReading.systolicBp),
      diastolicBp: Number(manualReading.diastolicBp),
      sleepContext: manualReading.sleepContext,
      activityLevel: manualReading.sleepContext === 'active' ? 'active' : 'resting',
      sensorSource: 'manual_recheck',
      recordedAt: new Date().toISOString(),
    };

    if (!offline.isOnline) {
      await offline.enqueueItem('health_reading', payload);
      showToast('Offline mode: reading queued in IndexedDB for automatic sync.');
      return;
    }

    const res = await apiFetch('/api/patient/readings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast('Manual vitals evaluated through VitaGuard clinical pipeline.');
      loadDashboard();
    } else {
      const json = await res.json();
      setError(json.error ?? 'Could not submit reading.');
    }
  };

  const handleSubmitSymptoms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSymptoms.length === 0) return;
    const payload = {
      symptoms: selectedSymptoms,
      severity: symptomSeverity,
      notes: symptomNotes.trim() || undefined,
      recordedAt: new Date().toISOString(),
    };

    if (!offline.isOnline) {
      await offline.enqueueItem('symptom_checkin', payload);
      setSymptomNotes('');
      showToast('Offline mode: symptom check-in queued for sync.');
      return;
    }

    const res = await apiFetch('/api/patient/symptoms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSymptomNotes('');
      showToast('Symptom check-in saved.');
      loadDashboard();
    }
  };

  const handleMedicationAck = async (
    medId: number,
    status: 'acknowledged_self_reported' | 'missed',
    scheduledFor?: string,
  ) => {
    const payload = {
      medicationId: medId,
      status,
      scheduledFor: scheduledFor || new Date().toISOString().slice(0, 10),
    };

    if (!offline.isOnline) {
      await offline.enqueueItem('medication_ack', payload);
      showToast('Offline mode: medication acknowledgement queued.');
      return;
    }

    const res = await apiFetch(`/api/patient/medications/${medId}/ack`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast(
        status === 'acknowledged_self_reported'
          ? 'Medication dose acknowledged (self-reported).'
          : 'Medication dose logged as missed.',
      );
      await loadDashboard();
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error ?? 'Unable to record medication status.');
    }
  };

  const handleLogEnvironment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/patient/environment', {
      method: 'POST',
      body: JSON.stringify({
        pm25: Number(envForm.pm25),
        pm10: Number(envForm.pm10),
        mq9Ppm: Number(envForm.mq9Ppm),
        notes: envForm.notes || undefined,
        isSimulated: true,
      }),
    });
    if (res.ok) {
      setEnvForm({ ...envForm, notes: '' });
      showToast('Contextual air quality snapshot recorded.');
      loadDashboard();
    }
  };

  const handleCompleteRecheck = async (recheckId: number) => {
    const draft = recheckReply[recheckId] ?? { hr: '76', spo2: '97.8', notes: 'Resting calmly' };
    const res = await apiFetch(`/api/patient/rechecks/${recheckId}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        heartRate: Number(draft.hr),
        spo2: Number(draft.spo2),
        patientNotes: draft.notes,
      }),
    });
    if (res.ok) {
      showToast('Follow-up recheck submitted to clinician.');
      loadDashboard();
    }
  };

  const handleSwitchDeviceMode = async (
    deviceId: number,
    operatingMode: 'simulation' | 'hardware' | 'disconnected',
  ) => {
    const res = await apiFetch(`/api/patient/devices/${deviceId}/mode`, {
      method: 'PATCH',
      body: JSON.stringify({ operatingMode }),
    });
    if (res.ok) {
      showToast(`Device switched to ${operatingMode} mode.`);
      loadDashboard();
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setProvisionedKey(null);
    const res = await apiFetch('/api/patient/devices', {
      method: 'POST',
      body: JSON.stringify(newDevice),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Device registration failed.');
      return;
    }
    if (json.provisionedIngestKey) {
      setProvisionedKey(json.provisionedIngestKey);
    }
    setNewDevice({ deviceIdentifier: '', deviceName: '', hardwareType: 'simulated', loraNodeId: '' });
    showToast('Wearable device registered.');
    loadDashboard();
  };

  const handleDisconnectDevice = async (deviceId: number) => {
    const res = await apiFetch(`/api/patient/devices/${deviceId}/disconnect`, { method: 'POST' });
    if (res.ok) {
      showToast('Wearable device disconnected.');
      loadDashboard();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/patient/profile', {
      method: 'PATCH',
      body: JSON.stringify({ ...profileForm, age: Number(profileForm.age) }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to save profile.');
      return;
    }
    showToast('Patient profile saved.');
    loadDashboard();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(pwForm),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Password update failed.');
      return;
    }
    setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    showToast('Password updated.');
  };

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/api/patient/notifications/${id}/read`, { method: 'PATCH' });
    loadDashboard();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/patient/notifications/read-all', { method: 'PATCH' });
    loadDashboard();
  };

  const unreadCount = data?.notifications.filter((n) => !n.isRead).length ?? 0;
  const pendingRecheckCount = data?.recheckRequests.filter((r) => r.status === 'pending').length ?? 0;

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'my-health', label: 'Baselines & Trends', icon: Activity },
    { id: 'care-log', label: 'Symptoms & Meds', icon: Pill },
    { id: 'environment', label: 'Environment & Rechecks', icon: Wind, badge: pendingRecheckCount },
    { id: 'history', label: 'Health History', icon: History },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'my-doctor', label: 'My Doctor', icon: Stethoscope },
    { id: 'wearables', label: 'Wearable Devices', icon: Watch },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const chartData = (data?.readings ?? [])
    .filter((r) => r.dataStatus !== 'MISSING' && r.heartRate > 0)
    .map((r) => ({
      time: new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      heartRate: r.heartRate,
      spo2: r.spo2,
      rr: r.respiratoryRate ?? 16,
      temp: r.bodyTemperature,
      systolic: r.systolicBp,
      diastolic: r.diastolicBp,
      steps: r.steps,
      news2: r.news2Score,
    }));

  const latest = data?.latestReading ?? null;
  const hasSimulatedData =
    data?.simulation.active || latest?.isSimulated || data?.devices.some((d) => d.isSimulated);
  const dailySteps = latest?.steps ?? 0;
  const stepGoal = 8000;
  const stepPct = Math.min(100, Math.round((dailySteps / stepGoal) * 100));

  const awakeHrBaseline = data?.baselines.find(
    (b) => b.anchorType === 'awake_rest' && b.parameterName === 'heart_rate',
  );
  const sleepHrBaseline = data?.baselines.find(
    (b) => b.anchorType === 'sleep_rest' && b.parameterName === 'heart_rate',
  );
  const anyBaselineFrozen = data?.baselines.some((b) => b.isFrozen) ?? false;
  const activeSos = data?.sosEvents.find((s) => s.status === 'active');

  return (
    <PortalShell
      portalTheme="patient"
      portalLabel="Patient Wellness Portal"
      userName={data?.patient.fullName ?? 'Patient'}
      userSubtitle={data?.patient.email ?? ''}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      notifications={data?.notifications ?? []}
      onMarkNotificationRead={handleMarkRead}
      onMarkAllRead={handleMarkAllRead}
      onLogout={logout}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <OfflineSyncBar
            isOnline={offline.isOnline}
            simulatedOffline={offline.simulatedOffline}
            onToggleOffline={() => offline.setSimulatedOffline(!offline.simulatedOffline)}
            pendingCount={offline.pendingCount}
            syncing={offline.syncing}
            lastSyncedAt={offline.lastSyncedAt}
            onSyncNow={() => offline.flushQueue()}
          />
          {data?.patient && (
            <StatusTag
              status={data.patient.healthStatus}
              label={
                data.patient.healthStatus === 'normal'
                  ? 'Overall: Normal'
                  : data.patient.healthStatus === 'attention'
                    ? 'Needs Attention'
                    : 'Critical Alert'
              }
            />
          )}
        </div>
      }
    >
      {toast && (
        <div className="rounded-xl bg-[#DCEDE2] border border-[#B5D6C0] px-4 py-3 text-sm text-[#166534] font-medium">
          {toast}
        </div>
      )}
      {cachedNotice && (
        <div className="rounded-xl bg-[#F6E5AE]/70 border border-[#E5CF8B] px-4 py-2.5 text-xs text-[#92400E] font-medium">
          {cachedNotice} · Pending offline queue items ({offline.pendingCount}) will sync automatically once reconnected.
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#F2B8B5]/50 border border-[#E69D99] px-4 py-3 text-sm text-[#991B1B] flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-36 rounded-[20px] bg-white border border-[#E8E4DC] animate-pulse" />
          ))}
        </div>
      ) : !data ? (
        <EmptyState
          title="Unable to load patient dashboard"
          description="Please check your connection and try refreshing."
          action={
            <button
              type="button"
              onClick={loadDashboard}
              className="px-4 py-2 rounded-xl bg-[#A8C3AD] text-[#19324D] font-semibold text-sm"
            >
              Retry
            </button>
          }
        />
      ) : (
        <>
          {hasSimulatedData && <DemoDataNotice />}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Active SOS or Pending Recheck Callout */}
              {activeSos && (
                <div className="rounded-[18px] bg-[#F2B8B5]/70 border border-[#DF9894] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#991B1B] shrink-0" />
                    <div>
                      <p className="font-semibold text-sm text-[#991B1B]">
                        Active SOS Signal Dispatched ({activeSos.triggerSource.replace(/_/g, ' ')})
                      </p>
                      <p className="text-xs text-[#991B1B]">
                        Haptic confirmation: {activeSos.hapticAckSent ? 'Acknowledged' : 'Pending'} ·{' '}
                        {new Date(activeSos.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                  <StatusTag status="critical" label="Awaiting Clinician Ack" />
                </div>
              )}

              {pendingRecheckCount > 0 && (
                <div className="rounded-[18px] bg-[#F6E5AE]/70 border border-[#E5CF8B] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm text-[#92400E]">
                      {pendingRecheckCount} Calm Recheck Request{pendingRecheckCount > 1 ? 's' : ''} Pending
                    </p>
                    <p className="text-xs text-[#92400E]">
                      {data.recheckRequests.find((r) => r.status === 'pending')?.requestedReason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('environment')}
                    className="px-3.5 py-2 rounded-xl bg-white text-[#92400E] text-xs font-semibold border border-[#DEC47C] cursor-pointer whitespace-nowrap"
                  >
                    Submit Recheck →
                  </button>
                </div>
              )}

              {/* Top Status + Scenario Simulator + SOS Controls */}
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">
                      VitaGuard Telemetry Status ·{' '}
                      {latest
                        ? `Last reading ${new Date(latest.recordedAt).toLocaleTimeString()}`
                        : 'Awaiting first wearable reading'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display font-bold text-xl text-[#19324D]">
                        {data.patient.healthStatus === 'normal'
                          ? 'Vitals align with your protected resting baseline'
                          : data.patient.healthStatus === 'attention'
                            ? 'One or more readings flagged for review or recheck'
                            : 'Urgent clinical alert or SOS active'}
                      </h2>
                      <StatusTag status={data.patient.healthStatus} />
                      {latest && <DataQualityTag status={latest.dataStatus} />}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTriggerSos('portal_button')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F2B8B5] text-[#991B1B] text-xs font-bold hover:bg-[#E8A39F] cursor-pointer whitespace-nowrap"
                    >
                      <AlertOctagon className="w-4 h-4" />
                      <span>SOS Urgent Help</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerSos('wearable_sos_sim')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F5D5C5] text-[#92400E] text-xs font-semibold hover:bg-[#EFC3AD] cursor-pointer whitespace-nowrap"
                    >
                      <span>Sim Band SOS</span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F0ECE3] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Simulation Scenario"
                      value={simScenario}
                      onChange={(e) => setSimScenario(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs font-medium"
                    >
                      {SIM_SCENARIOS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleToggleSimulation}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        data.simulation.active
                          ? 'bg-[#F2B8B5] text-[#991B1B] hover:bg-[#EAA4A0]'
                          : 'bg-[#A8C3AD] text-[#19324D] hover:bg-[#97B79D]'
                      }`}
                    >
                      {data.simulation.active ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{data.simulation.active ? 'Stop Demo Stream' : 'Start Scenario Stream'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTriggerScenarioTick('warning')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F6E5AE] text-[#92400E] text-xs font-semibold hover:bg-[#EFE09E] cursor-pointer whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Test Warning</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerScenarioTick('critical')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F5D5C5] text-[#92400E] text-xs font-semibold hover:bg-[#EFC4AE] cursor-pointer whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Test Critical</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerScenarioTick('noisy_artifact')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D9D0F0]/65 text-[#19324D] text-xs font-semibold hover:bg-[#D9D0F0] cursor-pointer whitespace-nowrap"
                    >
                      <span>Test Artifact</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Protected Baseline & NEWS2 Summary Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">NEWS2 Reference Score</span>
                    <span className="text-xs font-semibold text-[#19324D]">Support Aid Only</span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono font-bold text-3xl text-[#19324D] tabular-nums">
                      {latest ? latest.news2Score : '0'}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      {(latest?.news2Score ?? 0) >= 7
                        ? 'High clinical risk band'
                        : (latest?.news2Score ?? 0) >= 5
                          ? 'Medium risk band'
                          : 'Low reference band'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                    Context: {latest?.sleepContext ?? 'awake_rest'} · MAD: {latest?.madScore ?? 0}
                  </p>
                </div>

                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Awake Resting Baseline (HR)</span>
                    <StatusTag status={anyBaselineFrozen ? 'frozen' : 'stable'} />
                  </div>
                  <div className="flex items-baseline gap-3">
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Trusted Anchor</span>
                      <span className="font-mono font-bold text-2xl text-[#166534] tabular-nums">
                        {awakeHrBaseline ? `${awakeHrBaseline.trustedMean}` : '—'}
                      </span>
                    </div>
                    <span className="text-xs text-[#64748B]">vs</span>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Bounded Adaptive</span>
                      <span className="font-mono font-bold text-2xl text-[#19324D] tabular-nums">
                        {awakeHrBaseline ? `${awakeHrBaseline.adaptiveMean}` : '—'}
                      </span>
                    </div>
                    <span className="text-xs text-[#64748B]">BPM</span>
                  </div>
                  <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                    Sleep Anchor: {sleepHrBaseline?.trustedMean ?? '—'} bpm · CUSUM:{' '}
                    {awakeHrBaseline?.cusumPos ?? 0}/{awakeHrBaseline?.cusumThreshold ?? 14}
                  </p>
                </div>

                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Quick Log Reading</span>
                    <span className="text-[11px] text-[#166534] font-medium">
                      {offline.isOnline ? 'Direct Sync' : 'Queues Offline'}
                    </span>
                  </div>
                  <form onSubmit={handleSubmitManualReading} className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-[#334155]">HR (bpm)</label>
                      <input
                        type="number"
                        value={manualReading.heartRate}
                        onChange={(e) => setManualReading({ ...manualReading, heartRate: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#334155]">SpO2 (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={manualReading.spo2}
                        onChange={(e) => setManualReading({ ...manualReading, spo2: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        className="w-full py-1.5 rounded-lg bg-[#A8C3AD] text-[#19324D] font-semibold cursor-pointer"
                      >
                        Log
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* 5 Vital Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Heart Rate</span>
                    <span className="w-8 h-8 rounded-xl bg-[#F5D5C5]/60 text-[#92400E] flex items-center justify-center">
                      <HeartPulse className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono font-bold text-3xl text-[#19324D] tabular-nums">
                      {latest && latest.dataStatus !== 'MISSING' ? latest.heartRate : '—'}
                    </span>
                    <span className="text-xs text-[#64748B]">BPM</span>
                  </div>
                  <div className="h-12">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.slice(-12)}>
                        <Line type="monotone" dataKey="heartRate" stroke="#C87E62" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Blood Oxygen &amp; RR</span>
                    <span className="w-8 h-8 rounded-xl bg-[#C9DFF0]/70 text-[#19324D] flex items-center justify-center">
                      <Droplets className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono font-bold text-3xl text-[#19324D] tabular-nums">
                      {latest && latest.dataStatus !== 'MISSING' ? latest.spo2.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      % · RR {latest?.respiratoryRate ?? '—'}/m
                    </span>
                  </div>
                  <div className="h-12">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.slice(-12)}>
                        <Line type="monotone" dataKey="spo2" stroke="#5A93BC" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Body Temperature</span>
                    <span className="w-8 h-8 rounded-xl bg-[#F6E5AE]/80 text-[#92400E] flex items-center justify-center">
                      <Thermometer className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono font-bold text-3xl text-[#19324D] tabular-nums">
                      {latest && latest.dataStatus !== 'MISSING' ? latest.bodyTemperature.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs text-[#64748B]">°C</span>
                  </div>
                  <div className="h-12">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.slice(-12)}>
                        <Line type="monotone" dataKey="temp" stroke="#B89230" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Blood Pressure</span>
                    <span className="w-8 h-8 rounded-xl bg-[#D9D0F0]/75 text-[#19324D] flex items-center justify-center">
                      <Activity className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono font-bold text-2xl sm:text-3xl text-[#19324D] tabular-nums">
                      {latest && latest.dataStatus !== 'MISSING'
                        ? `${latest.systolicBp}/${latest.diastolicBp}`
                        : '—'}
                    </span>
                    <span className="text-xs text-[#64748B]">mmHg</span>
                  </div>
                  <div className="h-12">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.slice(-12)}>
                        <Line type="monotone" dataKey="systolic" stroke="#7E6BA8" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Daily Activity</span>
                    <span className="w-8 h-8 rounded-xl bg-[#DCEDE2] text-[#166534] flex items-center justify-center">
                      <Footprints className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono font-bold text-3xl text-[#19324D] tabular-nums">
                      {latest ? dailySteps.toLocaleString() : '—'}
                    </span>
                    <span className="text-xs text-[#64748B]">steps</span>
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <div className="h-2 rounded-full bg-[#EFECE4] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#7CA685] transition-all"
                        style={{ width: `${stepPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      {stepPct}% of 8,000 goal · {latest?.activityLevel ?? 'idle'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Charts + Doctor & Wearable Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display font-bold text-base text-[#243B53]">
                        Heart Rate vs Protected Resting Baseline
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Trusted awake anchor ({awakeHrBaseline?.trustedMean ?? 74} BPM) protects against gradual drift
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('my-health')}
                      className="text-xs font-semibold text-[#166534] hover:underline cursor-pointer"
                    >
                      Baselines &amp; Trends →
                    </button>
                  </div>

                  {chartData.length === 0 ? (
                    <EmptyState
                      title="No readings recorded yet"
                      description="Start the scenario wearable stream above or log manual vitals."
                    />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="hrFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#A8C3AD" stopOpacity={0.45} />
                              <stop offset="95%" stopColor="#A8C3AD" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                          <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#6C757D' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#6C757D' }} />
                          <Tooltip />
                          {awakeHrBaseline && (
                            <ReferenceLine
                              y={awakeHrBaseline.trustedMean}
                              stroke="#254A33"
                              strokeDasharray="4 4"
                              label={{ value: 'Trusted Baseline', fontSize: 10, fill: '#254A33' }}
                            />
                          )}
                          <Area
                            type="monotone"
                            dataKey="heartRate"
                            name="Heart Rate (BPM)"
                            stroke="#558260"
                            fill="url(#hrFill)"
                            strokeWidth={2}
                          />
                          <Line
                            type="monotone"
                            dataKey="spo2"
                            name="SpO2 (%)"
                            stroke="#5A93BC"
                            strokeWidth={2}
                            dot={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 space-y-6">
                  <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-semibold text-base text-[#243B53]">
                        Assigned Doctor
                      </h3>
                      <Stethoscope className="w-4 h-4 text-[#166534]" />
                    </div>
                    {data.assignedDoctor ? (
                      <div className="space-y-1.5 text-sm">
                        <p className="font-semibold text-[#243B53]">{data.assignedDoctor.fullName}</p>
                        <p className="text-xs text-[#64748B]">
                          {data.assignedDoctor.specialization} · {data.assignedDoctor.hospitalClinic}
                        </p>
                        <p className="text-xs text-[#64748B]">{data.assignedDoctor.email}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        No doctor assigned yet. An administrator can pair you with an approved clinician.
                      </p>
                    )}
                  </div>

                  <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-semibold text-base text-[#243B53]">
                        Wearable Node
                      </h3>
                      <Watch className="w-4 h-4 text-[#166534]" />
                    </div>
                    {data.devices[0] ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#475569] truncate">
                            {data.devices[0].deviceName}
                          </span>
                          <StatusTag status={data.devices[0].connectionStatus} />
                        </div>
                        <p className="text-xs text-[#64748B] font-mono tabular-nums">
                          Mode: {data.devices[0].operatingMode} · Battery {data.devices[0].batteryLevel}%
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          Sensors: {data.devices[0].hasPpg ? 'PPG' : ''} {data.devices[0].hasImu ? '· IMU' : ''}{' '}
                          {data.devices[0].hasHaptic ? '· Haptic' : ''}{' '}
                          {data.devices[0].loraNodeId ? `· LoRa ${data.devices[0].loraNodeId}` : ''}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">No wearable paired yet.</p>
                    )}
                  </div>
                </div>
              </div>

              <MedicalDisclaimerBanner />
            </div>
          )}

          {/* BASELINES & TRENDS TAB */}
          {activeTab === 'my-health' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E8E4DC] rounded-[20px] p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {(['today', '7d', '30d', 'custom'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        range === r
                          ? 'bg-[#DCEDE2] text-[#166534]'
                          : 'bg-[#FAF9F6] text-[#475569] hover:bg-[#EFECE4]'
                      }`}
                    >
                      {r === 'today'
                        ? 'Today'
                        : r === '7d'
                          ? 'Last 7 Days'
                          : r === '30d'
                            ? 'Last 30 Days'
                            : 'Custom Range'}
                    </button>
                  ))}
                  {range === 'custom' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] text-xs"
                      />
                      <span className="text-xs text-[#64748B]">to</span>
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] text-xs"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    exportPatientHealthPdf({
                      patientName: data.patient.fullName,
                      age: data.patient.age,
                      gender: data.patient.gender,
                      healthStatus: data.patient.healthStatus,
                      doctorName: data.assignedDoctor?.fullName,
                      rangeLabel: range.toUpperCase(),
                      readings: data.readings,
                      alerts: data.alerts,
                      notes: data.doctorNotes,
                      baselines: data.baselines,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#343A40] text-white text-xs font-semibold hover:bg-[#23272B] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Health PDF</span>
                </button>
              </div>

              {/* Dual-Anchor Protected Baselines Table */}
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div>
                  <h2 className="font-display font-bold text-base text-[#243B53]">
                    Dual-Anchor Protected Resting Baselines (Awake Rest vs Sleep Rest)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Adaptive baselines are bounded within ±8% and automatically freeze via two-sided CUSUM if sustained drift occurs.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E4DC] text-xs text-[#64748B]">
                        <th className="py-2 pr-3 font-medium">Anchor</th>
                        <th className="py-2 px-3 font-medium">Vital</th>
                        <th className="py-2 px-3 font-medium text-right">Trusted Mean</th>
                        <th className="py-2 px-3 font-medium text-right">Adaptive Mean</th>
                        <th className="py-2 px-3 font-medium text-right">MAD</th>
                        <th className="py-2 px-3 font-medium text-right">CUSUM (+ / -)</th>
                        <th className="py-2 pl-3 font-medium">Governance State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                      {data.baselines.map((b) => (
                        <tr key={b.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-2.5 pr-3 text-xs font-medium text-[#475569]">{b.anchorType}</td>
                          <td className="py-2.5 px-3 text-xs text-[#475569]">{b.parameterName}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#166534]">
                            {b.trustedMean}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {b.adaptiveMean}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#64748B]">
                            {b.baselineMad}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#64748B]">
                            +{b.cusumPos} / -{b.cusumNeg}
                          </td>
                          <td className="py-2.5 pl-3">
                            <StatusTag status={b.isFrozen ? 'frozen' : 'stable'} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h3 className="font-display font-semibold text-base text-[#243B53]">
                    Heart Rate vs Trusted Baseline (BPM)
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        {awakeHrBaseline && (
                          <ReferenceLine y={awakeHrBaseline.trustedMean} stroke="#254A33" strokeDasharray="4 4" />
                        )}
                        <Area
                          type="monotone"
                          dataKey="heartRate"
                          stroke="#C87E62"
                          fill="#F5D5C5"
                          fillOpacity={0.55}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h3 className="font-display font-semibold text-base text-[#243B53]">
                    Blood Oxygen (SpO2 %) &amp; Respiratory Rate
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="spo2" name="SpO2 %" stroke="#4D89B5" strokeWidth={2} />
                        <Line type="monotone" dataKey="rr" name="RR /min" stroke="#7E6BA8" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h3 className="font-display font-semibold text-base text-[#243B53]">
                    Blood Pressure (Systolic / Diastolic mmHg)
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="systolic" name="Systolic" stroke="#7E6BA8" strokeWidth={2} />
                        <Line type="monotone" dataKey="diastolic" name="Diastolic" stroke="#A8C3AD" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h3 className="font-display font-semibold text-base text-[#243B53]">
                    NEWS2 Clinical Reference Trajectory
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis domain={[0, 12]} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="news2" name="NEWS2 Score" fill="#7E6BA8" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SYMPTOMS & MEDICATIONS TAB */}
          {activeTab === 'care-log' && (
            <div className="space-y-6">
              {/* Simplified Read-Only Medication & Care */}
              <MedicationCareSection
                medications={data.medications}
                medicationLogs={data.medicationLogs}
                historyEvents={data.medicationHistoryEvents ?? []}
                notifications={data.notifications}
                assignedDoctorName={data.assignedDoctor?.fullName ?? null}
                isOnline={offline.isOnline}
                onAcknowledge={handleMedicationAck}
                onMarkNotificationRead={handleMarkRead}
              />

              {/* Daily Symptom Check-In (preserved) */}
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#243B53]">
                      Daily Symptom Check-In
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {offline.isOnline
                        ? 'Shares directly with your clinician & decision engine.'
                        : 'Offline mode active: check-ins queue safely in IndexedDB.'}
                    </p>
                  </div>
                  <ClipboardPlus className="w-5 h-5 text-[#166534]" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSubmitSymptoms} className="lg:col-span-6 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {SYMPTOM_OPTIONS.map((sym) => {
                        const active = selectedSymptoms.includes(sym);
                        return (
                          <button
                            key={sym}
                            type="button"
                            onClick={() =>
                              setSelectedSymptoms((prev) =>
                                prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym],
                              )
                            }
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#DCEDE2] text-[#166534] border border-[#A8C3AD]'
                                : 'bg-[#FAF9F6] text-[#475569] border border-[#E8E4DC]'
                            }`}
                          >
                            {sym}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#334155]">Severity:</span>
                      {(['mild', 'moderate', 'severe'] as const).map((sev) => (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setSymptomSeverity(sev)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            symptomSeverity === sev
                              ? sev === 'severe'
                                ? 'bg-[#F2B8B5] text-[#991B1B]'
                                : sev === 'moderate'
                                  ? 'bg-[#F6E5AE] text-[#92400E]'
                                  : 'bg-[#DCEDE2] text-[#166534]'
                              : 'bg-[#FAF9F6] text-[#475569]'
                          }`}
                        >
                          {sev[0].toUpperCase() + sev.slice(1)}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Optional notes for your care team..."
                      value={symptomNotes}
                      onChange={(e) => setSymptomNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm text-[#334155] placeholder:text-[#94A3B8]"
                    />

                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[#A8C3AD] text-[#19324D] font-semibold text-sm cursor-pointer"
                    >
                      {offline.isOnline ? 'Submit Check-In' : 'Queue Offline Check-In'}
                    </button>
                  </form>

                  <div className="lg:col-span-6 space-y-2 lg:pl-4 lg:border-l border-t lg:border-t-0 pt-3 lg:pt-0 border-[#F0ECE3]">
                    <h3 className="text-xs font-semibold text-[#334155]">Recent Check-Ins</h3>
                    {data.symptoms.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No symptom check-ins recorded yet.</p>
                    ) : (
                      data.symptoms.slice(0, 6).map((s) => {
                        let list: string[] = [];
                        try {
                          list = JSON.parse(s.symptoms) as string[];
                        } catch {
                          list = [s.symptoms];
                        }
                        return (
                          <div key={s.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#243B53]">{list.join(', ')}</span>
                              <StatusTag
                                status={
                                  s.severity === 'severe'
                                    ? 'critical'
                                    : s.severity === 'moderate'
                                      ? 'warning'
                                      : 'normal'
                                }
                                label={s.severity}
                              />
                            </div>
                            {s.notes && <p className="text-[#475569]">{s.notes}</p>}
                            <p className="text-[#64748B] tabular-nums">
                              {new Date(s.recordedAt).toLocaleString()}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ENVIRONMENT & RECHECKS TAB */}
          {activeTab === 'environment' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#19324D]">
                      Recheck Requests
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Submit a calm 60-second resting reading when noisy artifacts or clinician requests trigger a recheck.
                    </p>
                  </div>
                  <RefreshCw className="w-5 h-5 text-[#166534]" />
                </div>

                {data.recheckRequests.length === 0 ? (
                  <EmptyState
                    title="No recheck requests"
                    description="Requests from your clinician or the signal quality engine appear here."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.recheckRequests.map((rc) => {
                      const draft = recheckReply[rc.id] ?? { hr: '76', spo2: '98.0', notes: 'Resting quietly' };
                      return (
                        <div key={rc.id} className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#243B53]">
                              {rc.requestedReason}
                            </span>
                            <StatusTag status={rc.status} />
                          </div>
                          <p className="text-[11px] text-[#64748B] tabular-nums">
                            Requested {new Date(rc.createdAt).toLocaleString()}
                          </p>
                          {rc.status === 'pending' ? (
                            <div className="grid grid-cols-3 gap-2 text-xs">
                              <input
                                type="number"
                                placeholder="HR"
                                value={draft.hr}
                                onChange={(e) =>
                                  setRecheckReply({ ...recheckReply, [rc.id]: { ...draft, hr: e.target.value } })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                              />
                              <input
                                type="number"
                                step="0.1"
                                placeholder="SpO2"
                                value={draft.spo2}
                                onChange={(e) =>
                                  setRecheckReply({ ...recheckReply, [rc.id]: { ...draft, spo2: e.target.value } })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleCompleteRecheck(rc.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#A8C3AD] text-[#19324D] font-semibold cursor-pointer"
                              >
                                Submit Recheck
                              </button>
                            </div>
                          ) : (
                            rc.patientNotes && (
                              <p className="text-xs text-[#166534]">Patient note: {rc.patientNotes}</p>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#19324D]">
                      Indoor Environmental Exposure (Contextual)
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      PM2.5, PM10, and MQ-9 gas proxy values provide ambient context alongside vitals (non-diagnostic).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTriggerScenarioTick('env_mq9_spike')}
                    className="px-3 py-1.5 rounded-xl bg-[#F5D5C5] text-[#92400E] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Sim MQ-9 Spike
                  </button>
                </div>

                <form onSubmit={handleLogEnvironment} className="grid grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <label className="text-[#334155]">PM2.5 (µg/m³)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={envForm.pm25}
                      onChange={(e) => setEnvForm({ ...envForm, pm25: e.target.value })}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[#334155]">PM10 (µg/m³)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={envForm.pm10}
                      onChange={(e) => setEnvForm({ ...envForm, pm10: e.target.value })}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[#334155]">MQ-9 Gas (ppm)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={envForm.mq9Ppm}
                      onChange={(e) => setEnvForm({ ...envForm, mq9Ppm: e.target.value })}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="text"
                      placeholder="Ambient context note (e.g. kitchen ventilation)"
                      value={envForm.notes}
                      onChange={(e) => setEnvForm({ ...envForm, notes: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#C9DFF0] text-[#19324D] font-semibold cursor-pointer"
                  >
                    Log Exposure
                  </button>
                </form>

                <div className="space-y-2.5 pt-2">
                  {data.environmentalExposures.slice(0, 5).map((env) => (
                    <div key={env.id} className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] p-3 text-xs space-y-1">
                      <div className="flex justify-between font-mono tabular-nums text-[#475569]">
                        <span>
                          PM2.5: {env.pm25} · PM10: {env.pm10} · MQ-9: {env.mq9Ppm} ppm
                        </span>
                        <span className="text-[#64748B]">
                          {new Date(env.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {env.correlatedVitalNote && (
                        <p className="text-[#475569]">{env.correlatedVitalNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* HEALTH HISTORY TAB */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Timestamped Telemetry History
                </h2>
                {data.recentReadings.length === 0 ? (
                  <EmptyState
                    title="No readings logged"
                    description="Activate your wearable or demo band to record vital measurements."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E8E4DC] text-xs text-[#64748B]">
                          <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                          <th className="py-2.5 px-3 font-medium text-right">HR</th>
                          <th className="py-2.5 px-3 font-medium text-right">SpO2</th>
                          <th className="py-2.5 px-3 font-medium text-right">RR</th>
                          <th className="py-2.5 px-3 font-medium text-right">Temp</th>
                          <th className="py-2.5 px-3 font-medium text-right">NEWS2</th>
                          <th className="py-2.5 px-3 font-medium">Quality</th>
                          <th className="py-2.5 pl-3 font-medium">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EFE6]">
                        {data.recentReadings.map((r) => (
                          <tr key={r.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-2.5 pr-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                              {new Date(r.recordedAt).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {r.heartRate} bpm
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {r.spo2.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {r.respiratoryRate ?? '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {r.bodyTemperature.toFixed(1)} °C
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                              {r.news2Score}
                            </td>
                            <td className="py-2.5 px-3">
                              <DataQualityTag status={r.dataStatus} />
                            </td>
                            <td className="py-2.5 pl-3 text-xs text-[#64748B]">
                              {r.isOfflineQueued
                                ? 'Offline Synced'
                                : r.isSimulated
                                  ? 'DEMO DATA'
                                  : r.sensorSource}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Explainable Alert History &amp; Clinician Reviews
                </h2>
                {data.alerts.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No abnormal reading alerts recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {data.alerts.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <AlertCategoryTag category={a.alertCategory} />
                            <DataQualityTag status={a.dataQuality} />
                            <span className="font-semibold text-sm text-[#243B53]">
                              {a.parameterName}: {a.recordedValue}
                            </span>
                          </div>
                          <StatusTag status={a.status} />
                        </div>
                        <p className="text-xs text-[#475569]">{a.thresholdNote}</p>
                        {a.suggestedAction && (
                          <p className="text-xs text-[#166534] font-medium">
                            Suggested Action: {a.suggestedAction}
                          </p>
                        )}
                        {a.doctorRemarks && (
                          <p className="text-xs text-[#19324D] font-medium">
                            Doctor Remarks: {a.doctorRemarks}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Notifications Center
                </h2>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-3.5 py-2 rounded-xl bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer"
                >
                  Mark All Read
                </button>
              </div>
              {data.notifications.length === 0 ? (
                <EmptyState
                  title="All caught up"
                  description="You will receive notifications for unusual readings, rechecks, SOS events, and doctor updates."
                />
              ) : (
                <div className="divide-y divide-[#F0ECE3]">
                  {data.notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`py-4 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-90' : ''}`}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#243B53]">{n.title}</p>
                        <p className="text-sm text-[#475569]">{n.message}</p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {new Date(n.createdAt).toLocaleString()} · {n.category}
                        </p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.id)}
                          className="text-xs font-semibold text-[#166534] hover:underline shrink-0 cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY DOCTOR TAB */}
          {activeTab === 'my-doctor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">Assigned Clinician</h2>
                {data.assignedDoctor ? (
                  <div className="space-y-3 text-sm">
                    <div className="p-4 rounded-2xl bg-[#DCEDE2]/50 space-y-1">
                      <p className="font-display font-bold text-lg text-[#243B53]">
                        {data.assignedDoctor.fullName}
                      </p>
                      <p className="text-xs text-[#166534] font-medium">
                        {data.assignedDoctor.specialization}
                      </p>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Hospital / Clinic: <strong className="text-[#243B53]">{data.assignedDoctor.hospitalClinic}</strong>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Registration No: <strong className="text-[#243B53] font-mono">{data.assignedDoctor.medicalRegNumber}</strong>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Contact: <strong className="text-[#243B53]">{data.assignedDoctor.email}</strong>
                      {data.assignedDoctor.phoneNumber ? ` · ${data.assignedDoctor.phoneNumber}` : ''}
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    title="No doctor assigned yet"
                    description="Your administrator will pair your account with an approved PulseCare doctor."
                  />
                )}
              </div>

              <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Clinician Notes &amp; Follow-Up Guidance
                </h2>
                {data.doctorNotes.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No clinical notes added yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.doctorNotes.map((note) => (
                      <div key={note.id} className="rounded-xl bg-[#FAF9F6] border border-[#E8E4DC] p-4 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[#64748B]">
                          <span className="font-semibold text-[#243B53]">{note.doctorName}</span>
                          <span>{new Date(note.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="text-sm text-[#475569]">{note.note}</p>
                        {note.followUpAction && (
                          <p className="text-xs text-[#166534] font-medium">
                            Follow-up: {note.followUpAction}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* WEARABLE DEVICES TAB */}
          {activeTab === 'wearables' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-lg text-[#19324D]">
                      Paired Wearable Nodes &amp; Operating Modes
                    </h2>
                    <button
                      type="button"
                      onClick={handleToggleSimulation}
                      className="px-4 py-2 rounded-xl bg-[#A8C3AD] text-[#19324D] text-xs font-semibold cursor-pointer"
                    >
                      {data.simulation.active ? 'Stop Simulation' : 'Start Simulation'}
                    </button>
                  </div>

                  {data.devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-[#243B53]">{dev.deviceName}</span>
                            <StatusTag status={dev.connectionStatus} />
                          </div>
                          <p className="text-xs text-[#64748B] font-mono">
                            ID: {dev.deviceIdentifier} · {dev.hardwareType} · Battery {dev.batteryLevel}%
                            {dev.loraNodeId ? ` · LoRa: ${dev.loraNodeId}` : ''}
                          </p>
                        </div>
                        {dev.connectionStatus !== 'disconnected' && (
                          <button
                            type="button"
                            onClick={() => handleDisconnectDevice(dev.id)}
                            className="px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-white text-xs font-medium text-[#991B1B] hover:bg-[#F2B8B5]/30 cursor-pointer"
                          >
                            Disconnect
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE5DA] text-xs">
                        <span className="text-[#475569]">
                          Capabilities: {dev.hasPpg ? 'PPG' : ''} {dev.hasImu ? '· IMU' : ''}{' '}
                          {dev.hasHaptic ? '· Haptic' : ''} {dev.hasSosButton ? '· SOS' : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(['simulation', 'hardware', 'disconnected'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleSwitchDeviceMode(dev.id, m)}
                              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                                dev.operatingMode === m
                                  ? 'bg-[#DCEDE2] text-[#166534]'
                                  : 'bg-white border border-[#DFDCD2] text-[#475569]'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#166534]" />
                  <h2 className="font-display font-bold text-lg text-[#19324D]">
                    Register Wearable or ESP32 / LoRa Node
                  </h2>
                </div>
                <form onSubmit={handleRegisterDevice} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Device Identifier
                    </label>
                    <input
                      type="text"
                      required
                      value={newDevice.deviceIdentifier}
                      onChange={(e) =>
                        setNewDevice({ ...newDevice, deviceIdentifier: e.target.value })
                      }
                      placeholder="ESP32-LORA-007"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Device Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newDevice.deviceName}
                      onChange={(e) => setNewDevice({ ...newDevice, deviceName: e.target.value })}
                      placeholder="VitaGuard Band PPG+IMU"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Hardware Architecture
                    </label>
                    <select
                      value={newDevice.hardwareType}
                      onChange={(e) =>
                        setNewDevice({
                          ...newDevice,
                          hardwareType: e.target.value as
                            | 'simulated'
                            | 'esp32_max30102'
                            | 'esp32_ppg_imu_lora'
                            | 'smartwatch_api',
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                    >
                      <option value="simulated">Simulated Demo Wearable</option>
                      <option value="esp32_ppg_imu_lora">ESP32 + PPG + IMU + LoRa Node</option>
                      <option value="esp32_max30102">ESP32 + MAX30102 + Temp Sensor</option>
                      <option value="smartwatch_api">Smartwatch Webhook Integration</option>
                    </select>
                  </div>
                  {newDevice.hardwareType === 'esp32_ppg_imu_lora' && (
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        LoRa Node ID (Optional)
                      </label>
                      <input
                        type="text"
                        value={newDevice.loraNodeId}
                        onChange={(e) => setNewDevice({ ...newDevice, loraNodeId: e.target.value })}
                        placeholder="LORA-GW-01-N4"
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm font-mono"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#A8C3AD] text-[#19324D] font-semibold text-sm cursor-pointer"
                  >
                    Pair Device
                  </button>
                </form>

                {provisionedKey && (
                  <div className="rounded-xl bg-[#DCEDE2]/70 border border-[#B5D6C0] p-4 space-y-2 text-xs">
                    <p className="font-semibold text-[#166534]">
                      Hardware Ingestion Key (save now — shown once):
                    </p>
                    <code className="block p-2 rounded-lg bg-white font-mono break-all text-[#475569]">
                      {provisionedKey}
                    </code>
                    <p className="text-[#475569]">
                      POST to <code>/api/wearables/ingest</code> with headers <code>X-Device-ID</code> and{' '}
                      <code>X-Device-Key</code>.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="max-w-2xl rounded-[20px] bg-white border border-[#E8E4DC] p-6 sm:p-8 space-y-5">
              <h2 className="font-display font-bold text-lg text-[#19324D]">My Patient Profile</h2>
              <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={profileForm.phoneNumber}
                    onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Age</label>
                  <input
                    type="number"
                    required
                    value={profileForm.age}
                    onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Gender</label>
                  <input
                    type="text"
                    required
                    value={profileForm.gender}
                    onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Emergency Contact
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.emergencyContact}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, emergencyContact: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Medical History
                  </label>
                  <textarea
                    rows={3}
                    value={profileForm.medicalHistory}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, medicalHistory: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-[#A8C3AD] text-[#19324D] font-semibold text-sm cursor-pointer"
                  >
                    Save Profile Changes
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">Security &amp; Password</h2>
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <input
                    type="password"
                    placeholder="Current password (leave blank if Google-only)"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="New password (min 8 chars)"
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Confirm new password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-sm"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#343A40] text-white text-sm font-semibold cursor-pointer"
                  >
                    Update Password
                  </button>
                </form>
              </div>

              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Demonstration Thresholds Reference
                </h2>
                <p className="text-xs text-[#64748B]">
                  These configurable demonstration bounds determine when alerts appear. They are not universal medical standards.
                </p>
                <div className="space-y-2 text-xs">
                  {data.thresholds.map((t) => (
                    <div
                      key={t.parameterName}
                      className="flex items-center justify-between py-2 border-b border-[#F0ECE3]"
                    >
                      <span className="font-medium text-[#475569]">{t.displayLabel}</span>
                      <span className="font-mono text-[#475569] tabular-nums">
                        Normal: {t.normalMin}–{t.normalMax} {t.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </PortalShell>
  );
}
