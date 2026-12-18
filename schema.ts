import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    role: text('role').notNull(), // 'patient' | 'doctor' | 'admin'
    fullName: text('full_name').notNull(),
    phoneNumber: text('phone_number'),
    status: text('status').notNull().default('active'), // 'active' | 'pending' | 'deactivated' | 'rejected'
    permissions: text('permissions'), // JSON string of granular permission flags managed by Admin
    resetTokenHash: text('reset_token_hash'),
    resetTokenExpiresAt: timestamp('reset_token_expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_role_idx').on(table.role),
    index('users_status_idx').on(table.status),
  ],
);

export const patients = pgTable(
  'patients',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    age: integer('age'),
    gender: text('gender'),
    emergencyContact: text('emergency_contact'),
    medicalHistory: text('medical_history'),
    healthStatus: text('health_status').notNull().default('normal'), // 'normal' | 'attention' | 'critical'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('patients_health_status_idx').on(table.healthStatus)],
);

export const doctors = pgTable(
  'doctors',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    specialization: text('specialization').notNull(),
    medicalRegNumber: text('medical_reg_number').notNull(),
    hospitalClinic: text('hospital_clinic').notNull(),
    approvalStatus: text('approval_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    approvedBy: integer('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('doctors_approval_status_idx').on(table.approvalStatus)],
);

