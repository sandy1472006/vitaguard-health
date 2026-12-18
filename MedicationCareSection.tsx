import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Info,
  Lock,
  Pill,
  Stethoscope,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  addDays,
  buildAcknowledgmentHistory,
  buildDoseOccurrencesForRange,
  formatDisplayDate,
  formatDisplayTime,
  formatFrequencyLabel,
  formatHistoryActionLabel,
  getEffectiveEndDate,
  getEffectiveStartDate,
  getLocalDateStr,
  getMonthGridDays,
  getReminderTimes,
  getScheduleStatus,
  type DoseOccurrence,
  type MedicationHistoryEvent,
  type MedicationLogRecord,
  type MedicationRecord,
  type ReminderStatus,
} from '../../lib/medicationUtils';
import { StatusTag, type NotificationItem } from '../ui/PastelPrimitives';

export interface MedicationCareSectionProps {
  medications: MedicationRecord[];
  medicationLogs: MedicationLogRecord[];
  historyEvents: MedicationHistoryEvent[];
  notifications: NotificationItem[];
  assignedDoctorName?: string | null;
  isOnline: boolean;
  onAcknowledge: (
    medId: number,
    status: 'acknowledged_self_reported' | 'missed',
    scheduledFor: string,
  ) => Promise<void>;
  onMarkNotificationRead: (id: number) => Promise<void> | void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function ReminderStatusBadge({ status, isDueNow }: { status: ReminderStatus; isDueNow?: boolean }) {
  if (status === 'Acknowledged') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#DCEDE2] text-[#166534]">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Acknowledged</span>
      </span>
    );
  }
  if (status === 'Missed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#F2B8B5] text-[#991B1B]">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>Missed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#F6E5AE] text-[#92400E]">
      <Clock className="w-3 h-3 shrink-0" />
      <span>{isDueNow ? 'Due Now' : 'Pending'}</span>
    </span>
  );
}

function mapScheduleStatusToTag(
  schedStatus: 'Active' | 'Paused' | 'Completed' | 'Discontinued',
): 'active' | 'paused' | 'completed' | 'discontinued' {
  if (schedStatus === 'Active') return 'active';
  if (schedStatus === 'Completed') return 'completed';
  if (schedStatus === 'Discontinued') return 'discontinued';
  return 'paused';
}

