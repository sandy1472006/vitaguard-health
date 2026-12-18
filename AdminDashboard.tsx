import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Stethoscope,
  UserCheck,
  Users,
  Watch,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCategoryTag,
  DataQualityTag,
  EmptyState,
  PortalShell,
  StatusTag,
  type NavItem,
  type NotificationItem,
} from '../../components/ui/PastelPrimitives';
import { useAuth } from '../../context/AuthContext';

interface UserPermissions {
  canSimulateWearable: boolean;
  canExportReports: boolean;
  canManageBaselines: boolean;
  canTriggerSos: boolean;
}

interface AdminOverviewData {
  stats: {
    totalPatients: number;
    totalDoctors: number;
    pendingApprovals: number;
    totalDevices: number;
    activeDevices: number;
    totalAlerts: number;
    openCriticalAlerts: number;
    activeSosEvents?: number;
    pendingRechecks?: number;
    activeSimulations: number;
  };
  users: Array<{
    id: number;
    email: string;
    role: 'patient' | 'doctor' | 'admin';
    fullName: string;
    phoneNumber: string | null;
    status: string;
    permissions?: string | null;
    createdAt: string;
  }>;
  doctors: Array<{
    doctorId: number;
    userId: number;
    fullName: string;
    email: string;
    specialization: string;
    medicalRegNumber: string;
    hospitalClinic: string;
    approvalStatus: 'pending' | 'approved' | 'rejected';
    status: string;
    createdAt: string;
  }>;
  patients: Array<{
    patientId: number;
    userId: number;
    fullName: string;
    email: string;
    age: number | null;
    gender: string | null;
    healthStatus: 'normal' | 'attention' | 'critical';
    assignedDoctorId: number | null;
    assignedDoctorName: string | null;
    createdAt: string;
  }>;
  devices: Array<{
    id: number;
    deviceIdentifier: string;
    deviceName: string;
    hardwareType: string;
    patientId: number | null;
    patientName: string | null;
    connectionStatus: 'connected' | 'disconnected' | 'simulating';
    operatingMode: 'simulation' | 'hardware' | 'disconnected';
    isSimulated: boolean;
    batteryLevel: number;
    hasPpg: boolean;
    hasImu: boolean;
    hasHaptic: boolean;
    hasSosButton: boolean;
    loraNodeId: string | null;
    lastSyncAt: string | null;
  }>;
  alerts: Array<{
    id: number;
    patientName: string;
    parameterName: string;
    recordedValue: string;
    severity: 'warning' | 'critical';
    alertCategory: string;
    status: 'open' | 'reviewed' | 'resolved';
    acknowledgementStatus: string;
    dataQuality: string;
    isSimulated: boolean;
    createdAt: string;
  }>;
  readingsSummary: Array<{
    id: number;
    overallStatus: string;
    dataStatus: string;
    news2Score: number;
    isOfflineQueued: boolean;
    isSimulated: boolean;
    recordedAt: string;
  }>;
  logs: Array<{
    id: number;
    actorRole: string;
    action: string;
    details: string | null;
    createdAt: string;
  }>;
  thresholds: Array<{
    parameterName: string;
    displayLabel: string;
    unit: string;
    normalMin: number;
    normalMax: number;
    warningMin: number | null;
    warningMax: number | null;
    criticalMin: number | null;
    criticalMax: number | null;
  }>;
  engineParameters?: {
    ewmaAlpha: number;
    maxDriftPercent: number;
    cusumK: number;
    cusumH: number;
    madNoiseThreshold: number;
    staleMinutes: number;
  };
  sosEvents?: Array<{
    id: number;
    patientId: number;
    patientName: string;
    triggerSource: string;
    status: 'active' | 'acknowledged' | 'resolved';
    notes: string | null;
    hapticAckSent: boolean;
    createdAt: string;
  }>;
  recheckRequests?: Array<{
    id: number;
    patientId: number;
    requestedReason: string;
    status: string;
    patientNotes: string | null;
    createdAt: string;
  }>;
  baselineEvents?: Array<{
    id: number;
    patientId: number;
    anchorType: string;
    eventType: string;
    reason: string | null;
    createdAt: string;
  }>;
  notifications: NotificationItem[];
}

function parseUserPermissions(raw: string | null | undefined, role: string): UserPermissions {
  const defaults: UserPermissions = {
    canSimulateWearable: true,
    canExportReports: true,
    canManageBaselines: role === 'doctor' || role === 'admin',
    canTriggerSos: true,
  };
  if (!raw) return defaults;
  try {
    const p = JSON.parse(raw) as Partial<UserPermissions>;
    return {
      canSimulateWearable: p.canSimulateWearable ?? defaults.canSimulateWearable,
      canExportReports: p.canExportReports ?? defaults.canExportReports,
      canManageBaselines: p.canManageBaselines ?? defaults.canManageBaselines,
      canTriggerSos: p.canTriggerSos ?? defaults.canTriggerSos,
    };
  } catch {
    return defaults;
  }
}

