import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Ban,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Lock,
  Pencil,
  Pill,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Square,
  Stethoscope,
  Unlock,
  User,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
import { DoctorMedicationManagement } from '../../components/medication/DoctorMedicationManagement';
import {
  AlertCategoryTag,
  DataQualityTag,
  DemoDataNotice,
  EmptyState,
  MedicalDisclaimerBanner,
  PortalShell,
  StatusTag,
  type NavItem,
  type NotificationItem,
} from '../../components/ui/PastelPrimitives';
import { useAuth } from '../../context/AuthContext';
import {
  FREQUENCY_OPTIONS,
  addDays,
  diffDaysInclusive,
  formatDisplayDate,
  formatDisplayTime,
  formatFrequencyLabel,
  getDefaultScheduleLabel,
  getEffectiveEndDate,
  getEffectiveStartDate,
  getLocalDateStr,
  getReminderTimes,
  getScheduleStatus,
  mapRawStatusToReminderStatus,
  normalizeFrequency,
  parseScheduledFor,
  type MedicationFrequency,
} from '../../lib/medicationUtils';
import { exportPatientHealthPdf } from '../../lib/pdfReport';

interface AssignedPatientSummary {
  patientId: number;
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  age: number | null;
  gender: string | null;
  emergencyContact: string | null;
  medicalHistory: string | null;
  healthStatus: 'normal' | 'attention' | 'critical';
  baselineFrozen?: boolean;
  pendingRecheckCount?: number;
  activeSos?: boolean;
  latestReading: {
    heartRate: number;
    spo2: number;
    bodyTemperature: number;
    respiratoryRate: number | null;
    systolicBp: number;
    diastolicBp: number;
    steps: number;
    news2Score: number;
    dataStatus: string;
    sleepContext: string;
    sensorSource: string;
    isSimulated: boolean;
    recordedAt: string;
  } | null;
  devices: Array<{
    id: number;
    deviceIdentifier: string;
    deviceName: string;
    connectionStatus: 'connected' | 'disconnected' | 'simulating';
    operatingMode?: string;
    isSimulated: boolean;
  }>;
  simulation: { active: boolean; scenario?: string | null };
}

interface DoctorAlertRow {
  id: number;
  patientId: number;
  patientName: string;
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
  contextSnapshot: string | null;
  dataQuality: string;
  evidenceJson: string | null;
  suggestedAction: string | null;
  doctorRemarks: string | null;
  reviewedAt: string | null;
  isSimulated: boolean;
  createdAt: string;
}

interface PendingRecheckSummary {
  id: number;
  patientId: number;
  patientName: string;
  requestedReason: string;
  status: string;
  createdAt: string;
}

interface SosEventSummary {
  id: number;
  patientId: number;
  patientName?: string;
  triggerSource: string;
  status: 'active' | 'acknowledged' | 'resolved';
  notes: string | null;
  hapticAckSent: boolean;
  createdAt: string;
}