function getRelativeDayLabel(dateStr: string, todayStr: string): string | null {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, 1)) return 'Tomorrow';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';
  return null;
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MedicationCareSection({
  medications,
  medicationLogs,
  historyEvents,
  notifications,
  assignedDoctorName,
  isOnline,
  onAcknowledge,
  onMarkNotificationRead,
}: MedicationCareSectionProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayStr = getLocalDateStr(now);

  // Calendar state
  const [viewYear, setViewYear] = useState<number>(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayStr);

  // Acknowledge busy state
  const [busyAckKey, setBusyAckKey] = useState<string | null>(null);

  // Prescriptions filter
  const [rxFilter, setRxFilter] = useState<'all' | 'active' | 'past'>('all');

  // History state
  const [historySectionTab, setHistorySectionTab] = useState<'reminders' | 'schedules'>('reminders');
  const [historyFilter, setHistoryFilter] = useState<'all' | ReminderStatus>('all');
  const [showAllHistory, setShowAllHistory] = useState<boolean>(false);

  // Calendar grid & occurrences
  const monthGridDays = useMemo(() => getMonthGridDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const monthOccurrencesByDate = useMemo(() => {
    const map = new Map<string, DoseOccurrence[]>();
    if (monthGridDays.length === 0) return map;
    const list = buildDoseOccurrencesForRange(
      medications,
      medicationLogs,
      monthGridDays[0],
      monthGridDays[monthGridDays.length - 1],
      now,
    );
    for (const occ of list) {
      const bucket = map.get(occ.date);
      if (bucket) bucket.push(occ);
      else map.set(occ.date, [occ]);
    }
    return map;
  }, [medications, medicationLogs, monthGridDays, now]);

  const selectedDateOccurrences = useMemo(() => {
    const cached = monthOccurrencesByDate.get(selectedDate);
    if (cached) return cached;
    return buildDoseOccurrencesForRange(medications, medicationLogs, selectedDate, selectedDate, now);
  }, [monthOccurrencesByDate, selectedDate, medications, medicationLogs, now]);

  // Today + next 3 days occurrences
  const { todayOccurrences, upcomingFutureOccurrences, dueNowOccurrences } = useMemo(() => {
    const list = buildDoseOccurrencesForRange(
      medications,
      medicationLogs,
      todayStr,
      addDays(todayStr, 3),
      now,
    );
    const todayList: DoseOccurrence[] = [];
    const futureList: DoseOccurrence[] = [];
    const dueList: DoseOccurrence[] = [];
    for (const occ of list) {
      if (occ.date === todayStr) {
        todayList.push(occ);
        if (occ.isDueNow && occ.status === 'Pending') {
          dueList.push(occ);
        }
      } else if (occ.status === 'Pending') {
        futureList.push(occ);
      }
    }
    return {
      todayOccurrences: todayList,
      upcomingFutureOccurrences: futureList,
      dueNowOccurrences: dueList,
    };
  }, [medications, medicationLogs, todayStr, now]);

  // History (last 60 days + older logged entries)
  const historyAll = useMemo(
    () => buildAcknowledgmentHistory(medications, medicationLogs, 60, now),
    [medications, medicationLogs, now],
  );

  // A. Overview counts
  const overviewCounts = useMemo(() => {
    const todayScheduled = todayOccurrences.length;
    const pendingToday = todayOccurrences.filter((o) => o.status === 'Pending').length;
    const acknowledgedToday = todayOccurrences.filter((o) => o.status === 'Acknowledged').length;
    const missedToday = todayOccurrences.filter((o) => o.status === 'Missed').length;
    const upcomingPending = pendingToday + upcomingFutureOccurrences.length;
    const weekStart = addDays(todayStr, -6);
    const missedWeek = historyAll.filter((o) => o.date >= weekStart && o.status === 'Missed').length;
    const activePrescriptions = medications.filter(
      (m) => getScheduleStatus(m, todayStr) === 'Active',
    ).length;
    return {
      todayScheduled,
      pendingToday,
      acknowledgedToday,
      missedToday,
      upcomingPending,
      missedWeek,
      activePrescriptions,
    };
  }, [todayOccurrences, upcomingFutureOccurrences, historyAll, medications, todayStr]);

  // D. Read-only prescriptions
  const filteredPrescriptions = useMemo(() => {
    return medications.filter((m) => {
      const st = getScheduleStatus(m, todayStr);
      if (rxFilter === 'active') return st === 'Active';
      if (rxFilter === 'past') return st !== 'Active';
      return true;
    });
  }, [medications, rxFilter, todayStr]);

  const pastSchedules = useMemo(() => {
    return medications.filter((m) => getScheduleStatus(m, todayStr) !== 'Active');
  }, [medications, todayStr]);

  // E. History filters
  const historyCounts = useMemo(() => {
    let acknowledged = 0;
    let missed = 0;
    let pending = 0;
    for (const item of historyAll) {
      if (item.status === 'Acknowledged') acknowledged++;
      else if (item.status === 'Missed') missed++;
      else pending++;
    }
    return { all: historyAll.length, acknowledged, missed, pending };
  }, [historyAll]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return historyAll;
    return historyAll.filter((item) => item.status === historyFilter);
  }, [historyAll, historyFilter]);

  const visibleHistory = showAllHistory ? filteredHistory : filteredHistory.slice(0, 12);

  // F. Medication notifications
  const medicationNotifications = useMemo(() => {
    return notifications.filter((n) => n.category === 'medication');
  }, [notifications]);

  const unreadMedicationNotifications = useMemo(() => {
    return medicationNotifications.filter((n) => !n.isRead);
  }, [medicationNotifications]);

  // Handlers
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const current = new Date();
    setViewYear(current.getFullYear());
    setViewMonth(current.getMonth());
    setSelectedDate(getLocalDateStr(current));
  };

  const handleDoseAction = async (
    occ: DoseOccurrence,
    status: 'acknowledged_self_reported' | 'missed',
  ) => {
    setBusyAckKey(occ.key);
    try {
      await onAcknowledge(occ.medicationId, status, occ.scheduledFor);
    } finally {
      setBusyAckKey(null);
    }
  };

  const handleMarkAllMedNotificationsRead = async () => {
    for (const notif of unreadMedicationNotifications) {
      await onMarkNotificationRead(notif.id);
    }
  };

  const selectedRelLabel = getRelativeDayLabel(selectedDate, todayStr);

  return (
    <section className="space-y-5" aria-label="Medication and Care">
      {/* Header + Read-only notice + Safety disclaimer */}
      <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#DCEDE2] text-[#166534] flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#19324D]">
                Medication &amp; Care
              </h2>
              <p className="text-xs text-[#64748B]">
                View your doctor-prescribed medications, acknowledge daily reminders, and check prescription updates.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E8E4DC] text-xs font-medium text-[#334155] shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#166534]" />
            <span>
              Managed by {assignedDoctorName ? assignedDoctorName : 'your assigned doctor'}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#475569]">
          <Info className="w-4 h-4 text-[#243B53] shrink-0 mt-0.5" />
          <p>
            Acknowledging a reminder confirms that you saw the reminder; it does not prove consumption. VitaGuard Health does not diagnose conditions or recommend medication changes. Contact your doctor before modifying any dose.
          </p>
        </div>

        {!isOnline && (
          <div className="rounded-xl bg-[#F5D5C5]/60 border border-[#EBC3AF] px-3.5 py-2 text-xs text-[#92400E]">
            Offline mode: reminder acknowledgments are queued locally and synced automatically when your connection returns.
          </div>
        )}
      </div>

      {/* Due-Now Reminder Alert Strip */}
      {dueNowOccurrences.length > 0 && (
        <div className="rounded-[18px] bg-[#F6E5AE]/70 border border-[#E6CF87] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[#92400E]">
            <Bell className="w-4 h-4 shrink-0" />
            <h3 className="font-display font-bold text-sm text-[#92400E]">
              {dueNowOccurrences.length === 1
                ? 'Medication Reminder Due Now'
                : `${dueNowOccurrences.length} Medication Reminders Due Now`}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {dueNowOccurrences.map((occ) => (
              <div
                key={occ.key}
                className="rounded-xl bg-white/90 border border-[#E6CF87] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#19324D] truncate">
                    {occ.medicationName}{' '}
                    <span className="font-normal text-[#475569]">· {occ.dosage}</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    Scheduled for {formatDisplayTime(occ.time)}
                    {occ.instructions ? ` · ${occ.instructions}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAckKey === occ.key}
                  onClick={() => void handleDoseAction(occ, 'acknowledged_self_reported')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold hover:bg-[#CBE3D3] disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Acknowledge</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* A. Medication Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Today&apos;s Scheduled</p>
          <p className="font-mono font-bold text-2xl tabular-nums text-[#19324D]">
            {overviewCounts.todayScheduled}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {overviewCounts.activePrescriptions} active{' '}
            {overviewCounts.activePrescriptions === 1 ? 'prescription' : 'prescriptions'}
          </p>
        </div>

        <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Upcoming Reminders</p>
          <p className="font-mono font-bold text-2xl tabular-nums text-[#92400E]">
            {overviewCounts.upcomingPending}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {overviewCounts.pendingToday} pending today
          </p>
        </div>

        <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Acknowledged</p>
          <p className="font-mono font-bold text-2xl tabular-nums text-[#166534]">
            {overviewCounts.acknowledgedToday}
          </p>
          <p className="text-[11px] text-[#64748B]">
            Today · {historyCounts.acknowledged} in history
          </p>
        </div>

        <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Missed Reminders</p>
          <p className="font-mono font-bold text-2xl tabular-nums text-[#991B1B]">
            {overviewCounts.missedToday}
          </p>
          <p className="text-[11px] text-[#64748B]">
            Today · {overviewCounts.missedWeek} in last 7 days
          </p>
        </div>
      </div>

      {/* B. Medication Calendar + C. Upcoming Reminders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* B. Medication Calendar */}
        <div className="xl:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#166534]" />
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Medication Calendar
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg border border-[#E8E4DC] bg-[#FAF9F6] text-[#334155] hover:bg-[#F0ECE3] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[132px] text-center text-xs sm:text-sm font-semibold text-[#19324D]">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg border border-[#E8E4DC] bg-[#FAF9F6] text-[#334155] hover:bg-[#F0ECE3] cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="ml-1 px-2.5 py-1 rounded-lg border border-[#E8E4DC] bg-[#FAF9F6] text-xs font-medium text-[#334155] hover:bg-[#F0ECE3] cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((day) => (
                <div key={day} className="text-[11px] font-semibold text-[#64748B] py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGridDays.map((dateStr) => {
                const inMonth = dateStr.startsWith(monthPrefix);
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDate;
                const dayNum = Number(dateStr.slice(8, 10));
                const dayOccs = monthOccurrencesByDate.get(dateStr) ?? [];

                const hasAck = dayOccs.some((o) => o.status === 'Acknowledged');
                const hasPending = dayOccs.some((o) => o.status === 'Pending');
                const hasMissed = dayOccs.some((o) => o.status === 'Missed');

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateStr);
                      if (!inMonth) {
                        setViewYear(Number(dateStr.slice(0, 4)));
                        setViewMonth(Number(dateStr.slice(5, 7)) - 1);
                      }
                    }}
                    className={`h-11 rounded-xl border text-xs flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#C9DFF0]/75 border-[#89B0CE] text-[#19324D] font-bold'
                        : isToday
                          ? 'bg-[#DCEDE2]/55 border-[#A8C3AD] text-[#19324D] font-bold'
                          : inMonth
                            ? 'bg-[#FAF9F6]/70 border-transparent hover:border-[#DFDCD2] text-[#334155]'
                            : 'bg-transparent border-transparent text-[#94A3B8] hover:bg-[#FAF9F6]/50'
                    }`}
                    aria-label={`${formatDisplayDate(dateStr)}, ${dayOccs.length} scheduled`}
                    aria-pressed={isSelected}
                  >
                    <span className="tabular-nums leading-none">{dayNum}</span>
                    <span className="flex items-center gap-0.5 h-1.5">
                      {hasAck && <span className="w-1.5 h-1.5 rounded-full bg-[#166534]" />}
                      {hasPending && <span className="w-1.5 h-1.5 rounded-full bg-[#92400E]" />}
                      {hasMissed && <span className="w-1.5 h-1.5 rounded-full bg-[#991B1B]" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#166534]" /> Acknowledged
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#92400E]" /> Pending
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#991B1B]" /> Missed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#DCEDE2] border border-[#A8C3AD]" /> Today
              </span>
            </div>
          </div>

          {/* Selected Date Schedule Panel */}
          <div className="pt-3 border-t border-[#F0ECE3] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#243B53]">
                Scheduled for {formatDisplayDate(selectedDate)}
                {selectedRelLabel ? (
                  <span className="ml-1.5 text-[#64748B] font-normal">({selectedRelLabel})</span>
                ) : null}
              </h4>
              <span className="text-[11px] text-[#64748B] tabular-nums">
                {selectedDateOccurrences.length}{' '}
                {selectedDateOccurrences.length === 1 ? 'dose' : 'doses'}
              </span>
            </div>

            {selectedDateOccurrences.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl px-3.5 py-3 border border-[#ECE8DF]">
                No medications scheduled on this date.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {selectedDateOccurrences.map((occ) => (
                  <div
                    key={occ.key}
                    className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#19324D] truncate">
                        {occ.medicationName}{' '}
                        <span className="font-normal text-[#475569]">· {occ.dosage}</span>
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        {formatDisplayTime(occ.time)}
                        {occ.frequency === 'as_needed' ? ' · As needed' : ''}
                        {occ.instructions ? ` · ${occ.instructions}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                      {selectedDate <= todayStr && occ.status !== 'Acknowledged' && (
                        <button
                          type="button"
                          disabled={busyAckKey === occ.key}
                          onClick={() => void handleDoseAction(occ, 'acknowledged_self_reported')}
                          className="px-2.5 py-1 rounded-lg bg-[#DCEDE2] text-[#166534] text-[11px] font-semibold hover:bg-[#CBE3D3] disabled:opacity-60 cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* C. Upcoming Reminders */}
        <div className="xl:col-span-5 rounded-[20px] bg-white border border-[#E8E4DC] p-5 flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#92400E]" />
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Upcoming Reminders
              </h3>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Tap Acknowledge to confirm a reminder. Updates appear automatically for your doctor.
            </p>
          </div>

          <div className="space-y-4 overflow-y-auto max-h-[430px] pr-1 flex-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-[#334155]">
                  Today · {formatDisplayDate(todayStr)}
                </h4>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  {todayOccurrences.length}{' '}
                  {todayOccurrences.length === 1 ? 'reminder' : 'reminders'}
                </span>
              </div>

              {todayOccurrences.length === 0 ? (
                <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl px-3.5 py-3 border border-[#ECE8DF]">
                  No medication reminders scheduled for today.
                </p>
              ) : (
                todayOccurrences.map((occ) => (
                  <div
                    key={occ.key}
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      occ.isDueNow && occ.status === 'Pending'
                        ? 'bg-[#F6E5AE]/35 border-[#E6CF87]'
                        : 'bg-[#FAF9F6] border-[#ECE8DF]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#19324D] truncate">
                          {occ.medicationName}
                        </p>
                        <p className="text-xs text-[#475569]">
                          {occ.dosage} ·{' '}
                          <span className="font-mono tabular-nums text-[#334155]">
                            {formatDisplayTime(occ.time)}
                          </span>
                        </p>
                        {occ.doctorName && (
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            Prescribed by {occ.doctorName}
                          </p>
                        )}
                      </div>
                      <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                    </div>

                    {occ.instructions && (
                      <p className="text-[11px] text-[#475569] bg-white rounded-lg px-2.5 py-1.5 border border-[#ECE8DF]">
                        Doctor&apos;s instructions: {occ.instructions}
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      {occ.status !== 'Acknowledged' && (
                        <button
                          type="button"
                          disabled={busyAckKey === occ.key}
                          onClick={() => void handleDoseAction(occ, 'acknowledged_self_reported')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold hover:bg-[#CBE3D3] disabled:opacity-60 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{busyAckKey === occ.key ? 'Saving…' : 'Acknowledge'}</span>
                        </button>
                      )}
                      {occ.status !== 'Missed' && (
                        <button
                          type="button"
                          disabled={busyAckKey === occ.key}
                          onClick={() => void handleDoseAction(occ, 'missed')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F5D5C5] text-[#92400E] text-xs font-medium hover:bg-[#EFC3AD] disabled:opacity-60 cursor-pointer"
                        >
                          Mark Missed
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#F0ECE3]">
              <h4 className="text-xs font-semibold text-[#334155]">Next 3 Days</h4>
              {upcomingFutureOccurrences.length === 0 ? (
                <p className="text-xs text-[#64748B]">No additional upcoming reminders.</p>
              ) : (
                upcomingFutureOccurrences.slice(0, 8).map((occ) => (
                  <div
                    key={occ.key}
                    className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#19324D] truncate">
                        {occ.medicationName}{' '}
                        <span className="font-normal text-[#475569]">· {occ.dosage}</span>
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        {getRelativeDayLabel(occ.date, todayStr) ?? formatDisplayDate(occ.date)} at{' '}
                        {formatDisplayTime(occ.time)}
                      </p>
                    </div>
                    <ReminderStatusBadge status={occ.status} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* D. My Prescriptions (Read-Only) */}
      <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#166534]" />
              <h3 className="font-display font-bold text-base text-[#243B53]">My Prescriptions</h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E8E4DC] text-[11px] font-medium text-[#64748B]">
                <Lock className="w-3 h-3" />
                <span>Read-only · Managed by your doctor</span>
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Only your assigned clinician can add, change, or discontinue prescriptions.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#FAF9F6] border border-[#ECE8DF] rounded-xl p-1">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'active' as const, label: 'Active' },
              { id: 'past' as const, label: 'Past / Discontinued' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRxFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  rxFilter === tab.id
                    ? 'bg-[#DCEDE2] text-[#166534] font-semibold'
                    : 'text-[#64748B] hover:text-[#19324D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredPrescriptions.length === 0 ? (
          <div className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] p-6 text-center text-xs text-[#64748B]">
            {medications.length === 0
              ? 'No prescriptions have been added by your doctor yet.'
              : 'No prescriptions match this filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#ECE8DF] text-[#334155]">
                  <th className="py-2 pr-3 font-semibold">Medicine</th>
                  <th className="py-2 pr-3 font-semibold">Dosage</th>
                  <th className="py-2 pr-3 font-semibold">Frequency &amp; Times</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Start Date</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">End Date</th>
                  <th className="py-2 pr-3 font-semibold">Prescribing Doctor</th>
                  <th className="py-2 pr-3 font-semibold">Instructions</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE3]">
                {filteredPrescriptions.map((med) => {
                  const schedStatus = getScheduleStatus(med, todayStr);
                  const times = getReminderTimes(med);
                  const startStr = getEffectiveStartDate(med);
                  const endStr = getEffectiveEndDate(med);
                  const prescriber =
                    med.doctorName ||
                    (med.doctorId ? assignedDoctorName || 'Care Team' : 'Prior Record');

                  return (
                    <tr key={med.id} className="align-top">
                      <td className="py-3 pr-3 font-semibold text-[#19324D]">{med.name}</td>
                      <td className="py-3 pr-3 text-[#475569] whitespace-nowrap">{med.dosage}</td>
                      <td className="py-3 pr-3 text-[#475569]">
                        <p>{formatFrequencyLabel(med.frequency, med.scheduleLabel)}</p>
                        <p className="font-mono text-[11px] text-[#334155] tabular-nums">
                          {times.map(formatDisplayTime).join(', ')}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-[#475569] whitespace-nowrap tabular-nums">
                        {formatDisplayDate(startStr)}
                      </td>
                      <td className="py-3 pr-3 text-[#475569] whitespace-nowrap tabular-nums">
                        {endStr ? formatDisplayDate(endStr) : 'Ongoing'}
                      </td>
                      <td className="py-3 pr-3 text-[#334155] whitespace-nowrap">{prescriber}</td>
                      <td className="py-3 pr-3 text-[#475569] max-w-[240px]">
                        {med.instructions || <span className="text-[#64748B]">—</span>}
                        {schedStatus === 'Discontinued' && med.discontinuedReason && (
                          <p className="text-[11px] text-[#991B1B] mt-1">
                            Discontinued: {med.discontinuedReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3">
                        <StatusTag
                          status={mapScheduleStatusToTag(schedStatus)}
                          label={schedStatus}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* E. Medication History + F. Medication Notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* E. Medication History */}
        <div className="xl:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#243B53]" />
              <div>
                <h3 className="font-display font-bold text-base text-[#243B53]">
                  Medication History
                </h3>
                <p className="text-xs text-[#64748B]">
                  Acknowledged, missed, and pending reminders along with past prescriptions and clinician updates.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-[#FAF9F6] border border-[#ECE8DF] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setHistorySectionTab('reminders')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  historySectionTab === 'reminders'
                    ? 'bg-[#DCEDE2] text-[#166534] font-semibold'
                    : 'text-[#64748B] hover:text-[#19324D]'
                }`}
              >
                Reminder History
              </button>
              <button
                type="button"
                onClick={() => setHistorySectionTab('schedules')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  historySectionTab === 'schedules'
                    ? 'bg-[#DCEDE2] text-[#166534] font-semibold'
                    : 'text-[#64748B] hover:text-[#19324D]'
                }`}
              >
                Past Schedules &amp; Updates
              </button>
            </div>
          </div>

          {historySectionTab === 'reminders' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${historyCounts.all})` },
                    { id: 'Acknowledged', label: `Acknowledged (${historyCounts.acknowledged})` },
                    { id: 'Missed', label: `Missed (${historyCounts.missed})` },
                    { id: 'Pending', label: `Pending (${historyCounts.pending})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setHistoryFilter(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      historyFilter === item.id
                        ? 'bg-[#C9DFF0] text-[#19324D] font-semibold'
                        : 'bg-[#FAF9F6] border border-[#ECE8DF] text-[#64748B] hover:text-[#19324D]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {visibleHistory.length === 0 ? (
                <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-5 text-center">
                  No reminder records match this filter.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto -mx-2 px-2">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#ECE8DF] text-[#334155]">
                          <th className="py-2 pr-3 font-semibold">Date</th>
                          <th className="py-2 pr-3 font-semibold">Time</th>
                          <th className="py-2 pr-3 font-semibold">Medicine</th>
                          <th className="py-2 pr-3 font-semibold">Status</th>
                          <th className="py-2 font-semibold">Confirmed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0ECE3]">
                        {visibleHistory.map((item) => (
                          <tr key={item.key}>
                            <td className="py-2 pr-3 text-[#475569] tabular-nums whitespace-nowrap">
                              {formatDisplayDate(item.date)}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[#334155] tabular-nums whitespace-nowrap">
                              {formatDisplayTime(item.time)}
                            </td>
                            <td className="py-2 pr-3">
                              <span className="font-semibold text-[#19324D]">
                                {item.medicationName}
                              </span>{' '}
                              <span className="text-[#64748B]">· {item.dosage}</span>
                            </td>
                            <td className="py-2 pr-3">
                              <ReminderStatusBadge status={item.status} isDueNow={item.isDueNow} />
                            </td>
                            <td className="py-2 text-[#64748B] tabular-nums whitespace-nowrap">
                              {item.acknowledgedAt ? formatTimestamp(item.acknowledgedAt) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredHistory.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((prev) => !prev)}
                      className="text-xs font-semibold text-[#166534] hover:underline cursor-pointer"
                    >
                      {showAllHistory
                        ? 'Show fewer'
                        : `Show all ${filteredHistory.length} records`}
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#334155]">
                  Previous &amp; Discontinued Schedules ({pastSchedules.length})
                </h4>
                {pastSchedules.length === 0 ? (
                  <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] px-3.5 py-3">
                    No paused, completed, or discontinued prescriptions.
                  </p>
                ) : (
                  pastSchedules.map((med) => {
                    const st = getScheduleStatus(med, todayStr);
                    return (
                      <div
                        key={med.id}
                        className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs font-semibold text-[#19324D]">
                            {med.name}{' '}
                            <span className="font-normal text-[#475569]">· {med.dosage}</span>
                          </p>
                          <p className="text-[11px] text-[#64748B] tabular-nums">
                            {formatDisplayDate(getEffectiveStartDate(med))} —{' '}
                            {getEffectiveEndDate(med)
                              ? formatDisplayDate(getEffectiveEndDate(med))
                              : 'Ongoing'}
                            {med.discontinuedAt
                              ? ` · Discontinued ${formatTimestamp(med.discontinuedAt)}`
                              : ''}
                          </p>
                          {med.discontinuedReason && (
                            <p className="text-[11px] text-[#991B1B]">
                              Reason: {med.discontinuedReason}
                            </p>
                          )}
                        </div>
                        <StatusTag status={mapScheduleStatusToTag(st)} label={st} />
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#F0ECE3]">
                <h4 className="text-xs font-semibold text-[#334155]">
                  Recent Prescription Changes ({historyEvents.length})
                </h4>
                {historyEvents.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No recorded prescription updates yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {historyEvents.slice(0, 20).map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] px-3 py-2 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#19324D]">
                            {formatHistoryActionLabel(ev.action)} ·{' '}
                            {ev.medicationName ?? `Prescription #${ev.medicationId}`}
                          </span>
                          <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                            {formatTimestamp(ev.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569]">{ev.details}</p>
                        <p className="text-[10px] text-[#64748B]">By {ev.actorName}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* F. Medication Notifications */}
        <div className="xl:col-span-5 rounded-[20px] bg-white border border-[#E8E4DC] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#166534]" />
                <h3 className="font-display font-bold text-base text-[#243B53]">
                  Medication Notifications
                </h3>
                {unreadMedicationNotifications.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#F6E5AE] text-[#92400E] text-[11px] font-mono font-bold tabular-nums">
                    {unreadMedicationNotifications.length} unread
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Alerts for new prescriptions, dosage or timing updates, discontinuations, and due reminders.
              </p>
            </div>
            {unreadMedicationNotifications.length > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllMedNotificationsRead()}
                className="text-xs font-semibold text-[#166534] hover:underline cursor-pointer shrink-0"
              >
                Mark all read
              </button>
            )}
          </div>

          {medicationNotifications.length === 0 ? (
            <div className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] p-6 text-center text-xs text-[#64748B]">
              No medication notifications yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {medicationNotifications.slice(0, 20).map((notif) => {
                const isWarning = notif.severity === 'warning' || notif.severity === 'critical';
                return (
                  <div
                    key={notif.id}
                    className={`rounded-xl border p-3 space-y-1 transition-colors ${
                      notif.isRead
                        ? 'bg-[#FAF9F6] border-[#ECE8DF]'
                        : isWarning
                          ? 'bg-[#F5D5C5]/35 border-[#EBC3AF]'
                          : 'bg-[#DCEDE2]/35 border-[#C5DEC9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs font-semibold ${
                          isWarning && !notif.isRead ? 'text-[#92400E]' : 'text-[#19324D]'
                        }`}
                      >
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                        {formatTimestamp(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] leading-relaxed">{notif.message}</p>
                    {!notif.isRead && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => void onMarkNotificationRead(notif.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#166534] hover:underline cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Mark read</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