export default function AdminDashboard() {
  const { user, apiFetch, logout, lastEvent } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'patient' | 'doctor' | 'admin'>('all');
  const [editingPermUserId, setEditingPermUserId] = useState<number | null>(null);
  const [permDraft, setPermDraft] = useState<UserPermissions>({
    canSimulateWearable: true,
    canExportReports: true,
    canManageBaselines: false,
    canTriggerSos: true,
  });

  const [assignDraft, setAssignDraft] = useState<Record<number, number>>({});

  const [newDevice, setNewDevice] = useState({
    deviceIdentifier: '',
    deviceName: '',
    hardwareType: 'simulated' as
      | 'simulated'
      | 'esp32_max30102'
      | 'esp32_ppg_imu_lora'
      | 'smartwatch_api',
    patientId: '',
    loraNodeId: '',
    hasPpg: true,
    hasImu: true,
    hasHaptic: true,
    hasSosButton: true,
  });
  const [provisionedKey, setProvisionedKey] = useState<string | null>(null);

  const [thresholdEdits, setThresholdEdits] = useState<
    Record<
      string,
      {
        normalMin: string;
        normalMax: string;
        warningMin: string;
        warningMax: string;
        criticalMin: string;
        criticalMax: string;
      }
    >
  >({});

  const [engineEdits, setEngineEdits] = useState({
    ewmaAlpha: '0.1',
    maxDriftPercent: '8',
    cusumK: '0.5',
    cusumH: '5',
    madNoiseThreshold: '6',
    staleMinutes: '15',
  });
  const formsInitializedRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const syncFormSnapshots = useCallback((json: AdminOverviewData) => {
    const tMap: typeof thresholdEdits = {};
    for (const t of json.thresholds ?? []) {
      tMap[t.parameterName] = {
        normalMin: String(t.normalMin),
        normalMax: String(t.normalMax),
        warningMin: t.warningMin !== null ? String(t.warningMin) : '',
        warningMax: t.warningMax !== null ? String(t.warningMax) : '',
        criticalMin: t.criticalMin !== null ? String(t.criticalMin) : '',
        criticalMax: t.criticalMax !== null ? String(t.criticalMax) : '',
      };
    }
    setThresholdEdits(tMap);
    if (json.engineParameters) {
      setEngineEdits({
        ewmaAlpha: String(json.engineParameters.ewmaAlpha),
        maxDriftPercent: String(json.engineParameters.maxDriftPercent),
        cusumK: String(json.engineParameters.cusumK),
        cusumH: String(json.engineParameters.cusumH),
        madNoiseThreshold: String(json.engineParameters.madNoiseThreshold),
        staleMinutes: String(json.engineParameters.staleMinutes),
      });
    }
  }, []);

  const loadOverview = useCallback(
    async (forceSyncForms = false) => {
      try {
        const res = await apiFetch('/api/admin/overview');
        const json = (await res.json()) as AdminOverviewData & { error?: string };
        if (!res.ok) {
          setError(json.error ?? 'Failed to load admin overview.');
          return;
        }
        setData(json);
        if (!formsInitializedRef.current || forceSyncForms) {
          syncFormSnapshots(json);
          formsInitializedRef.current = true;
        }
      } catch {
        setError('Network error loading admin data.');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, syncFormSnapshots],
  );

  useEffect(() => {
    loadOverview(true);
  }, [loadOverview]);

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
        'sos:new',
        'sos:updated',
      ].includes(lastEvent.type)
    ) {
      loadOverview(false);
    }
  }, [lastEvent, loadOverview]);

  const handleSeedDemo = async () => {
    const res = await apiFetch('/api/admin/demo/seed', { method: 'POST' });
    const json = await res.json();
    if (res.ok) {
      showToast(
        `Demo environment ready (${json.doctorEmail} & ${json.patientEmails?.length ?? 0} patients).`,
      );
      loadOverview(true);
    } else {
      setError(json.error ?? 'Demo seeding failed.');
    }
  };

  const handleDoctorApproval = async (doctorId: number, approvalStatus: 'approved' | 'rejected') => {
    const res = await apiFetch(`/api/admin/doctors/${doctorId}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ approvalStatus }),
    });
    if (res.ok) {
      showToast(`Doctor application ${approvalStatus}.`);
      loadOverview();
    }
  };

  const handleToggleUserStatus = async (userId: number, currentStatus: string) => {
    const next = currentStatus === 'deactivated' ? 'active' : 'deactivated';
    const res = await apiFetch(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Status update failed.');
      return;
    }
    showToast(`User status updated to ${next}.`);
    loadOverview();
  };

  const handleSavePermissions = async (userId: number) => {
    const res = await apiFetch(`/api/admin/users/${userId}/permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions: permDraft }),
    });
    if (res.ok) {
      setEditingPermUserId(null);
      showToast('User permissions saved.');
      loadOverview();
    } else {
      const json = await res.json();
      setError(json.error ?? 'Unable to save permissions.');
    }
  };

  const handleAssignDoctor = async (patientId: number) => {
    const doctorId = assignDraft[patientId];
    if (!doctorId) return;
    const res = await apiFetch('/api/admin/assignments', {
      method: 'POST',
      body: JSON.stringify({ patientId, doctorId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Assignment failed.');
      return;
    }
    showToast('Patient assigned to clinician.');
    loadOverview();
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/devices', {
      method: 'POST',
      body: JSON.stringify({
        deviceIdentifier: newDevice.deviceIdentifier,
        deviceName: newDevice.deviceName,
        hardwareType: newDevice.hardwareType,
        patientId: newDevice.patientId ? Number(newDevice.patientId) : null,
        loraNodeId: newDevice.loraNodeId || undefined,
        hasPpg: newDevice.hasPpg,
        hasImu: newDevice.hasImu,
        hasHaptic: newDevice.hasHaptic,
        hasSosButton: newDevice.hasSosButton,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Device creation failed.');
      return;
    }
    setProvisionedKey(json.provisionedIngestKey ?? null);
    setNewDevice({
      deviceIdentifier: '',
      deviceName: '',
      hardwareType: 'simulated',
      patientId: '',
      loraNodeId: '',
      hasPpg: true,
      hasImu: true,
      hasHaptic: true,
      hasSosButton: true,
    });
    showToast('Wearable device registered.');
    loadOverview();
  };

  const handleDeviceModeChange = async (
    deviceId: number,
    operatingMode: 'simulation' | 'hardware' | 'disconnected',
  ) => {
    const res = await apiFetch(`/api/admin/devices/${deviceId}/mode`, {
      method: 'PATCH',
      body: JSON.stringify({ operatingMode }),
    });
    if (res.ok) {
      showToast(`Device operating mode set to ${operatingMode}.`);
      loadOverview();
    }
  };

  const handleSosTriage = async (sosId: number, status: 'acknowledged' | 'resolved') => {
    const res = await apiFetch(`/api/admin/sos/${sosId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`SOS event marked as ${status}.`);
      loadOverview();
    }
  };

  const handleSaveEngineParams = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/engine-parameters', {
      method: 'PUT',
      body: JSON.stringify({
        ewmaAlpha: Number(engineEdits.ewmaAlpha),
        maxDriftPercent: Number(engineEdits.maxDriftPercent),
        cusumK: Number(engineEdits.cusumK),
        cusumH: Number(engineEdits.cusumH),
        madNoiseThreshold: Number(engineEdits.madNoiseThreshold),
        staleMinutes: Number(engineEdits.staleMinutes),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to update engine parameters.');
      return;
    }
    showToast('Adaptive VitaGuard engine parameters updated.');
    loadOverview(true);
  };

  const handleSaveThreshold = async (parameterName: string) => {
    const draft = thresholdEdits[parameterName];
    if (!draft) return;
    const res = await apiFetch(`/api/admin/thresholds/${parameterName}`, {
      method: 'PUT',
      body: JSON.stringify({
        normalMin: Number(draft.normalMin),
        normalMax: Number(draft.normalMax),
        warningMin: draft.warningMin ? Number(draft.warningMin) : null,
        warningMax: draft.warningMax ? Number(draft.warningMax) : null,
        criticalMin: draft.criticalMin ? Number(draft.criticalMin) : null,
        criticalMax: draft.criticalMax ? Number(draft.criticalMax) : null,
      }),
    });
    if (res.ok) {
      showToast(`Updated demonstration threshold for ${parameterName}.`);
      loadOverview(true);
    }
  };

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/api/admin/notifications/${id}/read`, { method: 'PATCH' });
    loadOverview();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'PATCH' });
    loadOverview();
  };

  const activeSosCount = data?.stats.activeSosEvents ?? (data?.sosEvents ?? []).filter((s) => s.status === 'active').length;

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'governance', label: 'SOS & Baselines', icon: AlertOctagon, badge: activeSosCount },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'doctors', label: 'Doctors', icon: Stethoscope },
    {
      id: 'approvals',
      label: 'Approvals',
      icon: UserCheck,
      badge: data?.stats.pendingApprovals ?? 0,
    },
    { id: 'devices', label: 'Device Management', icon: Watch },
    { id: 'alerts', label: 'Health Alerts', icon: AlertTriangle },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'logs', label: 'Activity Logs', icon: ClipboardList },
    { id: 'settings', label: 'Engine & Thresholds', icon: Settings },
  ];

  const approvedDoctors = (data?.doctors ?? []).filter((d) => d.approvalStatus === 'approved');
  const pendingDoctors = (data?.doctors ?? []).filter((d) => d.approvalStatus === 'pending');

  const filteredUsers = (data?.users ?? []).filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (userSearch) {
      const q = userSearch.toLowerCase();
      return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }
    return true;
  });

  const analyticsChartData = [
    { name: 'Patients', count: data?.stats.totalPatients ?? 0 },
    { name: 'Doctors', count: data?.stats.totalDoctors ?? 0 },
    { name: 'Wearables', count: data?.stats.totalDevices ?? 0 },
    { name: 'Alerts', count: data?.stats.totalAlerts ?? 0 },
  ];

  const alertBreakdownData = [
    {
      name: 'Normal',
      count: (data?.readingsSummary ?? []).filter((r) => r.overallStatus === 'normal').length,
    },
    {
      name: 'Warning',
      count: (data?.readingsSummary ?? []).filter((r) => r.overallStatus === 'warning').length,
    },
    {
      name: 'Critical',
      count: (data?.readingsSummary ?? []).filter((r) => r.overallStatus === 'critical').length,
    },
  ];

  const qualityBreakdownData = [
    {
      name: 'GOOD',
      count: (data?.readingsSummary ?? []).filter((r) => (r.dataStatus ?? 'GOOD') === 'GOOD').length,
    },
    {
      name: 'NOISY',
      count: (data?.readingsSummary ?? []).filter((r) => r.dataStatus === 'NOISY').length,
    },
    {
      name: 'STALE',
      count: (data?.readingsSummary ?? []).filter((r) => r.dataStatus === 'STALE').length,
    },
    {
      name: 'MISSING',
      count: (data?.readingsSummary ?? []).filter((r) => r.dataStatus === 'MISSING').length,
    },
  ];

  const offlineQueuedCount = (data?.readingsSummary ?? []).filter((r) => r.isOfflineQueued).length;

  return (
    <PortalShell
      portalTheme="admin"
      portalLabel="System Administration Portal"
      userName={user?.fullName ?? 'Administrator'}
      userSubtitle={user?.email ?? ''}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      notifications={data?.notifications ?? []}
      onMarkNotificationRead={handleMarkRead}
      onMarkAllRead={handleMarkAllRead}
      onLogout={logout}
      headerActions={
        <div className="flex items-center gap-2">
          <Link
            to="/research"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E8E4DC] text-[#243B53] text-xs font-semibold hover:bg-[#F3F5F2] whitespace-nowrap shrink-0"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Research View</span>
          </Link>
          <button
            type="button"
            onClick={handleSeedDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#CBC0EA] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Initialize Demo Data</span>
          </button>
        </div>
      }
    >
      {toast && (
        <div className="rounded-xl bg-[#DCEDE2] border border-[#B5D6C0] px-4 py-3 text-sm text-[#166534] font-medium">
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

      {loading || !data ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-32 rounded-[18px] bg-white border border-[#E8E4DC] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3.5">
                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-4">
                  <p className="text-xs text-[#64748B]">Patients</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.totalPatients}
                  </p>
                </div>
                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-4">
                  <p className="text-xs text-[#64748B]">Doctors</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.totalDoctors}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F6E5AE]/65 border border-[#E6D18B] p-4">
                  <p className="text-xs text-[#92400E]">Approvals</p>
                  <p className="font-mono font-bold text-2xl text-[#92400E] mt-1 tabular-nums">
                    {data.stats.pendingApprovals}
                  </p>
                </div>
                <div className="rounded-[18px] bg-white border border-[#E8E4DC] p-4">
                  <p className="text-xs text-[#64748B]">Wearables</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.totalDevices}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#DCEDE2]/60 border border-[#C3DBC9] p-4">
                  <p className="text-xs text-[#166534]">Active Devices</p>
                  <p className="font-mono font-bold text-2xl text-[#166534] mt-1 tabular-nums">
                    {data.stats.activeDevices}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F5D5C5]/60 border border-[#EBC2AD] p-4">
                  <p className="text-xs text-[#92400E]">Open Crit</p>
                  <p className="font-mono font-bold text-2xl text-[#92400E] mt-1 tabular-nums">
                    {data.stats.openCriticalAlerts}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#F2B8B5]/65 border border-[#E49E9A] p-4">
                  <p className="text-xs text-[#991B1B]">Active SOS</p>
                  <p className="font-mono font-bold text-2xl text-[#991B1B] mt-1 tabular-nums">
                    {activeSosCount}
                  </p>
                </div>
                <div className="rounded-[18px] bg-[#D9D0F0]/60 border border-[#C5B9E6] p-4">
                  <p className="text-xs text-[#19324D]">Rechecks</p>
                  <p className="font-mono font-bold text-2xl text-[#19324D] mt-1 tabular-nums">
                    {data.stats.pendingRechecks ?? 0}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#243B53]">
                      Pending Doctor Approvals
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('approvals')}
                      className="text-xs font-semibold text-[#166534] hover:underline cursor-pointer"
                    >
                      Open Queue →
                    </button>
                  </div>
                  {pendingDoctors.length === 0 ? (
                    <p className="text-sm text-[#64748B]">No pending doctor registrations.</p>
                  ) : (
                    <div className="space-y-3">
                      {pendingDoctors.map((d) => (
                        <div
                          key={d.doctorId}
                          className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-sm text-[#243B53]">{d.fullName}</p>
                            <p className="text-xs text-[#64748B]">
                              {d.specialization} · Reg: {d.medicalRegNumber} · {d.hospitalClinic}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDoctorApproval(d.doctorId, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDoctorApproval(d.doctorId, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-[#F2B8B5] text-[#991B1B] text-xs font-semibold cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* User Management & Permissions Directory */}
                <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#243B53]">
                      User Accounts &amp; Feature Permissions
                    </h2>
                    <span className="text-xs text-[#64748B] font-mono tabular-nums">
                      {filteredUsers.length} accounts
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search users..."
                        className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs"
                      />
                    </div>
                    {(['all', 'patient', 'doctor', 'admin'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoleFilter(r)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          roleFilter === r
                            ? 'bg-[#DCEDE2] text-[#166534]'
                            : 'bg-[#FAF9F6] text-[#475569]'
                        }`}
                      >
                        {r[0].toUpperCase() + r.slice(1)}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F0ECE3]">
                    {filteredUsers.map((u) => {
                      const isEditingPerms = editingPermUserId === u.id;
                      return (
                        <div key={u.id} className="py-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#243B53] truncate">
                                {u.fullName} · <span className="text-[#64748B]">{u.role}</span>
                              </p>
                              <p className="text-[#64748B] truncate">{u.email}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <StatusTag
                                status={
                                  u.status === 'deactivated'
                                    ? 'deactivated'
                                    : u.status === 'pending'
                                      ? 'pending'
                                      : u.status === 'rejected'
                                        ? 'rejected'
                                        : 'active'
                                }
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingPerms) {
                                    setEditingPermUserId(null);
                                  } else {
                                    setPermDraft(parseUserPermissions(u.permissions, u.role));
                                    setEditingPermUserId(u.id);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#D9D0F0]/65 text-[#19324D] font-medium cursor-pointer whitespace-nowrap"
                              >
                                {isEditingPerms ? 'Close Perms' : 'Permissions'}
                              </button>
                              {u.role !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u.id, u.status)}
                                  className="px-2.5 py-1 rounded-lg border border-[#DFDCD2] hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap"
                                >
                                  {u.status === 'deactivated' ? 'Activate' : 'Deactivate'}
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditingPerms && (
                            <div className="rounded-xl bg-[#FAF9F6] border border-[#E8E4DC] p-3 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap gap-3">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={permDraft.canSimulateWearable}
                                    onChange={(e) =>
                                      setPermDraft({
                                        ...permDraft,
                                        canSimulateWearable: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>Simulate Wearable</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={permDraft.canExportReports}
                                    onChange={(e) =>
                                      setPermDraft({
                                        ...permDraft,
                                        canExportReports: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>Export Reports</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={permDraft.canManageBaselines}
                                    onChange={(e) =>
                                      setPermDraft({
                                        ...permDraft,
                                        canManageBaselines: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>Manage Baselines</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={permDraft.canTriggerSos}
                                    onChange={(e) =>
                                      setPermDraft({
                                        ...permDraft,
                                        canTriggerSos: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>Trigger SOS</span>
                                </label>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSavePermissions(u.id)}
                                className="px-3 py-1 rounded-lg bg-[#A8C3AD] text-[#19324D] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Save Permissions
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SOS & BASELINES GOVERNANCE TAB */}
          {activeTab === 'governance' && (
            <div className="space-y-6">
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <AlertOctagon className="w-5 h-5 text-[#991B1B]" />
                  <h2 className="font-display font-bold text-lg text-[#19324D]">
                    System-Wide SOS Events &amp; Haptic Response
                  </h2>
                </div>
                {(data.sosEvents?.length ?? 0) === 0 ? (
                  <EmptyState
                    title="No SOS signals logged"
                    description="Manual patient SOS or hardware band SOS button events appear here for emergency triage."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {data.sosEvents?.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-[#243B53]">
                              {s.patientName}
                            </span>
                            <StatusTag
                              status={
                                s.status === 'active'
                                  ? 'critical'
                                  : s.status === 'acknowledged'
                                    ? 'acknowledged'
                                    : 'resolved'
                              }
                            />
                            <span className="font-mono text-xs text-[#64748B]">
                              {s.triggerSource} · {s.hapticAckSent ? 'Haptic Ack Sent' : 'Pending Ack'}
                            </span>
                          </div>
                          <p className="text-xs text-[#475569]">
                            {s.notes || 'Urgent SOS escalation'} · {new Date(s.createdAt).toLocaleString()}
                          </p>
                        </div>
                        {s.status !== 'resolved' && (
                          <div className="flex items-center gap-2 shrink-0">
                            {s.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleSosTriage(s.id, 'acknowledged')}
                                className="px-3 py-1.5 rounded-lg bg-[#C9DFF0] text-[#19324D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Acknowledge SOS
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSosTriage(s.id, 'resolved')}
                              className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Resolve SOS
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <h3 className="font-display font-bold text-base text-[#243B53]">
                    Protected Baseline Audit Stream
                  </h3>
                  {(data.baselineEvents?.length ?? 0) === 0 ? (
                    <p className="text-xs text-[#64748B]">No baseline freeze, checkpoint, or rollback events recorded yet.</p>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#F0ECE3] text-xs">
                      {data.baselineEvents?.map((ev) => (
                        <div key={ev.id} className="py-2.5 space-y-0.5">
                          <div className="flex justify-between gap-2">
                            <span className="font-mono font-semibold text-[#19324D]">
                              Patient #{ev.patientId} · {ev.eventType.toUpperCase()} ({ev.anchorType})
                            </span>
                            <span className="text-[#64748B] font-mono tabular-nums">
                              {new Date(ev.createdAt).toLocaleString()}
                            </span>
                          </div>
                          {ev.reason && <p className="text-[#475569]">{ev.reason}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <h3 className="font-display font-bold text-base text-[#243B53]">
                    Recent Calm Recheck Requests
                  </h3>
                  {(data.recheckRequests?.length ?? 0) === 0 ? (
                    <p className="text-xs text-[#64748B]">No calm recheck requests logged yet.</p>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#F0ECE3] text-xs">
                      {data.recheckRequests?.map((r) => (
                        <div key={r.id} className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#243B53]">
                              Patient #{r.patientId}
                            </span>
                            <StatusTag status={r.status === 'completed' ? 'completed' : 'pending'} />
                          </div>
                          <p className="text-[#475569]">{r.requestedReason}</p>
                          {r.patientNotes && (
                            <p className="text-[#166534] font-medium">Response: {r.patientNotes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PATIENTS & ASSIGNMENTS TAB */}
          {activeTab === 'patients' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#19324D]">
                  Patient Management &amp; Doctor Assignment
                </h2>
                <p className="text-xs text-[#64748B]">
                  Assign registered patients to approved clinicians to enable clinical monitoring
                </p>
              </div>
              {data.patients.length === 0 ? (
                <EmptyState
                  title="No registered patients"
                  description="Patients who register on PulseCare or demo seed data appear here."
                  action={
                    <button
                      type="button"
                      onClick={handleSeedDemo}
                      className="px-4 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold cursor-pointer"
                    >
                      Initialize Demo Patients
                    </button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E4DC] text-xs text-[#64748B]">
                        <th className="py-2.5 pr-4 font-medium">Patient</th>
                        <th className="py-2.5 px-3 font-medium">Age / Gender</th>
                        <th className="py-2.5 px-3 font-medium">Health Status</th>
                        <th className="py-2.5 px-3 font-medium">Assigned Doctor</th>
                        <th className="py-2.5 pl-3 font-medium">Assign / Reassign</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                      {data.patients.map((p) => (
                        <tr key={p.patientId}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#243B53]">{p.fullName}</p>
                            <p className="text-xs text-[#64748B]">{p.email}</p>
                          </td>
                          <td className="py-3 px-3 text-xs text-[#475569]">
                            {p.age ?? 'N/A'} · {p.gender ?? 'N/A'}
                          </td>
                          <td className="py-3 px-3">
                            <StatusTag status={p.healthStatus} />
                          </td>
                          <td className="py-3 px-3 text-xs font-medium text-[#475569]">
                            {p.assignedDoctorName ?? 'Unassigned'}
                          </td>
                          <td className="py-3 pl-3">
                            <div className="flex items-center gap-2">
                              <select
                                value={assignDraft[p.patientId] ?? p.assignedDoctorId ?? ''}
                                onChange={(e) =>
                                  setAssignDraft({
                                    ...assignDraft,
                                    [p.patientId]: Number(e.target.value),
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] text-xs"
                              >
                                <option value="">Select approved doctor…</option>
                                {approvedDoctors.map((d) => (
                                  <option key={d.doctorId} value={d.doctorId}>
                                    {d.fullName} ({d.specialization})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAssignDoctor(p.patientId)}
                                className="px-3 py-1.5 rounded-lg bg-[#A8C3AD] text-[#19324D] text-xs font-semibold cursor-pointer"
                              >
                                Assign
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DOCTORS TAB */}
          {activeTab === 'doctors' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">Registered Clinicians</h2>
              {data.doctors.length === 0 ? (
                <EmptyState title="No clinicians registered" description="Doctor applications appear here." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.doctors.map((d) => (
                    <div
                      key={d.doctorId}
                      className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#243B53]">{d.fullName}</span>
                          <StatusTag status={d.approvalStatus} />
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {d.specialization} · {d.hospitalClinic}
                        </p>
                        <p className="text-xs text-[#64748B] font-mono">
                          Reg: {d.medicalRegNumber} · {d.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {d.approvalStatus === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDoctorApproval(d.doctorId, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDoctorApproval(d.doctorId, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-[#F2B8B5] text-[#991B1B] text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(d.userId, d.status)}
                          className="px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-white text-xs cursor-pointer"
                        >
                          {d.status === 'deactivated' ? 'Activate Account' : 'Deactivate Account'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* APPROVALS TAB */}
          {activeTab === 'approvals' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">
                Doctor Registration Approvals
              </h2>
              {pendingDoctors.length === 0 ? (
                <EmptyState
                  title="No pending applications"
                  description="All submitted clinician applications have been reviewed."
                />
              ) : (
                <div className="space-y-3">
                  {pendingDoctors.map((d) => (
                    <div
                      key={d.doctorId}
                      className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <h3 className="font-semibold text-base text-[#243B53]">{d.fullName}</h3>
                        <p className="text-xs text-[#475569]">
                          {d.specialization} · {d.hospitalClinic} · Reg No:{' '}
                          <span className="font-mono">{d.medicalRegNumber}</span>
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {d.email} · Applied {new Date(d.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDoctorApproval(d.doctorId, 'approved')}
                          className="px-4 py-2 rounded-xl bg-[#A8C3AD] text-[#19324D] text-xs font-semibold cursor-pointer"
                        >
                          Approve Clinician
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDoctorApproval(d.doctorId, 'rejected')}
                          className="px-4 py-2 rounded-xl bg-[#F2B8B5] text-[#991B1B] text-xs font-semibold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* DEVICE MANAGEMENT TAB */}
          {activeTab === 'devices' && (
            <div className="space-y-5">
              {provisionedKey && (
                <div className="rounded-[18px] bg-[#DCEDE2] border border-[#B5D6C0] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#166534]">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="font-semibold">
                        Hardware Device Ingest Key Provisioned (shown once — copy now):
                      </p>
                      <code className="font-mono text-xs bg-white/80 px-2 py-0.5 rounded mt-1 inline-block">
                        {provisionedKey}
                      </code>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProvisionedKey(null)}
                    className="underline font-semibold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <h2 className="font-display font-bold text-lg text-[#19324D]">
                    Registered Wearable Fleet &amp; Operating Modes
                  </h2>
                  {data.devices.length === 0 ? (
                    <EmptyState
                      title="No devices registered"
                      description="Register a wearable device or seed demo data."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#E8E4DC] text-[#64748B]">
                            <th className="py-2 pr-3 font-medium">Device</th>
                            <th className="py-2 px-3 font-medium">Owner</th>
                            <th className="py-2 px-3 font-medium">Hardware &amp; Sensors</th>
                            <th className="py-2 px-3 font-medium">Operating Mode</th>
                            <th className="py-2 pl-3 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0ECE3]">
                          {data.devices.map((dev) => (
                            <tr key={dev.id}>
                              <td className="py-3 pr-3">
                                <p className="font-semibold text-[#243B53]">{dev.deviceName}</p>
                                <p className="text-[#64748B] font-mono">
                                  {dev.deviceIdentifier}
                                  {dev.loraNodeId ? ` · LoRa ${dev.loraNodeId}` : ''}
                                </p>
                              </td>
                              <td className="py-3 px-3">{dev.patientName ?? 'Unassigned'}</td>
                              <td className="py-3 px-3">
                                <p className="font-mono text-[#475569]">{dev.hardwareType}</p>
                                <p className="text-[11px] text-[#64748B]">
                                  {[
                                    dev.hasPpg ? 'PPG' : null,
                                    dev.hasImu ? 'IMU' : null,
                                    dev.hasHaptic ? 'Haptic' : null,
                                    dev.hasSosButton ? 'SOS' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </td>
                              <td className="py-3 px-3">
                                <select
                                  value={dev.operatingMode ?? 'simulation'}
                                  onChange={(e) =>
                                    handleDeviceModeChange(
                                      dev.id,
                                      e.target.value as 'simulation' | 'hardware' | 'disconnected',
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] text-xs font-medium"
                                >
                                  <option value="simulation">Simulation</option>
                                  <option value="hardware">Hardware</option>
                                  <option value="disconnected">Disconnected</option>
                                </select>
                              </td>
                              <td className="py-3 pl-3">
                                <StatusTag status={dev.connectionStatus} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#166534]" />
                    <h3 className="font-display font-bold text-base text-[#243B53]">
                      Provision Wearable Node
                    </h3>
                  </div>
                  <form onSubmit={handleCreateDevice} className="space-y-3">
                    <input
                      type="text"
                      required
                      placeholder="Device Identifier (e.g. ESP32-LORA-09)"
                      value={newDevice.deviceIdentifier}
                      onChange={(e) =>
                        setNewDevice({ ...newDevice, deviceIdentifier: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs font-mono"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Device Name"
                      value={newDevice.deviceName}
                      onChange={(e) => setNewDevice({ ...newDevice, deviceName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs"
                    />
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
                      className="w-full px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs"
                    >
                      <option value="simulated">Simulated Demo Device</option>
                      <option value="esp32_ppg_imu_lora">ESP32 PPG + IMU + LoRa Node</option>
                      <option value="esp32_max30102">ESP32 + MAX30102 Node</option>
                      <option value="smartwatch_api">Smartwatch API</option>
                    </select>
                    <input
                      type="text"
                      placeholder="LoRa Node ID (optional)"
                      value={newDevice.loraNodeId}
                      onChange={(e) => setNewDevice({ ...newDevice, loraNodeId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs font-mono"
                    />
                    <select
                      value={newDevice.patientId}
                      onChange={(e) => setNewDevice({ ...newDevice, patientId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] text-xs"
                    >
                      <option value="">Assign to patient (optional)…</option>
                      {data.patients.map((p) => (
                        <option key={p.patientId} value={p.patientId}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#475569] pt-1">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newDevice.hasPpg}
                          onChange={(e) => setNewDevice({ ...newDevice, hasPpg: e.target.checked })}
                        />
                        <span>PPG Sensor</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newDevice.hasImu}
                          onChange={(e) => setNewDevice({ ...newDevice, hasImu: e.target.checked })}
                        />
                        <span>IMU Motion</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newDevice.hasHaptic}
                          onChange={(e) =>
                            setNewDevice({ ...newDevice, hasHaptic: e.target.checked })
                          }
                        />
                        <span>Haptic Alert</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newDevice.hasSosButton}
                          onChange={(e) =>
                            setNewDevice({ ...newDevice, hasSosButton: e.target.checked })
                          }
                        />
                        <span>SOS Button</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#A8C3AD] text-[#19324D] font-semibold text-xs cursor-pointer"
                    >
                      Provision Wearable Device
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* SYSTEM ALERTS */}
          {activeTab === 'alerts' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">
                System-Wide Health Alerts
              </h2>
              {data.alerts.length === 0 ? (
                <EmptyState title="No system alerts" description="Generated alerts appear here." />
              ) : (
                <div className="space-y-2.5">
                  {data.alerts.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#243B53]">
                          {a.patientName} · {a.parameterName}:{' '}
                          <span className="font-mono">{a.recordedValue}</span>
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {new Date(a.createdAt).toLocaleString()} · Ack: {a.acknowledgementStatus}
                          {a.isSimulated ? ' · DEMO DATA' : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertCategoryTag category={a.alertCategory} />
                        <DataQualityTag status={a.dataQuality} />
                        <StatusTag status={a.severity} />
                        <StatusTag status={a.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h2 className="font-display font-bold text-base text-[#243B53]">
                    Platform Entity Overview
                  </h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#A8C3AD" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <h2 className="font-display font-bold text-base text-[#243B53]">
                    Clinical Status Distribution
                  </h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={alertBreakdownData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#D9D0F0" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base text-[#243B53]">
                      Telemetry Signal Quality
                    </h2>
                    <span className="text-xs font-mono text-[#19324D] bg-[#D9D0F0]/55 px-2.5 py-1 rounded-lg tabular-nums">
                      Offline Synced: {offlineQueuedCount}
                    </span>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={qualityBreakdownData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#C9DFF0" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIVITY LOGS */}
          {activeTab === 'logs' && (
            <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#19324D]">System Activity Logs</h2>
              <div className="divide-y divide-[#F0ECE3] text-xs">
                {data.logs.map((l) => (
                  <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#243B53]">{l.action}</span>
                      <span className="text-[#64748B]"> · {l.actorRole}</span>
                      {l.details && <p className="text-[#475569] mt-0.5">{l.details}</p>}
                    </div>
                    <span className="text-[#64748B] tabular-nums">
                      {new Date(l.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SETTINGS: ADAPTIVE ENGINE TUNING & CONFIGURABLE DEMO THRESHOLDS */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Adaptive Engine Parameters */}
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-[#19324D]" />
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#19324D]">
                      VitaGuard Adaptive Engine &amp; Protection Tuning
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Configure EWMA smoothing rate, maximum drift cap from trusted baseline, CUSUM drift freeze thresholds, MAD noise rejection, and staleness timeout.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveEngineParams} className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <div>
                      <label className="text-[#334155] font-medium">EWMA α (0.02–0.5)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.02"
                        max="0.5"
                        value={engineEdits.ewmaAlpha}
                        onChange={(e) =>
                          setEngineEdits({ ...engineEdits, ewmaAlpha: e.target.value })
                        }
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#334155] font-medium">Max Drift % (1–25)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="25"
                        value={engineEdits.maxDriftPercent}
                        onChange={(e) =>
                          setEngineEdits({ ...engineEdits, maxDriftPercent: e.target.value })
                        }
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#334155] font-medium">CUSUM k (0.1–3.0)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="3"
                        value={engineEdits.cusumK}
                        onChange={(e) => setEngineEdits({ ...engineEdits, cusumK: e.target.value })}
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#334155] font-medium">CUSUM H (1.5–30)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1.5"
                        max="30"
                        value={engineEdits.cusumH}
                        onChange={(e) => setEngineEdits({ ...engineEdits, cusumH: e.target.value })}
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#334155] font-medium">MAD Noise Cap</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="20"
                        value={engineEdits.madNoiseThreshold}
                        onChange={(e) =>
                          setEngineEdits({ ...engineEdits, madNoiseThreshold: e.target.value })
                        }
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#334155] font-medium">Stale Minutes</label>
                      <input
                        type="number"
                        step="1"
                        min="2"
                        max="180"
                        value={engineEdits.staleMinutes}
                        onChange={(e) =>
                          setEngineEdits({ ...engineEdits, staleMinutes: e.target.value })
                        }
                        className="w-full mt-1 px-2.5 py-2 rounded-xl border border-[#DFDCD2] bg-[#FAF9F6] font-mono"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#CBC0EA] cursor-pointer"
                  >
                    Save Adaptive Engine Parameters
                  </button>
                </form>
              </div>

              {/* Configurable Demo Thresholds */}
              <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-5">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#19324D]">
                    Configurable Demonstration Health Thresholds
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Important: These thresholds are configurable demonstration settings for alert testing and are not universal medical standards.
                  </p>
                </div>
                <div className="space-y-4">
                  {data.thresholds.map((t) => {
                    const edit = thresholdEdits[t.parameterName];
                    if (!edit) return null;
                    return (
                      <div
                        key={t.parameterName}
                        className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-[#243B53]">
                            {t.displayLabel} ({t.unit})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSaveThreshold(t.parameterName)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#A8C3AD] text-[#19324D] text-xs font-semibold cursor-pointer"
                          >
                            Save Threshold
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                          <div>
                            <label className="text-[#334155]">Normal Min</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.normalMin}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, normalMin: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[#334155]">Normal Max</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.normalMax}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, normalMax: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[#334155]">Warn Min</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.warningMin}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, warningMin: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[#334155]">Warn Max</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.warningMax}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, warningMax: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[#334155]">Crit Min</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.criticalMin}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, criticalMin: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[#334155]">Crit Max</label>
                            <input
                              type="number"
                              step="0.1"
                              value={edit.criticalMax}
                              onChange={(e) =>
                                setThresholdEdits({
                                  ...thresholdEdits,
                                  [t.parameterName]: { ...edit, criticalMax: e.target.value },
                                })
                              }
                              className="w-full mt-1 px-2 py-1.5 rounded-lg border border-[#DFDCD2] bg-white font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </PortalShell>
  );
}