interface DoctorDashboardData {
  doctor: {
    id: number;
    fullName: string;
    email: string;
    phoneNumber: string | null;
    specialization: string;
    medicalRegNumber: string;
    hospitalClinic: string;
  };
  stats: {
    totalAssigned: number;
    stable: number;
    attention: number;
    critical: number;
    openCriticalAlerts: number;
    connectedDevices: number;
    frozenBaselines?: number;
    activeSosCount?: number;
  };
  patients: AssignedPatientSummary[];
  alerts: DoctorAlertRow[];
  pendingRechecks?: PendingRecheckSummary[];
  sosEvents?: SosEventSummary[];
  notifications: NotificationItem[];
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

interface BaselineEventRow {
  id: number;
  anchorType: string;
  eventType: string;
  reason: string | null;
  previousValue: string | null;
  newValue: string | null;
  createdAt: string;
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
  alertId: number | null;
  requestedReason: string;
  status: 'pending' | 'completed';
  patientNotes: string | null;
  createdAt: string;
  completedAt: string | null;
}

interface PatientDetailData {
  patient: {
    patientId: number;
    fullName: string;
    email: string;
    phoneNumber: string | null;
    age: number | null;
    gender: string | null;
    emergencyContact: string | null;
    medicalHistory: string | null;
    healthStatus: 'normal' | 'attention' | 'critical';
  };
  readings: Array<{
    id: number;
    heartRate: number;
    spo2: number;
    bodyTemperature: number;
    respiratoryRate: number | null;
    systolicBp: number;
    diastolicBp: number;
    steps: number;
    news2Score: number;
    dataStatus: string;
    sleepContext: string;
    sensorSource: string;
    overallStatus: string;
    isSimulated: boolean;
    recordedAt: string;
  }>;
  recentReadings: Array<{
    id: number;
    heartRate: number;
    spo2: number;
    bodyTemperature: number;
    respiratoryRate: number | null;
    systolicBp: number;
    diastolicBp: number;
    steps: number;
    news2Score: number;
    dataStatus: string;
    sleepContext: string;
    sensorSource: string;
    overallStatus: string;
    isSimulated: boolean;
    recordedAt: string;
  }>;
  alerts: Array<{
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
    contextSnapshot: string | null;
    dataQuality: string;
    evidenceJson: string | null;
    suggestedAction: string | null;
    doctorRemarks: string | null;
    isSimulated: boolean;
    createdAt: string;
  }>;
  notes: Array<{
    id: number;
    note: string;
    followUpAction: string | null;
    createdAt: string;
    doctorName: string;
  }>;
  devices: Array<{
    id: number;
    deviceIdentifier: string;
    deviceName: string;
    connectionStatus: 'connected' | 'disconnected' | 'simulating';
    operatingMode?: string;
    isSimulated: boolean;
  }>;
  baselines: BaselineRow[];
  baselineEvents: BaselineEventRow[];
  symptoms: SymptomRow[];
  medications: MedicationRow[];
  medicationLogs: MedicationLogRow[];
  environmentalExposures: EnvExposureRow[];
  recheckRequests: RecheckRequestRow[];
  sosEvents: SosEventSummary[];
  simulation: { active: boolean; scenario?: string | null };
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

function parseEvidenceItems(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item));
    }
    if (parsed && typeof parsed === 'object') {
      return Object.entries(parsed as Record<string, unknown>).map(
        ([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`,
      );
    }
    return [String(parsed)];
  } catch {
    return raw ? [raw] : [];
  }
}

export default function DoctorDashboard() {
  const { apiFetch, logout, lastEvent } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Patient search/filter/sort
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'attention' | 'critical'>('all');
  const [sortBy, setSortBy] = useState<'severity' | 'name'>('severity');

  // Selected patient details
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [medRefreshKey, setMedRefreshKey] = useState(0);
  const [medInitialPatientId, setMedInitialPatientId] = useState<number | null>(null);
  const [detailRange, setDetailRange] = useState<'today' | '7d' | '30d' | 'custom'>('7d');
  const [detailFrom, setDetailFrom] = useState('');
  const [detailTo, setDetailTo] = useState('');
  const [detailData, setDetailData] = useState<PatientDetailData | null>(null);
  const [simScenario, setSimScenario] = useState('circadian');

  // Alert resolution state
  const [alertFilter, setAlertFilter] = useState<'all' | 'open' | 'reviewed' | 'resolved'>('all');
  const [alertCategoryFilter, setAlertCategoryFilter] = useState<string>('all');
  const [remarkDrafts, setRemarkDrafts] = useState<Record<number, string>>({});

  // Baseline governance state
  const [baselineAnchor, setBaselineAnchor] = useState<'awake_rest' | 'sleep_rest'>('awake_rest');
  const [baselineReason, setBaselineReason] = useState('');
  const [adoptAdaptive, setAdoptAdaptive] = useState(false);
  const [baselineBusy, setBaselineBusy] = useState(false);

  // Recheck request form
  const [recheckReason, setRecheckReason] = useState('');
  const [recheckAlertId, setRecheckAlertId] = useState<string>('');

  // Medication prescription form
  const [medForm, setMedForm] = useState<{
    name: string;
    dosage: string;
    frequency: MedicationFrequency;
    reminderTimes: string[];
    startDate: string;
    endDate: string;
    durationDays: string;
    instructions: string;
  }>({
    name: '',
    dosage: '',
    frequency: 'daily',
    reminderTimes: ['08:00'],
    startDate: getLocalDateStr(),
    endDate: '',
    durationDays: '',
    instructions: '',
  });
  const [editingMedId, setEditingMedId] = useState<number | null>(null);
  const [confirmDeleteMedId, setConfirmDeleteMedId] = useState<number | null>(null);

  // Clinical note state
  const [noteForm, setNoteForm] = useState({ note: '', followUpAction: '' });

  // Doctor profile form
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phoneNumber: '',
    specialization: '',
    hospitalClinic: '',
  });

  // Report tab
  const [reportPatientId, setReportPatientId] = useState<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4200);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch('/api/doctor/dashboard');
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Failed to load doctor dashboard.');
        return;
      }
      setData(json);
      if (json.doctor) {
        setProfileForm({
          fullName: json.doctor.fullName ?? '',
          phoneNumber: json.doctor.phoneNumber ?? '',
          specialization: json.doctor.specialization ?? '',
          hospitalClinic: json.doctor.hospitalClinic ?? '',
        });
      }
      if (!reportPatientId && json.patients?.[0]) {
        setReportPatientId(json.patients[0].patientId);
      }
    } catch {
      setError('Network error loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, reportPatientId]);

  const loadPatientDetail = useCallback(
    async (pid: number) => {
      const qs = new URLSearchParams({ range: detailRange });
      if (detailRange === 'custom' && detailFrom) qs.set('from', detailFrom);
      if (detailRange === 'custom' && detailTo) qs.set('to', detailTo);
      const res = await apiFetch(`/api/doctor/patients/${pid}?${qs.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as PatientDetailData;
        setDetailData(json);
      }
    },
    [apiFetch, detailRange, detailFrom, detailTo],
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    setEditingMedId(null);
    setConfirmDeleteMedId(null);
    if (selectedPatientId) {
      loadPatientDetail(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientDetail]);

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
        'recheck:completed',
        'symptom:new',
        'sos:new',
        'sos:updated',
        'medication:updated',
      ].includes(lastEvent.type)
    ) {
      loadDashboard();
      if (selectedPatientId) {
        loadPatientDetail(selectedPatientId);
      }
      if (lastEvent.type === 'medication:updated') {
        setMedRefreshKey((k) => k + 1);
      }
    }
  }, [lastEvent, loadDashboard, loadPatientDetail, selectedPatientId]);

  const handleUpdateAlert = async (
    alertId: number,
    status: 'open' | 'reviewed' | 'resolved',
    acknowledgementStatus?:
      | 'unacknowledged'
      | 'acknowledged'
      | 'under_review'
      | 'recheck_requested'
      | 'resolved',
  ) => {
    const remarks = remarkDrafts[alertId] ?? '';
    const res = await apiFetch(`/api/doctor/alerts/${alertId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        acknowledgementStatus,
        doctorRemarks: remarks || undefined,
      }),
    });
    if (res.ok) {
      showToast(`Alert updated (${acknowledgementStatus ?? status}). Patient notified.`);
      loadDashboard();
      if (selectedPatientId) loadPatientDetail(selectedPatientId);
    }
  };

  const handleSosAction = async (
    sosId: number,
    status: 'acknowledged' | 'resolved',
    notes?: string,
  ) => {
    const res = await apiFetch(`/api/doctor/sos/${sosId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
    if (res.ok) {
      showToast(`SOS marked as ${status}. Haptic acknowledgement sent.`);
      loadDashboard();
      if (selectedPatientId) loadPatientDetail(selectedPatientId);
    }
  };

  const handleBaselineAction = async (action: 'checkpoint' | 'rollback' | 'reopen') => {
    if (!selectedPatientId) return;
    setBaselineBusy(true);
    try {
      const reasonText =
        baselineReason.trim() ||
        (action === 'checkpoint'
          ? 'Clinician verified resting checkpoint'
          : action === 'rollback'
            ? 'Clinician rolled back baseline to verified checkpoint'
            : 'Clinician reopened baseline adaptation after clinical review');
      const res = await apiFetch(`/api/doctor/patients/${selectedPatientId}/baseline/${action}`, {
        method: 'POST',
        body: JSON.stringify({
          anchorType: baselineAnchor,
          reason: reasonText,
          ...(action === 'reopen' ? { adoptAdaptiveAsTrusted: adoptAdaptive } : {}),
        }),
      });
      if (res.ok) {
        setBaselineReason('');
        showToast(
          action === 'checkpoint'
            ? `Saved trusted baseline checkpoint (${baselineAnchor}).`
            : action === 'rollback'
              ? `Rolled back ${baselineAnchor} baseline to verified checkpoint.`
              : `Reopened ${baselineAnchor} baseline adaptation.`,
        );
        loadDashboard();
        loadPatientDetail(selectedPatientId);
      } else {
        const j = await res.json();
        setError(j.error ?? 'Baseline governance action failed.');
      }
    } finally {
      setBaselineBusy(false);
    }
  };

  const handleRequestRecheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !recheckReason.trim()) return;
    const res = await apiFetch(`/api/doctor/patients/${selectedPatientId}/recheck`, {
      method: 'POST',
      body: JSON.stringify({
        requestedReason: recheckReason.trim(),
        alertId: recheckAlertId ? Number(recheckAlertId) : undefined,
      }),
    });
    if (res.ok) {
      setRecheckReason('');
      setRecheckAlertId('');
      showToast('Calm 60-second resting recheck requested from patient.');
      loadDashboard();
      loadPatientDetail(selectedPatientId);
    }
  };

  const resetMedForm = () => {
    setEditingMedId(null);
    setMedForm({
      name: '',
      dosage: '',
      frequency: 'daily',
      reminderTimes: ['08:00'],
      startDate: getLocalDateStr(),
      endDate: '',
      durationDays: '',
      instructions: '',
    });
  };

  const handlePrescribeMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    const cleanedTimes = Array.from(
      new Set(medForm.reminderTimes.map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t))),
    ).sort();
    if (cleanedTimes.length === 0) {
      setError('Add at least one valid reminder time.');
      return;
    }
    if (medForm.startDate && medForm.endDate && medForm.endDate < medForm.startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    const payload = {
      name: medForm.name.trim(),
      dosage: medForm.dosage.trim(),
      frequency: medForm.frequency,
      scheduleLabel: getDefaultScheduleLabel(medForm.frequency),
      reminderTime: cleanedTimes[0],
      reminderTimes: cleanedTimes,
      startDate: medForm.startDate || null,
      endDate: medForm.endDate || null,
      durationDays: medForm.durationDays.trim() ? Number(medForm.durationDays) : null,
      instructions: medForm.instructions.trim() || null,
    };

    const isEditing = editingMedId !== null;
    const res = await apiFetch(
      isEditing
        ? `/api/doctor/medications/${editingMedId}`
        : `/api/doctor/patients/${selectedPatientId}/medications`,
      {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Unable to save medication schedule.');
      return;
    }
    resetMedForm();
    showToast(
      isEditing
        ? 'Medication schedule updated.'
        : 'Medication schedule prescribed and reminder sent.',
    );
    setMedRefreshKey((k) => k + 1);
    loadPatientDetail(selectedPatientId);
  };

  const handleStartEditMedication = (m: MedicationRow) => {
    setEditingMedId(m.id);
    setMedForm({
      name: m.name,
      dosage: m.dosage,
      frequency: normalizeFrequency(m.frequency),
      reminderTimes: getReminderTimes(m),
      startDate: m.startDate || getEffectiveStartDate(m),
      endDate: m.endDate || getEffectiveEndDate(m) || '',
      durationDays: m.durationDays ? String(m.durationDays) : '',
      instructions: m.instructions || '',
    });
  };

  const handleToggleMedication = async (medId: number, currentActive: boolean) => {
    const res = await apiFetch(`/api/doctor/medications/${medId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: currentActive ? 'paused' : 'active' }),
    });
    if (res.ok && selectedPatientId) {
      showToast(`Medication ${currentActive ? 'paused' : 'reactivated'}.`);
      setMedRefreshKey((k) => k + 1);
      loadPatientDetail(selectedPatientId);
    }
  };

  const handleDeleteMedication = async (medId: number) => {
    const res = await apiFetch(`/api/doctor/medications/${medId}`, {
      method: 'DELETE',
    });
    if (res.ok && selectedPatientId) {
      if (editingMedId === medId) resetMedForm();
      setConfirmDeleteMedId(null);
      showToast('Medication schedule discontinued and retained in history.');
      setMedRefreshKey((k) => k + 1);
      loadPatientDetail(selectedPatientId);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    const res = await apiFetch(`/api/doctor/patients/${selectedPatientId}/notes`, {
      method: 'POST',
      body: JSON.stringify(noteForm),
    });
    if (res.ok) {
      setNoteForm({ note: '', followUpAction: '' });
      showToast('Clinical note saved and shared with patient.');
      loadPatientDetail(selectedPatientId);
    }
  };

  const handlePatientSim = async (
    pid: number,
    action: 'start' | 'stop' | 'warning' | 'critical' | 'scenario',
    scenarioOverride?: string,
  ) => {
    const url =
      action === 'start'
        ? `/api/doctor/patients/${pid}/simulator/start`
        : action === 'stop'
          ? `/api/doctor/patients/${pid}/simulator/stop`
          : `/api/doctor/patients/${pid}/simulator/anomaly`;
    const body =
      action === 'start'
        ? JSON.stringify({ scenario: scenarioOverride ?? simScenario })
        : action === 'scenario'
          ? JSON.stringify({ scenario: scenarioOverride ?? simScenario })
          : action === 'warning' || action === 'critical'
            ? JSON.stringify({ severity: action })
            : undefined;
    const res = await apiFetch(url, {
      method: 'POST',
      body,
    });
    if (res.ok) {
      showToast(`Demo wearable ${action} executed.`);
      loadDashboard();
      if (selectedPatientId === pid) loadPatientDetail(pid);
    }
  };

  const handleExportReport = async (pid: number) => {
    const qs = new URLSearchParams({ range: detailRange });
    if (detailRange === 'custom' && detailFrom) qs.set('from', detailFrom);
    if (detailRange === 'custom' && detailTo) qs.set('to', detailTo);
    const res = await apiFetch(`/api/doctor/patients/${pid}?${qs.toString()}`);
    if (!res.ok) return;
    const d = (await res.json()) as PatientDetailData;
    exportPatientHealthPdf({
      patientName: d.patient.fullName,
      age: d.patient.age,
      gender: d.patient.gender,
      healthStatus: d.patient.healthStatus,
      doctorName: data?.doctor.fullName,
      rangeLabel: detailRange.toUpperCase(),
      readings: d.readings,
      alerts: d.alerts,
      notes: d.notes,
      baselines: d.baselines,
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/doctor/profile', {
      method: 'PATCH',
      body: JSON.stringify(profileForm),
    });
    if (res.ok) {
      showToast('Clinician profile updated.');
      loadDashboard();
    }
  };

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/api/doctor/notifications/${id}/read`, { method: 'PATCH' });
    loadDashboard();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/doctor/notifications/read-all', { method: 'PATCH' });
    loadDashboard();
  };

  const openAlertsCount = data?.alerts.filter((a) => a.status === 'open').length ?? 0;
  const activeSosList = (data?.sosEvents ?? []).filter((s) => s.status === 'active');
  const unreadCount = data?.notifications.filter((n) => !n.isRead).length ?? 0;

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: activeSosList.length },
    { id: 'patients', label: 'My Patients', icon: Users },
    { id: 'monitoring', label: 'Live Monitoring', icon: Activity },
    { id: 'alerts', label: 'Health Alerts', icon: AlertTriangle, badge: openAlertsCount },
    { id: 'medications', label: 'Medication Management', icon: Pill },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const severityWeight = { critical: 0, attention: 1, normal: 2 };
  const filteredPatients = (data?.patients ?? [])
    .filter((p) => {
      if (statusFilter !== 'all' && p.healthStatus !== statusFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return p.fullName.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName);
      return severityWeight[a.healthStatus] - severityWeight[b.healthStatus];
    });

  const filteredAlerts = (data?.alerts ?? []).filter((a) => {
    if (alertFilter !== 'all' && a.status !== alertFilter) return false;
    if (alertCategoryFilter !== 'all' && (a.alertCategory ?? 'MONITOR_WATCH') !== alertCategoryFilter) {
      return false;
    }
    return true;
  });

  const awakeHrBaseline = detailData?.baselines.find(
    (b) => b.anchorType === 'awake_rest' && b.parameterName === 'heart_rate',
  );
  const sleepHrBaseline = detailData?.baselines.find(
    (b) => b.anchorType === 'sleep_rest' && b.parameterName === 'heart_rate',
  );

  return (
    <PortalShell
      portalTheme="doctor"
      portalLabel="Clinician Monitoring Portal"
      userName={data?.doctor.fullName ?? 'Clinician'}
      userSubtitle={data?.doctor ? `${data.doctor.specialization} · ${data.doctor.hospitalClinic}` : ''}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id);
        if (id !== 'patients') setSelectedPatientId(null);
        if (id === 'medications') {
          setMedInitialPatientId(null);
          setMedRefreshKey((k) => k + 1);
        }
      }}
      notifications={data?.notifications ?? []}
      onMarkNotificationRead={handleMarkRead}
      onMarkAllRead={handleMarkAllRead}
      onLogout={logout}
      headerActions={
        <div className="flex items-center gap-2">
          <Link
            to="/research"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DCD6EC] text-[#19324D] text-xs font-semibold hover:bg-[#F5F4FA] whitespace-nowrap shrink-0"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Research Validation</span>
          </Link>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D9D0F0]/65 text-[#19324D] text-xs font-medium whitespace-nowrap shrink-0">
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Verified Clinician</span>
          </span>
        </div>
      }
    >
      {toast && (
        <div className="rounded-xl bg-[#C9DFF0] border border-[#AFCBE2] px-4 py-3 text-sm text-[#19324D] font-medium">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#F2B8B5]/50 border border-[#E69D99] px-4 py-3 text-sm text-[#991B1B] flex justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-[18px] bg-white border border-[#DCD6EC] animate-pulse" />
          ))}
        </div>
      ) : !data ? (
        <EmptyState title="Unable to load clinician workspace" description="Please refresh." />
      ) : (
        <>
          {/* DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className="rounded-[18px] bg-white border border-[#DCD6EC] p-4">
                  <p className="text-xs text-[#64748B]">Assigned Patients</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.totalAssigned}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#DCEDE2]/55 border border-[#C3DBC9] p-4">
                  <p className="text-xs text-[#166534]">Stable</p>
                  <p className="font-mono font-bold text-2xl text-[#166534] mt-1 tabular-nums">
                    {data.stats.stable}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F6E5AE]/65 border border-[#E6D18B] p-4">
                  <p className="text-xs text-[#92400E]">Needs Attention</p>
                  <p className="font-mono font-bold text-2xl text-[#92400E] mt-1 tabular-nums">
                    {data.stats.attention}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F2B8B5]/65 border border-[#E49E9A] p-4">
                  <p className="text-xs text-[#991B1B]">Open Critical Alerts</p>
                  <p className="font-mono font-bold text-2xl text-[#991B1B] mt-1 tabular-nums">
                    {data.stats.openCriticalAlerts}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F5D5C5]/60 border border-[#EBC3AF] p-4">
                  <p className="text-xs text-[#92400E]">Frozen Baselines</p>
                  <p className="font-mono font-bold text-2xl text-[#92400E] mt-1 tabular-nums">
                    {data.stats.frozenBaselines ?? 0}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#D9D0F0]/60 border border-[#C5B9E6] p-4">
                  <p className="text-xs text-[#19324D]">Active SOS</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.activeSosCount ?? activeSosList.length}
                  </p>
                </div>
              </div>

              {/* Active SOS & Pending Rechecks Triage */}
              {(activeSosList.length > 0 || (data.pendingRechecks?.length ?? 0) > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {activeSosList.length > 0 && (
                    <div className="rounded-[20px] bg-[#F2B8B5]/35 border border-[#E49E9A] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-[#991B1B]">
                          <AlertOctagon className="w-4 h-4" />
                          <h2 className="font-display font-bold text-sm">
                            Active Patient SOS Requests ({activeSosList.length})
                          </h2>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        {activeSosList.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-xl bg-white border border-[#E49E9A] p-3.5 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <p className="font-semibold text-sm text-[#243B53]">
                                {s.patientName ?? `Patient #${s.patientId}`} ·{' '}
                                <span className="font-mono text-xs text-[#991B1B]">
                                  {s.triggerSource}
                                </span>
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {s.notes || 'Urgent SOS alert triggered'} ·{' '}
                                {new Date(s.createdAt).toLocaleTimeString()}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSosAction(s.id, 'acknowledged')}
                                className="px-3 py-1.5 rounded-lg bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Acknowledge
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSosAction(s.id, 'resolved')}
                                className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Resolve
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(data.pendingRechecks?.length ?? 0) > 0 && (
                    <div className="rounded-[20px] bg-[#F6E5AE]/35 border border-[#E6D18B] p-5 space-y-3">
                      <div className="flex items-center gap-2 text-[#92400E]">
                        <RefreshCw className="w-4 h-4" />
                        <h2 className="font-display font-bold text-sm">
                          Pending Calm Rechecks ({data.pendingRechecks?.length})
                        </h2>
                      </div>
                      <div className="space-y-2">
                        {data.pendingRechecks?.slice(0, 4).map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl bg-white border border-[#E6D18B] p-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#243B53] truncate">
                                {r.patientName}
                              </p>
                              <p className="text-xs text-[#64748B] truncate">{r.requestedReason}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatientId(r.patientId);
                                setActiveTab('patients');
                              }}
                              className="px-3 py-1 rounded-lg bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              Open
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#243B53]">
                      Assigned Patient Triage
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('patients')}
                      className="text-xs font-semibold text-[#243B53] hover:underline cursor-pointer"
                    >
                      View All →
                    </button>
                  </div>
                  {data.patients.length === 0 ? (
                    <EmptyState
                      title="No assigned patients yet"
                      description="Administrators assign patients to approved doctors from the Admin Portal."
                    />
                  ) : (
                    <div className="space-y-3">
                      {data.patients.map((p) => (
                        <div
                          key={p.patientId}
                          className="rounded-xl border border-[#ECE8F4] bg-[#FAF9F6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm text-[#243B53]">
                                {p.fullName}
                              </span>
                              <StatusTag status={p.healthStatus} />
                              {p.baselineFrozen && <StatusTag status="frozen" />}
                              {p.activeSos && <StatusTag status="critical" label="Active SOS" />}
                              {(p.pendingRecheckCount ?? 0) > 0 && (
                                <StatusTag
                                  status="pending"
                                  label={`${p.pendingRecheckCount} Recheck`}
                                />
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                              <span className="font-mono tabular-nums">
                                {p.latestReading
                                  ? `HR ${p.latestReading.heartRate} · SpO2 ${p.latestReading.spo2}% · RR ${p.latestReading.respiratoryRate ?? 16} · NEWS2=${p.latestReading.news2Score ?? 0}`
                                  : 'No telemetry recorded yet'}
                              </span>
                              {p.latestReading && (
                                <DataQualityTag status={p.latestReading.dataStatus} />
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatientId(p.patientId);
                              setActiveTab('patients');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#CBC0EA] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Inspect Record
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#243B53]">
                      Open Explainable Alert Queue
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('alerts')}
                      className="text-xs font-semibold text-[#243B53] hover:underline cursor-pointer"
                    >
                      Manage Alerts →
                    </button>
                  </div>
                  {data.alerts.filter((a) => a.status === 'open').length === 0 ? (
                    <p className="text-sm text-[#64748B]">No open alerts pending review.</p>
                  ) : (
                    <div className="space-y-3">
                      {data.alerts
                        .filter((a) => a.status === 'open')
                        .slice(0, 5)
                        .map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-[#ECE8F4] bg-[#FAF9F6] p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-xs text-[#243B53]">
                                {a.patientName} · {a.parameterName}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <AlertCategoryTag category={a.alertCategory} />
                                <StatusTag status={a.severity} />
                              </div>
                            </div>
                            <p className="text-xs text-[#475569]">
                              Value <strong className="font-mono">{a.recordedValue}</strong>
                              {a.trustedBaselineSnapshot ? ` · ${a.trustedBaselineSnapshot}` : ''}
                            </p>
                            {a.suggestedAction && (
                              <p className="text-xs text-[#19324D]">{a.suggestedAction}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <DataQualityTag status={a.dataQuality} />
                              <button
                                type="button"
                                onClick={() => handleUpdateAlert(a.id, 'reviewed', 'acknowledged')}
                                className="px-2.5 py-1 rounded-lg bg-[#C9DFF0] text-[#19324D] text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                Acknowledge
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateAlert(a.id, 'resolved', 'resolved')}
                                className="px-2.5 py-1 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                Resolve
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <MedicalDisclaimerBanner />
            </div>
          )}

          {/* MY PATIENTS LIST */}
          {activeTab === 'patients' && !selectedPatientId && (
            <div className="space-y-5">
              <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search assigned patients by name or email..."
                    className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'normal', 'attention', 'critical'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-[#D9D0F0] text-[#19324D]'
                          : 'bg-[#FAF9F6] text-[#475569]'
                      }`}
                    >
                      {st === 'all' ? 'All' : st === 'attention' ? 'Attention' : st[0].toUpperCase() + st.slice(1)}
                    </button>
                  ))}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'severity' | 'name')}
                    className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-white text-xs font-medium"
                  >
                    <option value="severity">Sort by Health Status</option>
                    <option value="name">Sort by Name</option>
                  </select>
                </div>
              </div>

              {filteredPatients.length === 0 ? (
                <EmptyState
                  title="No matching assigned patients"
                  description="Adjust your search filter or ask an administrator to assign patients."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredPatients.map((p) => (
                    <div
                      key={p.patientId}
                      className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display font-bold text-base text-[#243B53]">
                              {p.fullName}
                            </h3>
                            <p className="text-xs text-[#64748B]">
                              Age {p.age ?? 'N/A'} · {p.gender ?? 'N/A'}
                            </p>
                          </div>
                          <StatusTag status={p.healthStatus} />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {p.baselineFrozen && <StatusTag status="frozen" />}
                          {p.latestReading && <DataQualityTag status={p.latestReading.dataStatus} />}
                          {(p.pendingRecheckCount ?? 0) > 0 && (
                            <StatusTag status="pending" label={`${p.pendingRecheckCount} Recheck`} />
                          )}
                        </div>

                        {p.latestReading ? (
                          <div className="grid grid-cols-3 gap-2 text-xs bg-[#FAF9F6] p-3 rounded-xl">
                            <div>
                              <span className="text-[#64748B]">HR</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.heartRate}
                              </p>
                            </div>
                            <div>
                              <span className="text-[#64748B]">SpO2</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.spo2}%
                              </p>
                            </div>
                            <div>
                              <span className="text-[#64748B]">NEWS2</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.news2Score ?? 0}
                              </p>
                            </div>
                            <div>
                              <span className="text-[#64748B]">Temp</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.bodyTemperature}°C
                              </p>
                            </div>
                            <div>
                              <span className="text-[#64748B]">RR</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.respiratoryRate ?? 16}
                              </p>
                            </div>
                            <div>
                              <span className="text-[#64748B]">BP</span>
                              <p className="font-mono font-semibold text-sm tabular-nums">
                                {p.latestReading.systolicBp}/{p.latestReading.diastolicBp}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-[#64748B]">No readings recorded yet.</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedPatientId(p.patientId)}
                        className="w-full py-2.5 rounded-xl bg-[#C9DFF0] text-[#19324D] font-semibold text-xs hover:bg-[#B8D4EA] cursor-pointer"
                      >
                        Open Clinical Workspace &amp; Baselines
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PATIENT CLINICAL WORKSPACE */}
          {activeTab === 'patients' && selectedPatientId && detailData && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatientId(null);
                    setDetailData(null);
                  }}
                  className="text-sm font-medium text-[#243B53] hover:underline cursor-pointer"
                >
                  ← Back to Assigned Patients
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={simScenario}
                    onChange={(e) => setSimScenario(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#DCD6EC] bg-white text-xs font-medium"
                    aria-label="Simulation scenario"
                  >
                    {SIM_SCENARIOS.map((sc) => (
                      <option key={sc.value} value={sc.value}>
                        {sc.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handlePatientSim(
                        detailData.patient.patientId,
                        detailData.simulation.active ? 'stop' : 'start',
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      detailData.simulation.active
                        ? 'bg-[#F2B8B5] text-[#991B1B]'
                        : 'bg-[#C9DFF0] text-[#19324D]'
                    }`}
                  >
                    {detailData.simulation.active ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{detailData.simulation.active ? 'Stop Stream' : 'Start Scenario'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePatientSim(detailData.patient.patientId, 'scenario')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5D5C5] text-[#92400E] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Trigger Tick</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport(detailData.patient.patientId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#343A40] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export PDF</span>
                  </button>
                </div>
              </div>

              {detailData.simulation.active && <DemoDataNotice compact />}

              {/* Active SOS callout inside workspace */}
              {detailData.sosEvents.some((s) => s.status === 'active') && (
                <div className="rounded-[18px] bg-[#F2B8B5]/45 border border-[#E49E9A] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-[#991B1B]">
                    <AlertOctagon className="w-5 h-5 shrink-0" />
                    <div className="text-xs sm:text-sm">
                      <strong>Active SOS Signal:</strong>{' '}
                      {detailData.sosEvents.find((s) => s.status === 'active')?.notes ??
                        'Patient requested urgent clinical review.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {detailData.sosEvents
                      .filter((s) => s.status === 'active')
                      .slice(0, 1)
                      .map((s) => (
                        <React.Fragment key={s.id}>
                          <button
                            type="button"
                            onClick={() => handleSosAction(s.id, 'acknowledged')}
                            className="px-3 py-1.5 rounded-lg bg-white text-[#19324D] text-xs font-semibold cursor-pointer"
                          >
                            Acknowledge SOS
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSosAction(s.id, 'resolved')}
                            className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer"
                          >
                            Resolve SOS
                          </button>
                        </React.Fragment>
                      ))}
                  </div>
                </div>
              )}

              {/* Patient Info Banner */}
              <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-[#19324D]">
                      {detailData.patient.fullName}
                    </h2>
                    <StatusTag status={detailData.patient.healthStatus} />
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {detailData.patient.email} · {detailData.patient.phoneNumber ?? 'No phone'}
                  </p>
                  {detailData.recentReadings[0] && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="font-mono text-xs font-semibold text-[#19324D] bg-[#D9D0F0]/55 px-2.5 py-1 rounded-lg tabular-nums">
                        NEWS2: {detailData.recentReadings[0].news2Score ?? 0}
                      </span>
                      <DataQualityTag status={detailData.recentReadings[0].dataStatus} />
                    </div>
                  )}
                </div>
                <div className="text-xs text-[#475569] space-y-1">
                  <p>
                    Age / Gender: <strong>{detailData.patient.age ?? 'N/A'}</strong> /{' '}
                    <strong>{detailData.patient.gender ?? 'N/A'}</strong>
                  </p>
                  <p>
                    Emergency Contact: <strong>{detailData.patient.emergencyContact ?? 'N/A'}</strong>
                  </p>
                  <p>
                    Wearable:{' '}
                    <strong>
                      {detailData.devices[0]
                        ? `${detailData.devices[0].deviceName} (${detailData.devices[0].operatingMode ?? detailData.devices[0].connectionStatus})`
                        : 'None'}
                    </strong>
                  </p>
                </div>
                <div className="text-xs text-[#475569]">
                  <p className="font-medium text-[#475569]">Medical History</p>
                  <p>{detailData.patient.medicalHistory || 'None documented'}</p>
                </div>
              </div>

              {/* Date Range Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {(['today', '7d', '30d', 'custom'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDetailRange(r)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      detailRange === r
                        ? 'bg-[#D9D0F0] text-[#19324D]'
                        : 'bg-white border border-[#DCD6EC] text-[#475569]'
                    }`}
                  >
                    {r === 'today' ? 'Today' : r === '7d' ? 'Last 7 Days' : r === '30d' ? 'Last 30 Days' : 'Custom'}
                  </button>
                ))}
                {detailRange === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={detailFrom}
                      onChange={(e) => setDetailFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCD6EC] bg-white text-xs"
                    />
                    <input
                      type="date"
                      value={detailTo}
                      onChange={(e) => setDetailTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCD6EC] bg-white text-xs"
                    />
                  </>
                )}
              </div>

              {/* Charts: Observed HR vs Baselines, NEWS2, SpO2 & RR, Temp & BP */}
              {(() => {
                const cData = detailData.readings
                  .filter((r) => r.dataStatus !== 'MISSING' && r.heartRate > 0)
                  .map((r) => ({
                    time: new Date(r.recordedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                    heartRate: r.heartRate,
                    trustedAwake: awakeHrBaseline?.trustedMean ?? null,
                    adaptiveAwake: awakeHrBaseline?.adaptiveMean ?? null,
                    news2: r.news2Score ?? 0,
                    spo2: r.spo2,
                    rr: r.respiratoryRate ?? 16,
                    temp: r.bodyTemperature,
                    systolic: r.systolicBp,
                    diastolic: r.diastolicBp,
                  }));
                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="font-display font-semibold text-sm text-[#243B53]">
                          Observed HR vs Protected &amp; Adaptive Baselines
                        </h3>
                        {awakeHrBaseline && (
                          <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                            Trusted {awakeHrBaseline.trustedMean.toFixed(1)} · Adaptive{' '}
                            {awakeHrBaseline.adaptiveMean.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={cData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                            <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748B' }} />
                            <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                            <Tooltip />
                            {awakeHrBaseline && (
                              <ReferenceLine
                                y={awakeHrBaseline.trustedMean}
                                stroke="#254A33"
                                strokeDasharray="4 4"
                                label={{ value: 'Trusted Awake', position: 'insideTopRight', fontSize: 10 }}
                              />
                            )}
                            {sleepHrBaseline && (
                              <ReferenceLine
                                y={sleepHrBaseline.trustedMean}
                                stroke="#4D89B5"
                                strokeDasharray="3 3"
                                label={{ value: 'Trusted Sleep', position: 'insideBottomRight', fontSize: 10 }}
                              />
                            )}
                            <Line type="monotone" dataKey="heartRate" name="Observed HR" stroke="#C87E62" strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="adaptiveAwake" name="Adaptive Mean" stroke="#7E6BA8" strokeWidth={1.5} strokeDasharray="4 2" dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5">
                      <h3 className="font-display font-semibold text-sm text-[#243B53] mb-3">
                        NEWS2 Clinical Risk Score Trajectory
                      </h3>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={cData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                            <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748B' }} />
                            <YAxis domain={[0, 12]} tick={{ fontSize: 10, fill: '#64748B' }} />
                            <Tooltip />
                            <ReferenceLine y={5} stroke="#B89230" strokeDasharray="3 3" />
                            <ReferenceLine y={7} stroke="#B44C47" strokeDasharray="3 3" />
                            <Bar dataKey="news2" name="NEWS2" fill="#9C89C9" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5">
                      <h3 className="font-display font-semibold text-sm text-[#243B53] mb-3">
                        SpO2 (%) &amp; Respiratory Rate (breaths/min)
                      </h3>
                      <div className="h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={cData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                            <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748B' }} />
                            <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                            <Tooltip />
                            <Line type="monotone" dataKey="spo2" name="SpO2 %" stroke="#4D89B5" strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="rr" name="Resp Rate" stroke="#689B75" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5">
                      <h3 className="font-display font-semibold text-sm text-[#243B53] mb-3">
                        Blood Pressure (mmHg) &amp; Temperature (°C)
                      </h3>
                      <div className="h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={cData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                            <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748B' }} />
                            <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                            <Tooltip />
                            <Line type="monotone" dataKey="systolic" name="Systolic BP" stroke="#7E6BA8" strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="diastolic" name="Diastolic BP" stroke="#689B75" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Protected Dual-Anchor Baseline Governance Panel */}
              <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#243B53]">
                      Protected Dual-Anchor Baseline Governance
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Frozen trusted baselines prevent silent illness drift from poisoning normal thresholds. Review CUSUM status before checkpointing, rolling back, or reopening adaptation.
                    </p>
                  </div>
                </div>

                {detailData.baselines.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Dual-anchor baselines will initialize automatically once resting readings arrive.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#ECE8F4] text-[#64748B]">
                          <th className="py-2 pr-3 font-medium">Anchor</th>
                          <th className="py-2 px-3 font-medium">Parameter</th>
                          <th className="py-2 px-3 font-medium">Trusted Mean</th>
                          <th className="py-2 px-3 font-medium">Adaptive Mean</th>
                          <th className="py-2 px-3 font-medium">MAD</th>
                          <th className="py-2 px-3 font-medium">CUSUM (+ / -)</th>
                          <th className="py-2 pl-3 font-medium">Protection State</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2EFF8]">
                        {detailData.baselines.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2.5 pr-3 font-mono font-medium text-[#19324D]">
                              {b.anchorType}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#475569]">
                              {b.parameterName}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">
                              {b.trustedMean.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">
                              {b.adaptiveMean.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">
                              {b.baselineMad.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">
                              {b.cusumPos.toFixed(1)} / {b.cusumNeg.toFixed(1)} (H={b.cusumThreshold})
                            </td>
                            <td className="py-2.5 pl-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusTag
                                  status={b.isFrozen ? 'frozen' : (b.recoveryStatus as 'stable' | 'recovering' | 'reopened')}
                                />
                                {b.frozenReason && (
                                  <span className="text-[11px] text-[#92400E]">{b.frozenReason}</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="rounded-xl bg-[#FAF9F6] border border-[#ECE8F4] p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-[#334155] mb-1">Anchor</label>
                    <select
                      value={baselineAnchor}
                      onChange={(e) => setBaselineAnchor(e.target.value as 'awake_rest' | 'sleep_rest')}
                      className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-white text-xs"
                    >
                      <option value="awake_rest">Awake Rest</option>
                      <option value="sleep_rest">Sleep Rest</option>
                    </select>
                  </div>
                  <div className="lg:col-span-4">
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Clinician Governance Reason
                    </label>
                    <input
                      type="text"
                      value={baselineReason}
                      onChange={(e) => setBaselineReason(e.target.value)}
                      placeholder="e.g., Patient recovered post-hydration; safe to reopen"
                      className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-white text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2 flex items-center gap-2 pb-1.5">
                    <input
                      id="adoptAdaptiveChk"
                      type="checkbox"
                      checked={adoptAdaptive}
                      onChange={(e) => setAdoptAdaptive(e.target.checked)}
                      className="rounded border-[#DCD6EC]"
                    />
                    <label htmlFor="adoptAdaptiveChk" className="text-xs text-[#334155] cursor-pointer">
                      Adopt adaptive on reopen
                    </label>
                  </div>
                  <div className="lg:col-span-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={baselineBusy}
                      onClick={() => handleBaselineAction('checkpoint')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Checkpoint</span>
                    </button>
                    <button
                      type="button"
                      disabled={baselineBusy}
                      onClick={() => handleBaselineAction('rollback')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F6E5AE] text-[#92400E] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rollback</span>
                    </button>
                    <button
                      type="button"
                      disabled={baselineBusy}
                      onClick={() => handleBaselineAction('reopen')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reopen</span>
                    </button>
                  </div>
                </div>

                {detailData.baselineEvents.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#475569]">Baseline Governance Audit Log</p>
                    <div className="max-h-40 overflow-y-auto divide-y divide-[#F0ECE3] text-xs">
                      {detailData.baselineEvents.map((ev) => (
                        <div key={ev.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-semibold text-[#19324D]">
                              {ev.eventType.toUpperCase()} ({ev.anchorType})
                            </span>{' '}
                            · {ev.reason ?? 'Automated engine action'}
                          </div>
                          <span className="text-[#64748B] font-mono tabular-nums">
                            {new Date(ev.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Calm Recheck Request & Explainable Alert Resolution */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-6">
                  {/* Calm Recheck */}
                  <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 text-[#243B53]" />
                      <h3 className="font-display font-bold text-base text-[#243B53]">
                        Request Calm 60s Recheck
                      </h3>
                    </div>
                    <form onSubmit={handleRequestRecheck} className="space-y-3">
                      <textarea
                        rows={2}
                        required
                        value={recheckReason}
                        onChange={(e) => setRecheckReason(e.target.value)}
                        placeholder="Instruction for patient (e.g., Sit quietly for 60s and confirm resting HR & SpO2)"
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs"
                      />
                      {detailData.alerts.filter((a) => a.status !== 'resolved').length > 0 && (
                        <select
                          value={recheckAlertId}
                          onChange={(e) => setRecheckAlertId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs"
                        >
                          <option value="">Link to open alert (optional)…</option>
                          {detailData.alerts
                            .filter((a) => a.status !== 'resolved')
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                #{a.id} · {a.parameterName} ({a.recordedValue})
                              </option>
                            ))}
                        </select>
                      )}
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer"
                      >
                        Send Recheck Request
                      </button>
                    </form>

                    {detailData.recheckRequests.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-[#F0ECE3]">
                        {detailData.recheckRequests.slice(0, 4).map((rc) => (
                          <div key={rc.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <StatusTag status={rc.status} />
                              <span className="text-[#64748B] font-mono tabular-nums">
                                {new Date(rc.createdAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="text-[#475569]">{rc.requestedReason}</p>
                            {rc.patientNotes && (
                              <p className="text-[#166534] font-medium">
                                Patient Response: {rc.patientNotes}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Clinical Notes */}
                  <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                    <h3 className="font-display font-bold text-base text-[#243B53]">
                      Add Clinical Note &amp; Follow-Up
                    </h3>
                    <form onSubmit={handleAddNote} className="space-y-3">
                      <textarea
                        rows={3}
                        required
                        value={noteForm.note}
                        onChange={(e) => setNoteForm({ ...noteForm, note: e.target.value })}
                        placeholder="Clinical observation or guidance..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                      />
                      <input
                        type="text"
                        value={noteForm.followUpAction}
                        onChange={(e) => setNoteForm({ ...noteForm, followUpAction: e.target.value })}
                        placeholder="Follow-up action (optional)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                      />
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-[#D9D0F0] text-[#19324D] font-semibold text-sm cursor-pointer"
                      >
                        Save Clinical Note
                      </button>
                    </form>

                    <div className="space-y-2.5 pt-2">
                      {detailData.notes.map((n) => (
                        <div key={n.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs space-y-1">
                          <div className="flex justify-between text-[#64748B]">
                            <span className="font-semibold text-[#243B53]">{n.doctorName}</span>
                            <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                          </div>
                          <p className="text-[#475569]">{n.note}</p>
                          {n.followUpAction && (
                            <p className="text-[#19324D] font-medium">Action: {n.followUpAction}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Explainable Alert Resolution History */}
                <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                  <h3 className="font-display font-bold text-base text-[#243B53]">
                    Explainable Patient Alert Resolution Queue
                  </h3>
                  {detailData.alerts.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No alerts recorded for this patient.</p>
                  ) : (
                    <div className="space-y-3">
                      {detailData.alerts.map((a) => {
                        const evidence = parseEvidenceItems(a.evidenceJson);
                        return (
                          <div key={a.id} className="rounded-xl border border-[#ECE8F4] bg-[#FAF9F6] p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <AlertCategoryTag category={a.alertCategory} />
                                <StatusTag status={a.severity} />
                                <span className="text-sm font-semibold text-[#243B53]">
                                  {a.parameterName}: <span className="font-mono">{a.recordedValue}</span>
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <DataQualityTag status={a.dataQuality} />
                                <StatusTag status={a.status} />
                              </div>
                            </div>

                            <div className="text-xs text-[#475569] space-y-1">
                              <p>{a.thresholdNote}</p>
                              {(a.trustedBaselineSnapshot || a.adaptiveBaselineSnapshot) && (
                                <p className="font-mono text-[#19324D]">
                                  {a.trustedBaselineSnapshot ?? ''}
                                  {a.adaptiveBaselineSnapshot ? ` · ${a.adaptiveBaselineSnapshot}` : ''}
                                </p>
                              )}
                              {a.trendSummary && <p>Trend: {a.trendSummary}</p>}
                              {a.contextSnapshot && <p>Context: {a.contextSnapshot}</p>}
                              {a.suggestedAction && (
                                <p className="text-[#19324D] font-medium">
                                  Suggested Action: {a.suggestedAction}
                                </p>
                              )}
                              {evidence.length > 0 && (
                                <ul className="list-disc pl-4 text-[#475569] space-y-0.5 pt-1">
                                  {evidence.slice(0, 4).map((ev, idx) => (
                                    <li key={idx}>{ev}</li>
                                  ))}
                                </ul>
                              )}
                              <p className="text-[#64748B] font-mono">
                                Ack: {a.acknowledgementStatus} · {new Date(a.createdAt).toLocaleString()}
                              </p>
                            </div>

                            {a.status !== 'resolved' ? (
                              <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-1">
                                <input
                                  type="text"
                                  placeholder="Add clinical remarks..."
                                  value={remarkDrafts[a.id] ?? ''}
                                  onChange={(e) =>
                                    setRemarkDrafts({ ...remarkDrafts, [a.id]: e.target.value })
                                  }
                                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-[#DCD6EC] bg-white text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAlert(a.id, 'reviewed', 'acknowledged')}
                                  className="px-3 py-1.5 rounded-lg bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Acknowledge
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAlert(a.id, 'reviewed', 'under_review')}
                                  className="px-3 py-1.5 rounded-lg bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Under Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAlert(a.id, 'resolved', 'resolved')}
                                  className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Resolve
                                </button>
                              </div>
                            ) : (
                              a.doctorRemarks && (
                                <p className="text-xs text-[#166534] font-medium">
                                  Remarks: {a.doctorRemarks}
                                </p>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Medications Prescriber + Symptoms & Environment Context */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Pill className="w-4 h-4 text-[#243B53]" />
                      <h3 className="font-display font-bold text-base text-[#243B53]">
                        Medication Reminders &amp; Self-Reported Adherence
                      </h3>
                    </div>
                    {editingMedId !== null && (
                      <button
                        type="button"
                        onClick={resetMedForm}
                        className="text-xs font-medium text-[#64748B] hover:text-[#19324D] underline cursor-pointer"
                      >
                        Cancel edit
                      </button>
                    )}
                  </div>
                  <form onSubmit={handlePrescribeMed} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#334155]">Medicine name</span>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Metoprolol"
                        value={medForm.name}
                        onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#334155]">Dosage</span>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 25 mg"
                        value={medForm.dosage}
                        onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#334155]">Frequency</span>
                      <select
                        value={medForm.frequency}
                        onChange={(e) => {
                          const freq = e.target.value as MedicationFrequency;
                          const opt = FREQUENCY_OPTIONS.find((o) => o.value === freq);
                          setMedForm((prev) => ({
                            ...prev,
                            frequency: freq,
                            reminderTimes:
                              editingMedId === null && opt ? [...opt.defaultTimes] : prev.reminderTimes,
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                      >
                        {FREQUENCY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#334155]">Reminder time(s)</span>
                        {medForm.reminderTimes.length < 12 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMedForm((prev) => ({
                                ...prev,
                                reminderTimes: [...prev.reminderTimes, '20:00'],
                              }))
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#243B53] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {medForm.reminderTimes.map((t, idx) => (
                          <div
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6]"
                          >
                            <input
                              type="time"
                              required
                              value={t}
                              onChange={(e) => {
                                const next = [...medForm.reminderTimes];
                                next[idx] = e.target.value;
                                setMedForm({ ...medForm, reminderTimes: next });
                              }}
                              className="bg-transparent text-xs font-mono text-[#334155] focus:outline-none"
                            />
                            {medForm.reminderTimes.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMedForm((prev) => ({
                                    ...prev,
                                    reminderTimes: prev.reminderTimes.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="text-[#64748B] hover:text-[#991B1B] cursor-pointer"
                                aria-label="Remove reminder time"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#334155]">Start date</span>
                        <input
                          type="date"
                          value={medForm.startDate}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            const dur = Number(medForm.durationDays);
                            setMedForm((prev) => ({
                              ...prev,
                              startDate: nextStart,
                              endDate:
                                nextStart && prev.durationDays && Number.isInteger(dur) && dur >= 1
                                  ? addDays(nextStart, dur - 1)
                                  : prev.endDate,
                              durationDays:
                                !prev.durationDays && nextStart && prev.endDate && prev.endDate >= nextStart
                                  ? String(diffDaysInclusive(nextStart, prev.endDate))
                                  : prev.durationDays,
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#334155]">End date</span>
                        <input
                          type="date"
                          min={medForm.startDate || undefined}
                          value={medForm.endDate}
                          onChange={(e) => {
                            const nextEnd = e.target.value;
                            setMedForm((prev) => ({
                              ...prev,
                              endDate: nextEnd,
                              durationDays:
                                nextEnd && prev.startDate && nextEnd >= prev.startDate
                                  ? String(diffDaysInclusive(prev.startDate, nextEnd))
                                  : '',
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#334155]">Duration (days)</span>
                        <input
                          type="number"
                          min={1}
                          max={3650}
                          placeholder="Ongoing"
                          value={medForm.durationDays}
                          onChange={(e) => {
                            const val = e.target.value;
                            const dur = Number(val);
                            setMedForm((prev) => ({
                              ...prev,
                              durationDays: val,
                              endDate:
                                !val
                                  ? ''
                                  : prev.startDate && Number.isInteger(dur) && dur >= 1 && dur <= 3650
                                    ? addDays(prev.startDate, dur - 1)
                                    : prev.endDate,
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      placeholder="Instructions (optional)"
                      value={medForm.instructions}
                      onChange={(e) => setMedForm({ ...medForm, instructions: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#CBC0EA] cursor-pointer"
                    >
                      {editingMedId !== null
                        ? 'Update Medication Schedule'
                        : 'Prescribe Reminder Schedule'}
                    </button>
                  </form>

                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setMedInitialPatientId(selectedPatientId);
                          setMedRefreshKey((k) => k + 1);
                          setActiveTab('medications');
                        }}
                        className="text-[11px] font-semibold text-[#243B53] hover:text-[#19324D] underline cursor-pointer"
                      >
                        Open Medication Management
                      </button>
                    </div>
                    {detailData.medications.map((m) => {
                      const times = getReminderTimes(m);
                      const startStr = getEffectiveStartDate(m);
                      const endStr = getEffectiveEndDate(m);
                      const statusLabel = getScheduleStatus(m);
                      const isPersonal = m.doctorId === null || m.doctorId === undefined;
                      const isDiscontinued = statusLabel === 'Discontinued';
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl bg-[#FAF9F6] border border-[#ECE8F4] p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-[#19324D]">
                              {m.name} · {m.dosage}{' '}
                              <span className="font-normal text-[11px] text-[#64748B]">
                                ({isPersonal ? 'Patient-added' : 'Prescribed'})
                              </span>
                            </p>
                            <p className="text-[#475569]">
                              {formatFrequencyLabel(m.frequency, m.scheduleLabel)} ·{' '}
                              <span className="font-mono text-[#334155]">
                                {times.map(formatDisplayTime).join(', ')}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {formatDisplayDate(startStr)} →{' '}
                              {endStr ? formatDisplayDate(endStr) : 'Ongoing'}
                              {m.instructions ? ` · ${m.instructions}` : ''}
                            </p>
                            {isDiscontinued && m.discontinuedReason && (
                              <p className="text-[11px] text-[#991B1B]">
                                Discontinued: {m.discontinuedReason}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleMedication(m.id, m.isActive)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                statusLabel === 'Active'
                                  ? 'bg-[#DCEDE2] text-[#166534]'
                                  : statusLabel === 'Completed'
                                    ? 'bg-[#C9DFF0] text-[#19324D]'
                                    : 'bg-[#ECE9E2] text-[#475569]'
                              }`}
                            >
                              {statusLabel === 'Active'
                                ? 'Active (Pause)'
                                : isDiscontinued
                                  ? 'Discontinued (Reactivate)'
                                  : `${statusLabel} (Resume)`}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEditMedication(m)}
                              className="p-1.5 rounded-lg border border-[#DCD6EC] bg-white text-[#334155] hover:bg-[#D9D0F0]/45 cursor-pointer"
                              title="Edit schedule"
                              aria-label={`Edit ${m.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {!isDiscontinued &&
                              (confirmDeleteMedId === m.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMedication(m.id)}
                                    className="px-2 py-1 rounded-lg bg-[#F2B8B5] text-[#991B1B] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Discontinue
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMedId(null)}
                                    className="px-2 py-1 rounded-lg bg-[#ECE9E2] text-[#475569] text-[11px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMedId(m.id)}
                                  className="p-1.5 rounded-lg border border-[#DCD6EC] bg-white text-[#991B1B] hover:bg-[#F2B8B5]/55 cursor-pointer"
                                  title="Discontinue schedule"
                                  aria-label={`Discontinue ${m.name}`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                    {detailData.medicationLogs.length > 0 && (
                      <div className="pt-2 border-t border-[#F0ECE3] text-xs space-y-1.5">
                        <p className="font-semibold text-[#334155]">Recent Self-Reported Adherence</p>
                        {detailData.medicationLogs.slice(0, 6).map((l) => {
                          const med = detailData.medications.find((item) => item.id === l.medicationId);
                          const friendly = mapRawStatusToReminderStatus(l.status);
                          const parsedSlot = parseScheduledFor(l.scheduledFor, med?.reminderTime);
                          return (
                            <div
                              key={l.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[#475569]"
                            >
                              <span className="truncate">
                                <strong className="text-[#19324D]">
                                  {med ? `${med.name} (${med.dosage})` : `Med #${l.medicationId}`}
                                </strong>{' '}
                                ·{' '}
                                <span
                                  className={`font-semibold ${
                                    friendly === 'Acknowledged'
                                      ? 'text-[#166534]'
                                      : friendly === 'Missed'
                                        ? 'text-[#991B1B]'
                                        : 'text-[#92400E]'
                                  }`}
                                >
                                  {friendly}
                                </span>
                                {l.notes ? ` (${l.notes})` : ''}
                              </span>
                              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                                {formatDisplayDate(parsedSlot.date)} {formatDisplayTime(parsedSlot.time)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Symptoms & Environmental Exposure Timeline */}
                <div className="lg:col-span-6 rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Wind className="w-4 h-4 text-[#19324D]" />
                    <h3 className="font-display font-bold text-base text-[#243B53]">
                      Symptoms &amp; Environmental Context (Non-Diagnostic)
                    </h3>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#475569]">Patient Symptom Check-Ins</p>
                    {detailData.symptoms.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No symptom check-ins submitted.</p>
                    ) : (
                      detailData.symptoms.slice(0, 5).map((sym) => (
                        <div key={sym.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#243B53]">{sym.symptoms}</span>
                            <StatusTag
                              status={
                                sym.severity === 'severe'
                                  ? 'critical'
                                  : sym.severity === 'moderate'
                                    ? 'warning'
                                    : 'normal'
                              }
                              label={sym.severity}
                            />
                          </div>
                          {sym.notes && <p className="text-[#475569]">{sym.notes}</p>}
                          <p className="text-[#64748B] font-mono">
                            {new Date(sym.recordedAt).toLocaleString()}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#F0ECE3]">
                    <p className="text-xs font-semibold text-[#475569]">
                      Ambient Air Quality Context (PM2.5 · PM10 · MQ-9)
                    </p>
                    {detailData.environmentalExposures.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No environmental exposure logs yet.</p>
                    ) : (
                      detailData.environmentalExposures.slice(0, 5).map((env) => (
                        <div key={env.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#243B53]">
                              PM2.5 {env.pm25} · PM10 {env.pm10} · MQ-9 {env.mq9Ppm} ppm
                            </span>
                            <StatusTag
                              status={
                                env.sensorStatus === 'elevated'
                                  ? 'warning'
                                  : env.sensorStatus === 'fault'
                                    ? 'critical'
                                    : 'normal'
                              }
                              label={env.sensorStatus}
                            />
                          </div>
                          {env.correlatedVitalNote && (
                            <p className="text-[#19324D]">{env.correlatedVitalNote}</p>
                          )}
                          <p className="text-[#64748B] font-mono">
                            {new Date(env.recordedAt).toLocaleString()}
                            {env.isSimulated ? ' · DEMO' : ''}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LIVE MONITORING TAB */}
          {activeTab === 'monitoring' && (
            <div className="space-y-5">
              <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#19324D]">
                    Real-Time Patient Telemetry Feed
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Updates automatically over WebSockets as wearable readings, SOS alerts, and rechecks arrive
                  </p>
                </div>
                <select
                  value={simScenario}
                  onChange={(e) => setSimScenario(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs font-medium"
                >
                  {SIM_SCENARIOS.map((sc) => (
                    <option key={sc.value} value={sc.value}>
                      {sc.label}
                    </option>
                  ))}
                </select>
              </div>

              {data.patients.length === 0 ? (
                <EmptyState
                  title="No assigned patients to monitor"
                  description="Patients assigned to your care list appear here with live wearable metrics."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {data.patients.map((p) => {
                    const dev = p.devices[0];
                    return (
                      <div
                        key={p.patientId}
                        className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display font-bold text-base text-[#243B53]">
                                {p.fullName}
                              </h3>
                              <StatusTag status={p.healthStatus} />
                              {p.baselineFrozen && <StatusTag status="frozen" />}
                            </div>
                            <p className="text-xs text-[#64748B] mt-1">
                              {dev ? `${dev.deviceName} · ${dev.operatingMode ?? dev.connectionStatus}` : 'No wearable paired'}
                              {p.latestReading
                                ? ` · Updated ${new Date(p.latestReading.recordedAt).toLocaleTimeString()}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handlePatientSim(p.patientId, p.simulation.active ? 'stop' : 'start')
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {p.simulation.active ? 'Stop Demo' : 'Start Demo'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePatientSim(p.patientId, 'critical')}
                              className="px-3 py-1.5 rounded-lg bg-[#F5D5C5] text-[#92400E] text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Spike
                            </button>
                          </div>
                        </div>

                        {p.latestReading ? (
                          <div className="grid grid-cols-5 gap-2 text-center bg-[#FAF9F6] rounded-xl p-3">
                            <div>
                              <span className="text-[11px] text-[#64748B]">HR</span>
                              <p className="font-mono font-bold text-base tabular-nums">
                                {p.latestReading.heartRate}
                              </p>
                            </div>
                            <div>
                              <span className="text-[11px] text-[#64748B]">SpO2</span>
                              <p className="font-mono font-bold text-base tabular-nums">
                                {p.latestReading.spo2}%
                              </p>
                            </div>
                            <div>
                              <span className="text-[11px] text-[#64748B]">Temp</span>
                              <p className="font-mono font-bold text-base tabular-nums">
                                {p.latestReading.bodyTemperature}°
                              </p>
                            </div>
                            <div>
                              <span className="text-[11px] text-[#64748B]">BP</span>
                              <p className="font-mono font-bold text-base tabular-nums">
                                {p.latestReading.systolicBp}/{p.latestReading.diastolicBp}
                              </p>
                            </div>
                            <div>
                              <span className="text-[11px] text-[#64748B]">NEWS2</span>
                              <p className="font-mono font-bold text-base tabular-nums text-[#19324D]">
                                {p.latestReading.news2Score ?? 0}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-[#64748B]">Awaiting first sensor packet…</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* HEALTH ALERTS TAB */}
          {activeTab === 'alerts' && (
            <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Explainable Health Alert Queue
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'open', 'reviewed', 'resolved'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAlertFilter(f)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        alertFilter === f
                          ? 'bg-[#C9DFF0] text-[#19324D]'
                          : 'bg-[#FAF9F6] text-[#475569]'
                      }`}
                    >
                      {f[0].toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                  <select
                    value={alertCategoryFilter}
                    onChange={(e) => setAlertCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-white text-xs font-medium"
                  >
                    <option value="all">All Categories</option>
                    <option value="SOS_URGENT">SOS Urgent</option>
                    <option value="CLINICAL_REVIEW">Clinical Review</option>
                    <option value="RECHECK">Recheck</option>
                    <option value="MONITOR_WATCH">Monitor Watch</option>
                  </select>
                </div>
              </div>

              {filteredAlerts.length === 0 ? (
                <EmptyState
                  title="No alerts in this queue"
                  description="Detected abnormal patient readings will appear here for clinician review."
                />
              ) : (
                <div className="space-y-3">
                  {filteredAlerts.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-[#ECE8F4] bg-[#FAF9F6] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <AlertCategoryTag category={a.alertCategory} />
                          <StatusTag status={a.severity} />
                          <span className="font-semibold text-sm text-[#243B53]">
                            {a.patientName} — {a.parameterName}:{' '}
                            <span className="font-mono">{a.recordedValue}</span>
                          </span>
                          {a.isSimulated && (
                            <span className="text-xs text-[#243B53] font-medium">· DEMO DATA</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <DataQualityTag status={a.dataQuality} />
                          <StatusTag status={a.status} />
                        </div>
                      </div>

                      <div className="text-xs text-[#475569] space-y-1">
                        <p>
                          {a.thresholdNote} · {new Date(a.createdAt).toLocaleString()}
                        </p>
                        {a.trustedBaselineSnapshot && (
                          <p className="font-mono text-[#19324D]">
                            {a.trustedBaselineSnapshot}
                            {a.adaptiveBaselineSnapshot ? ` · ${a.adaptiveBaselineSnapshot}` : ''}
                          </p>
                        )}
                        {a.trendSummary && <p>Trend: {a.trendSummary}</p>}
                        {a.suggestedAction && (
                          <p className="text-[#19324D] font-medium">Action: {a.suggestedAction}</p>
                        )}
                      </div>

                      {a.status !== 'resolved' ? (
                        <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                          <input
                            type="text"
                            placeholder="Add clinician remarks before updating status..."
                            value={remarkDrafts[a.id] ?? ''}
                            onChange={(e) =>
                              setRemarkDrafts({ ...remarkDrafts, [a.id]: e.target.value })
                            }
                            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#DCD6EC] bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateAlert(a.id, 'reviewed', 'acknowledged')}
                            className="px-3.5 py-2 rounded-xl bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Acknowledge
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateAlert(a.id, 'reviewed', 'under_review')}
                            className="px-3.5 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Under Review
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateAlert(a.id, 'resolved', 'resolved')}
                            className="px-3.5 py-2 rounded-xl bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Resolve
                          </button>
                        </div>
                      ) : (
                        a.doctorRemarks && (
                          <p className="text-xs text-[#166534] font-medium">
                            Doctor Remarks: {a.doctorRemarks}
                          </p>
                        )
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MEDICATION MANAGEMENT TAB */}
          {activeTab === 'medications' && (
            <DoctorMedicationManagement
              apiFetch={apiFetch}
              doctorName={data.doctor.fullName}
              refreshKey={medRefreshKey}
              initialPatientId={medInitialPatientId}
              onNotify={showToast}
              onOpenPatientDetail={(pid) => {
                setSelectedPatientId(pid);
                setActiveTab('patients');
              }}
            />
          )}

          {/* REPORTS TAB */}
          {activeTab === 'reports' && (
            <div className="max-w-2xl rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-5">
              <h2 className="font-display font-bold text-lg text-[#19324D]">
                Generate Clinical Patient PDF Report
              </h2>
              <p className="text-xs text-[#64748B]">
                Includes NEWS2 severity scores, data quality metrics, protected dual-anchor baselines, alerts, and clinical notes.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Select Assigned Patient
                  </label>
                  <select
                    value={reportPatientId ?? ''}
                    onChange={(e) => setReportPatientId(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                  >
                    {data.patients.map((p) => (
                      <option key={p.patientId} value={p.patientId}>
                        {p.fullName} ({p.healthStatus})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Date Range
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(['today', '7d', '30d', 'custom'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setDetailRange(r)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                          detailRange === r
                            ? 'bg-[#D9D0F0] text-[#19324D]'
                            : 'bg-[#FAF9F6] text-[#475569]'
                        }`}
                      >
                        {r === 'today' ? 'Today' : r === '7d' ? 'Last 7 Days' : r === '30d' ? 'Last 30 Days' : 'Custom'}
                      </button>
                    ))}
                  </div>
                </div>

                {detailRange === 'custom' && (
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={detailFrom}
                      onChange={(e) => setDetailFrom(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#DCD6EC] text-sm"
                    />
                    <input
                      type="date"
                      value={detailTo}
                      onChange={(e) => setDetailTo(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#DCD6EC] text-sm"
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={!reportPatientId}
                  onClick={() => reportPatientId && handleExportReport(reportPatientId)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#343A40] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Generate &amp; Download PDF Report</span>
                </button>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Clinician Notifications
                </h2>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-3.5 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer"
                >
                  Mark All Read
                </button>
              </div>
              {data.notifications.length === 0 ? (
                <EmptyState title="No notifications" description="Clinical alerts and assignments appear here." />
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
                        <p className="text-xs text-[#64748B]">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.id)}
                          className="text-xs font-semibold text-[#243B53] hover:underline cursor-pointer"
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

          {/* PROFILE & SETTINGS */}
          {activeTab === 'profile' && (
            <div className="max-w-xl rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">Clinician Profile</h2>
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <input
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                />
                <input
                  type="tel"
                  required
                  value={profileForm.phoneNumber}
                  onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })}
                  placeholder="Phone Number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                />
                <input
                  type="text"
                  required
                  value={profileForm.specialization}
                  onChange={(e) => setProfileForm({ ...profileForm, specialization: e.target.value })}
                  placeholder="Specialization"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                />
                <input
                  type="text"
                  required
                  value={profileForm.hospitalClinic}
                  onChange={(e) => setProfileForm({ ...profileForm, hospitalClinic: e.target.value })}
                  placeholder="Hospital or Clinic"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#C9DFF0] text-[#19324D] font-semibold text-sm cursor-pointer"
                >
                  Save Clinician Profile
                </button>
              </form>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-xl rounded-[20px] bg-white border border-[#DCD6EC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">Clinician Settings</h2>
              <p className="text-sm text-[#475569]">
                Medical Registration Number:{' '}
                <strong className="font-mono text-[#243B53]">{data.doctor.medicalRegNumber}</strong>
              </p>
              <MedicalDisclaimerBanner />
            </div>
          )}
        </>
      )}
    </PortalShell>
  );
}