export const doctorPatientAssignments = pgTable(
  'doctor_patient_assignments',
  {
    id: serial('id').primaryKey(),
    doctorId: integer('doctor_id')
      .references(() => doctors.id, { onDelete: 'cascade' })
      .notNull(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    assignedBy: integer('assigned_by').references(() => users.id),
    isActive: boolean('is_active').notNull().default(true),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [
    index('assignments_doctor_idx').on(table.doctorId),
    index('assignments_patient_idx').on(table.patientId),
  ],
);

export const wearableDevices = pgTable(
  'wearable_devices',
  {
    id: serial('id').primaryKey(),
    deviceIdentifier: text('device_identifier').notNull().unique(),
    deviceName: text('device_name').notNull(),
    hardwareType: text('hardware_type').notNull().default('simulated'), // 'simulated' | 'esp32_max30102' | 'esp32_ppg_imu_lora' | 'smartwatch_api'
    patientId: integer('patient_id').references(() => patients.id, {
      onDelete: 'set null',
    }),
    connectionStatus: text('connection_status').notNull().default('disconnected'), // 'connected' | 'disconnected' | 'simulating'
    operatingMode: text('operating_mode').notNull().default('simulation'), // 'simulation' | 'hardware' | 'disconnected'
    isSimulated: boolean('is_simulated').notNull().default(true),
    batteryLevel: integer('battery_level').notNull().default(94),
    firmwareVersion: text('firmware_version').notNull().default('2.2.0-vg'),
    hasPpg: boolean('has_ppg').notNull().default(true),
    hasImu: boolean('has_imu').notNull().default(true),
    hasHaptic: boolean('has_haptic').notNull().default(true),
    hasSosButton: boolean('has_sos_button').notNull().default(true),
    loraNodeId: text('lora_node_id'),
    lastHapticAt: timestamp('last_haptic_at'),
    lastSosAt: timestamp('last_sos_at'),
    apiKeyHash: text('api_key_hash'),
    lastSyncAt: timestamp('last_sync_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('devices_patient_idx').on(table.patientId)],
);

export const healthReadings = pgTable(
  'health_readings',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    deviceId: integer('device_id').references(() => wearableDevices.id, {
      onDelete: 'set null',
    }),
    heartRate: integer('heart_rate').notNull(),
    spo2: real('spo2').notNull(),
    bodyTemperature: real('body_temperature').notNull(),
    skinTemperature: real('skin_temperature'),
    respiratoryRate: real('respiratory_rate'),
    systolicBp: integer('systolic_bp').notNull(),
    diastolicBp: integer('diastolic_bp').notNull(),
    steps: integer('steps').notNull().default(0),
    activityLevel: text('activity_level').notNull().default('moderate'), // 'resting' | 'light' | 'moderate' | 'active'
    sleepContext: text('sleep_context').notNull().default('awake_rest'), // 'awake_rest' | 'sleep_rest' | 'active'
    contextTag: text('context_tag').notNull().default('awake_rest'),
    signalQualityScore: real('signal_quality_score').notNull().default(1.0),
    madScore: real('mad_score').notNull().default(0),
    dataStatus: text('data_status').notNull().default('GOOD'), // 'GOOD' | 'NOISY' | 'MISSING' | 'STALE'
    sensorSource: text('sensor_source').notNull().default('simulated'), // 'simulated' | 'esp32_ppg_imu' | 'dataset_replay' | 'manual_recheck'
    clientObservationId: text('client_observation_id'),
    news2Score: integer('news2_score').notNull().default(0),
    temporalSlopeHr: real('temporal_slope_hr').notNull().default(0),
    temporalSlopeRr: real('temporal_slope_rr').notNull().default(0),
    environmentalPm25: real('environmental_pm25'),
    environmentalMq9Ppm: real('environmental_mq9_ppm'),
    isOfflineQueued: boolean('is_offline_queued').notNull().default(false),
    syncedAt: timestamp('synced_at'),
    isSimulated: boolean('is_simulated').notNull().default(false),
    overallStatus: text('overall_status').notNull().default('normal'), // 'normal' | 'warning' | 'critical'
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('readings_patient_recorded_idx').on(table.patientId, table.recordedAt),
    uniqueIndex('readings_patient_client_obs_uidx').on(table.patientId, table.clientObservationId),
  ],
);

export const healthAlerts = pgTable(
  'health_alerts',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    doctorId: integer('doctor_id').references(() => doctors.id, {
      onDelete: 'set null',
    }),
    readingId: integer('reading_id').references(() => healthReadings.id, {
      onDelete: 'set null',
    }),
    parameterName: text('parameter_name').notNull(),
    recordedValue: text('recorded_value').notNull(),
    thresholdNote: text('threshold_note').notNull(),
    severity: text('severity').notNull(), // 'warning' | 'critical'
    alertCategory: text('alert_category').notNull().default('MONITOR_WATCH'), // 'MONITOR_WATCH' | 'RECHECK' | 'CLINICAL_REVIEW' | 'SOS_URGENT'
    status: text('status').notNull().default('open'), // 'open' | 'reviewed' | 'resolved'
    acknowledgementStatus: text('acknowledgement_status').notNull().default('unacknowledged'), // 'unacknowledged' | 'acknowledged' | 'under_review' | 'recheck_requested' | 'resolved'
    acknowledgedBy: integer('acknowledged_by').references(() => users.id),
    acknowledgedAt: timestamp('acknowledged_at'),
    trustedBaselineSnapshot: text('trusted_baseline_snapshot'),
    adaptiveBaselineSnapshot: text('adaptive_baseline_snapshot'),
    trendSummary: text('trend_summary'),
    contextSnapshot: text('context_snapshot'),
    dataQuality: text('data_quality').notNull().default('GOOD'),
    evidenceJson: text('evidence_json'),
    suggestedAction: text('suggested_action'),
    doctorRemarks: text('doctor_remarks'),
    reviewedAt: timestamp('reviewed_at'),
    isSimulated: boolean('is_simulated').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('alerts_patient_idx').on(table.patientId),
    index('alerts_doctor_idx').on(table.doctorId),
    index('alerts_status_idx').on(table.status),
    index('alerts_category_idx').on(table.alertCategory),
  ],
);

export const patientBaselines = pgTable(
  'patient_baselines',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    anchorType: text('anchor_type').notNull(), // 'awake_rest' | 'sleep_rest'
    parameterName: text('parameter_name').notNull(), // 'heart_rate' | 'spo2' | 'respiratory_rate' | 'skin_temperature' | 'systolic_bp'
    trustedMean: real('trusted_mean').notNull(),
    adaptiveMean: real('adaptive_mean').notNull(),
    baselineMad: real('baseline_mad').notNull().default(2.0),
    ewmaValue: real('ewma_value').notNull(),
    ewmaAlpha: real('ewma_alpha').notNull().default(0.12),
    cusumPos: real('cusum_pos').notNull().default(0),
    cusumNeg: real('cusum_neg').notNull().default(0),
    cusumThreshold: real('cusum_threshold').notNull().default(12),
    maxAdaptiveDrift: real('max_adaptive_drift').notNull().default(8),
    isFrozen: boolean('is_frozen').notNull().default(false),
    driftDetected: boolean('drift_detected').notNull().default(false),
    recoveryStatus: text('recovery_status').notNull().default('stable'), // 'stable' | 'frozen' | 'recovering' | 'reopened'
    checkpointMean: real('checkpoint_mean').notNull(),
    checkpointMad: real('checkpoint_mad').notNull().default(2.0),
    checkpointAt: timestamp('checkpoint_at').defaultNow().notNull(),
    frozenReason: text('frozen_reason'),
    frozenAt: timestamp('frozen_at'),
    reopenedAt: timestamp('reopened_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('patient_baseline_anchor_param_uidx').on(
      table.patientId,
      table.anchorType,
      table.parameterName,
    ),
  ],
);

export const baselineEvents = pgTable(
  'baseline_events',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    anchorType: text('anchor_type').notNull(),
    parameterName: text('parameter_name').notNull(),
    eventType: text('event_type').notNull(), // 'checkpoint' | 'freeze' | 'drift_alert' | 'rollback' | 'recovery' | 'reopened' | 'adaptive_update'
    previousTrustedMean: real('previous_trusted_mean'),
    newTrustedMean: real('new_trusted_mean'),
    previousAdaptiveMean: real('previous_adaptive_mean'),
    newAdaptiveMean: real('new_adaptive_mean'),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('baseline_events_patient_idx').on(table.patientId, table.createdAt)],
);

export const symptomCheckins = pgTable(
  'symptom_checkins',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    symptoms: text('symptoms').notNull(), // JSON array of selected symptom names
    severity: text('severity').notNull().default('mild'), // 'mild' | 'moderate' | 'severe'
    notes: text('notes'),
    clientEventId: text('client_event_id'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('symptom_checkins_patient_idx').on(table.patientId, table.recordedAt),
    uniqueIndex('symptom_client_event_uidx').on(table.patientId, table.clientEventId),
  ],
);

export const medications = pgTable(
  'medications',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    doctorId: integer('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    dosage: text('dosage').notNull(),
    scheduleLabel: text('schedule_label').notNull(), // e.g. "Daily Morning"
    frequency: text('frequency').notNull().default('daily'), // 'daily' | 'twice_daily' | 'three_times_daily' | 'alternate_days' | 'weekly' | 'as_needed'
    reminderTime: text('reminder_time').notNull(), // Primary HH:MM for backward compatibility
    reminderTimes: text('reminder_times'), // JSON array of HH:MM strings
    startDate: text('start_date'), // YYYY-MM-DD
    endDate: text('end_date'), // YYYY-MM-DD
    durationDays: integer('duration_days'), // Optional duration in days
    instructions: text('instructions'),
    status: text('status').notNull().default('active'), // 'active' | 'paused' | 'completed' | 'discontinued'
    isActive: boolean('is_active').notNull().default(true),
    discontinuedAt: timestamp('discontinued_at'),
    discontinuedReason: text('discontinued_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('medications_patient_idx').on(table.patientId)],
);

export const medicationLogs = pgTable(
  'medication_logs',
  {
    id: serial('id').primaryKey(),
    medicationId: integer('medication_id')
      .references(() => medications.id, { onDelete: 'cascade' })
      .notNull(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('acknowledged_self_reported'), // 'acknowledged_self_reported' | 'missed' | 'pending'
    scheduledFor: text('scheduled_for').notNull(),
    acknowledgedAt: timestamp('acknowledged_at'),
    notes: text('notes'),
    clientEventId: text('client_event_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('medication_logs_patient_idx').on(table.patientId, table.createdAt),
    uniqueIndex('medication_logs_client_event_uidx').on(table.patientId, table.clientEventId),
  ],
);

export const environmentalExposures = pgTable(
  'environmental_exposures',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    pm25: real('pm25').notNull(),
    pm10: real('pm10').notNull(),
    mq9Ppm: real('mq9_ppm').notNull(),
    sensorStatus: text('sensor_status').notNull().default('simulated_mq9_pm'), // 'simulated_mq9_pm' | 'hardware_mq9' | 'disconnected'
    dataQuality: text('data_quality').notNull().default('GOOD'),
    isSimulated: boolean('is_simulated').notNull().default(true),
    correlatedVitalNote: text('correlated_vital_note'),
    notes: text('notes'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('env_exposures_patient_idx').on(table.patientId, table.recordedAt)],
);

export const recheckRequests = pgTable(
  'recheck_requests',
  {
    id: serial('id').primaryKey(),
    alertId: integer('alert_id').references(() => healthAlerts.id, { onDelete: 'set null' }),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    doctorId: integer('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
    requestedReason: text('requested_reason').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'completed'
    responseReadingId: integer('response_reading_id').references(() => healthReadings.id, {
      onDelete: 'set null',
    }),
    patientNotes: text('patient_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('recheck_requests_patient_idx').on(table.patientId, table.status)],
);

export const sosEvents = pgTable(
  'sos_events',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    triggerSource: text('trigger_source').notNull().default('portal_button'), // 'portal_button' | 'wearable_sos_sim' | 'hardware_sos'
    status: text('status').notNull().default('active'), // 'active' | 'acknowledged' | 'resolved'
    acknowledgedBy: integer('acknowledged_by').references(() => users.id, { onDelete: 'set null' }),
    acknowledgedAt: timestamp('acknowledged_at'),
    notes: text('notes'),
    hapticAckSent: boolean('haptic_ack_sent').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('sos_events_patient_idx').on(table.patientId, table.createdAt)],
);

export const engineParameters = pgTable('engine_parameters', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  ewmaAlpha: real('ewma_alpha').notNull().default(0.12),
  maxDriftPercent: real('max_drift_percent').notNull().default(8.0),
  cusumK: real('cusum_k').notNull().default(0.5),
  cusumH: real('cusum_h').notNull().default(4.5),
  madNoiseThreshold: real('mad_noise_threshold').notNull().default(4.0),
  staleMinutes: integer('stale_minutes').notNull().default(15),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull(), // 'alert' | 'device' | 'assignment' | 'approval' | 'doctor_update' | 'system' | 'sos' | 'recheck' | 'medication'
    severity: text('severity').notNull().default('info'), // 'info' | 'warning' | 'critical'
    isRead: boolean('is_read').notNull().default(false),
    relatedAlertId: integer('related_alert_id'),
    dedupKey: text('dedup_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_read_idx').on(table.userId, table.isRead),
    uniqueIndex('notifications_user_dedup_uidx').on(table.userId, table.dedupKey),
  ],
);

export const doctorNotes = pgTable(
  'doctor_notes',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    doctorId: integer('doctor_id')
      .references(() => doctors.id, { onDelete: 'cascade' })
      .notNull(),
    note: text('note').notNull(),
    followUpAction: text('follow_up_action'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('doctor_notes_patient_idx').on(table.patientId)],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    details: text('details'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('activity_logs_created_idx').on(table.createdAt)],
);

export const healthThresholds = pgTable('health_thresholds', {
  id: serial('id').primaryKey(),
  parameterName: text('parameter_name').notNull().unique(),
  displayLabel: text('display_label').notNull(),
  unit: text('unit').notNull(),
  normalMin: real('normal_min').notNull(),
  normalMax: real('normal_max').notNull(),
  warningMin: real('warning_min'),
  warningMax: real('warning_max'),
  criticalMin: real('critical_min'),
  criticalMax: real('critical_max'),
  isDemoDefault: boolean('is_demo_default').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  patient: one(patients, {
    fields: [users.id],
    references: [patients.userId],
  }),
  doctor: one(doctors, {
    fields: [users.id],
    references: [doctors.userId],
  }),
  notifications: many(notifications),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  user: one(users, {
    fields: [patients.userId],
    references: [users.id],
  }),
  devices: many(wearableDevices),
  readings: many(healthReadings),
  alerts: many(healthAlerts),
  notes: many(doctorNotes),
  assignments: many(doctorPatientAssignments),
  baselines: many(patientBaselines),
  baselineEvents: many(baselineEvents),
  symptoms: many(symptomCheckins),
  medications: many(medications),
  medicationLogs: many(medicationLogs),
  environmentalExposures: many(environmentalExposures),
  recheckRequests: many(recheckRequests),
  sosEvents: many(sosEvents),
}));

export const doctorsRelations = relations(doctors, ({ one, many }) => ({
  user: one(users, {
    fields: [doctors.userId],
    references: [users.id],
  }),
  assignments: many(doctorPatientAssignments),
  alerts: many(healthAlerts),
  notes: many(doctorNotes),
}));
