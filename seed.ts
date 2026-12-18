import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  doctorNotes,
  doctorPatientAssignments,
  doctors,
  environmentalExposures,
  healthReadings,
  medications,
  patients,
  symptomCheckins,
  users,
  wearableDevices,
} from '../db/schema.ts';
import { hashPassword } from '../lib/security.ts';
import { ensureDefaultThresholds, processAndStoreReading } from './alertEngine.ts';
import { ensurePatientBaselines } from './baselineEngine.ts';

export async function seedHackathonDemoData(actorUserId?: number) {
  await ensureDefaultThresholds();

  const existingDocUser = await db
    .select()
    .from(users)
    .where(eq(users.email, 'dr.meera.sharma@pulsecare.demo'))
    .limit(1);

  let doctorId: number;
  if (existingDocUser[0]) {
    const dRows = await db
      .select()
      .from(doctors)
      .where(eq(doctors.userId, existingDocUser[0].id))
      .limit(1);
    doctorId = dRows[0].id;
  } else {
    const [docUser] = await db
      .insert(users)
      .values({
        uid: 'demo:doctor:meera',
        email: 'dr.meera.sharma@pulsecare.demo',
        passwordHash: hashPassword('PulseCareDemo#2026'),
        role: 'doctor',
        fullName: 'Dr. Meera Sharma',
        phoneNumber: '+91 98201 44120',
        status: 'active',
      })
      .returning();

    const [doc] = await db
      .insert(doctors)
      .values({
        userId: docUser.id,
        specialization: 'Cardiopulmonary & Remote Telemetry',
        medicalRegNumber: 'MCI-2026-84192',
        hospitalClinic: 'VitaGuard Connected Care Clinic',
        approvalStatus: 'approved',
        approvedAt: new Date(),
      })
      .returning();
    doctorId = doc.id;
  }

  const demoPatients = [
    {
      uid: 'demo:patient:aarav',
      email: 'aarav.patel@pulsecare.demo',
      fullName: 'Aarav Patel',
      phoneNumber: '+91 98112 30981',
      age: 42,
      gender: 'Male',
      emergencyContact: 'Priya Patel (+91 98112 30982)',
      medicalHistory: 'Mild hypertension monitored via dual-anchor home wrist telemetry.',
      deviceIdentifier: 'VG-ESP32-SIM-101',
      deviceName: 'VitaGuard Band Pro (Demo ESP32/PPG)',
      loraNodeId: 'LORA-NODE-101',
      baseline: { hr: 74, spo2: 98.1, rr: 16, temp: 36.7, sys: 122, dia: 78, steps: 5420 },
      meds: [
        {
          name: 'Amlodipine',
          dosage: '5 mg',
          scheduleLabel: 'Once Daily Morning',
          reminderTime: '08:00',
          instructions: 'Take with water after breakfast.',
        },
      ],
      env: { pm25: 24.5, pm10: 41.0, mq9Ppm: 8.2 },
    },
    {
      uid: 'demo:patient:ananya',
      email: 'ananya.rao@pulsecare.demo',
      fullName: 'Ananya Rao',
      phoneNumber: '+91 99004 11209',
      age: 34,
      gender: 'Female',
      emergencyContact: 'Vikram Rao (+91 99004 11210)',
      medicalHistory: 'Post-viral respiratory recovery; circadian HR, RR, and SpO2 tracking.',
      deviceIdentifier: 'VG-ESP32-SIM-102',
      deviceName: 'VitaGuard Band Pro (Demo ESP32/PPG)',
      loraNodeId: 'LORA-NODE-102',
      baseline: { hr: 82, spo2: 96.4, rr: 18, temp: 37.0, sys: 114, dia: 74, steps: 3180 },
      meds: [
        {
          name: 'Budesonide Inhaler',
          dosage: '200 mcg',
          scheduleLabel: 'Twice Daily',
          reminderTime: '08:30',
          instructions: 'Rinse mouth after inhalation; self-log acknowledgement.',
        },
      ],
      env: { pm25: 42.0, pm10: 68.5, mq9Ppm: 14.5 },
    },
    {
      uid: 'demo:patient:rohan',
      email: 'rohan.verma@pulsecare.demo',
      fullName: 'Rohan Verma',
      phoneNumber: '+91 97450 88211',
      age: 58,
      gender: 'Male',
      emergencyContact: 'Kavita Verma (+91 97450 88212)',
      medicalHistory: 'Type 2 diabetes, nocturnal SpO2 observation, and air-quality sensitivity.',
      deviceIdentifier: 'ESP32-MAX30102-DEMO-103',
      deviceName: 'ESP32 Biometric + LoRa Node (Demo)',
      loraNodeId: 'LORA-NODE-103',
      baseline: { hr: 96, spo2: 92.8, rr: 22, temp: 37.8, sys: 142, dia: 90, steps: 1920 },
      meds: [
        {
          name: 'Metformin',
          dosage: '500 mg',
          scheduleLabel: 'With Evening Meal',
          reminderTime: '20:00',
          instructions: 'Monitor hydration and evening SpO2.',
        },
      ],
      env: { pm25: 76.4, pm10: 112.0, mq9Ppm: 31.2 },
    },
  ];

  const createdPatients: Array<{ patientId: number; email: string }> = [];

  for (const dp of demoPatients) {
    const existingU = await db
      .select()
      .from(users)
      .where(eq(users.email, dp.email))
      .limit(1);

    if (existingU[0]) {
      const pRows = await db
        .select()
        .from(patients)
        .where(eq(patients.userId, existingU[0].id))
        .limit(1);
      if (pRows[0]) {
        const pid = pRows[0].id;
        await ensurePatientBaselines(pid, {
          heart_rate: dp.baseline.hr,
          spo2: dp.baseline.spo2,
          respiratory_rate: dp.baseline.rr,
          skin_temperature: Number((dp.baseline.temp - 0.5).toFixed(1)),
          systolic_bp: dp.baseline.sys,
        });
        const existingMeds = await db
          .select({ id: medications.id })
          .from(medications)
          .where(eq(medications.patientId, pid))
          .limit(1);
        if (existingMeds.length === 0) {
          for (const med of dp.meds) {
            await db.insert(medications).values({
              patientId: pid,
              doctorId,
              ...med,
            });
          }
        }
        const existingEnv = await db
          .select({ id: environmentalExposures.id })
          .from(environmentalExposures)
          .where(eq(environmentalExposures.patientId, pid))
          .limit(1);
        if (existingEnv.length === 0) {
          await db.insert(environmentalExposures).values({
            patientId: pid,
            pm25: dp.env.pm25,
            pm10: dp.env.pm10,
            mq9Ppm: dp.env.mq9Ppm,
            sensorStatus: 'simulated_mq9_pm',
            dataQuality: 'GOOD',
            isSimulated: true,
            notes: 'Initial VitaGuard environmental exposure snapshot',
          });
        }
        createdPatients.push({ patientId: pid, email: dp.email });
      }
      continue;
    }

    const [u] = await db
      .insert(users)
      .values({
        uid: dp.uid,
        email: dp.email,
        passwordHash: hashPassword('PulseCareDemo#2026'),
        role: 'patient',
        fullName: dp.fullName,
        phoneNumber: dp.phoneNumber,
        status: 'active',
      })
      .returning();

    const [p] = await db
      .insert(patients)
      .values({
        userId: u.id,
        age: dp.age,
        gender: dp.gender,
        emergencyContact: dp.emergencyContact,
        medicalHistory: dp.medicalHistory,
        healthStatus: 'normal',
      })
      .returning();

    await db.insert(doctorPatientAssignments).values({
      doctorId,
      patientId: p.id,
      assignedBy: actorUserId ?? null,
      isActive: true,
    });

    const [dev] = await db
      .insert(wearableDevices)
      .values({
        deviceIdentifier: dp.deviceIdentifier,
        deviceName: dp.deviceName,
        hardwareType: dp.deviceIdentifier.startsWith('ESP32') ? 'esp32_ppg_imu_lora' : 'simulated',
        patientId: p.id,
        connectionStatus: 'disconnected',
        operatingMode: 'simulation',
        isSimulated: true,
        batteryLevel: 94,
        firmwareVersion: '2.2.0-vg',
        hasPpg: true,
        hasImu: true,
        hasHaptic: true,
        hasSosButton: true,
        loraNodeId: dp.loraNodeId,
        lastSyncAt: new Date(),
      })
      .returning();

    await ensurePatientBaselines(p.id, {
      heart_rate: Math.min(82, dp.baseline.hr),
      spo2: Math.max(96.5, dp.baseline.spo2),
      respiratory_rate: Math.min(18, dp.baseline.rr),
      skin_temperature: 36.1,
      systolic_bp: Math.min(126, dp.baseline.sys),
    });

    for (const med of dp.meds) {
      await db.insert(medications).values({
        patientId: p.id,
        doctorId,
        ...med,
      });
    }

    await db.insert(environmentalExposures).values({
      patientId: p.id,
      pm25: dp.env.pm25,
      pm10: dp.env.pm10,
      mq9Ppm: dp.env.mq9Ppm,
      sensorStatus: 'simulated_mq9_pm',
      dataQuality: 'GOOD',
      isSimulated: true,
      correlatedVitalNote:
        dp.env.pm25 > 55
          ? 'Elevated particulate exposure logged alongside respiratory telemetry (contextual correlation only).'
          : 'Ambient air quality within moderate reference bounds.',
      notes: 'Seeded environmental node snapshot',
    });

    await db.insert(symptomCheckins).values({
      patientId: p.id,
      symptoms: JSON.stringify(dp.baseline.spo2 < 95 ? ['Mild breathlessness', 'Fatigue'] : ['Feeling well']),
      severity: dp.baseline.spo2 < 95 ? 'moderate' : 'mild',
      notes: 'Initial patient check-in during onboarding.',
    });

    // Insert 8 historical demo readings over the past 24h
    const now = Date.now();
    for (let i = 7; i >= 1; i--) {
      const recordedAt = new Date(now - i * 3 * 60 * 60 * 1000);
      const jitterHr = Math.round((Math.random() - 0.5) * 6);
      const jitterTemp = Number(((Math.random() - 0.5) * 0.3).toFixed(1));
      const sleepCtx = i % 3 === 0 ? 'sleep_rest' : 'awake_rest';
      await db.insert(healthReadings).values({
        patientId: p.id,
        deviceId: dev.id,
        heartRate: Math.min(84, dp.baseline.hr) + jitterHr - (sleepCtx === 'sleep_rest' ? 8 : 0),
        spo2: Number(Math.min(99.5, Math.max(96.0, dp.baseline.spo2) + (Math.random() - 0.4) * 0.8).toFixed(1)),
        bodyTemperature: Number((36.6 + jitterTemp).toFixed(1)),
        skinTemperature: Number((36.1 + jitterTemp).toFixed(1)),
        respiratoryRate: sleepCtx === 'sleep_rest' ? 14 : 16,
        systolicBp: Math.min(126, dp.baseline.sys) + Math.round((Math.random() - 0.5) * 6),
        diastolicBp: Math.min(82, dp.baseline.dia) + Math.round((Math.random() - 0.5) * 4),
        steps: Math.max(200, dp.baseline.steps - i * 450),
        activityLevel: sleepCtx === 'sleep_rest' ? 'resting' : 'light',
        sleepContext: sleepCtx,
        contextTag: `${sleepCtx}:simulated`,
        signalQualityScore: 0.96,
        madScore: 1.4,
        dataStatus: 'GOOD',
        sensorSource: 'simulated',
        news2Score: 0,
        isSimulated: true,
        overallStatus: 'normal',
        recordedAt,
      });
    }

    // Run final reading through the 7-stage clinical pipeline
    await processAndStoreReading({
      patientId: p.id,
      deviceId: dev.id,
      heartRate: dp.baseline.hr,
      spo2: dp.baseline.spo2,
      bodyTemperature: dp.baseline.temp,
      skinTemperature: Number((dp.baseline.temp - 0.5).toFixed(1)),
      respiratoryRate: dp.baseline.rr,
      systolicBp: dp.baseline.sys,
      diastolicBp: dp.baseline.dia,
      steps: dp.baseline.steps,
      activityLevel: 'resting',
      sleepContext: 'awake_rest',
      sensorSource: 'simulated',
      environmentalPm25: dp.env.pm25,
      environmentalMq9Ppm: dp.env.mq9Ppm,
      isSimulated: true,
    });

    await db.insert(doctorNotes).values({
      patientId: p.id,
      doctorId,
      note: 'Dual-anchor resting baselines calibrated. Continue daily wear and review recovery timeline.',
      followUpAction: 'Review awake_rest vs sleep_rest baseline trends on next check-in.',
    });

    createdPatients.push({ patientId: p.id, email: dp.email });
  }

  await db.insert(activityLogs).values({
    actorUserId: actorUserId ?? null,
    actorRole: 'admin',
    action: 'demo_environment_seeded',
    targetType: 'system',
    targetId: 'demo',
    details: 'Initialized VitaGuard Health demo clinician, 3 patients, dual-anchor baselines, meds, and environmental nodes.',
  });

  return {
    doctorEmail: 'dr.meera.sharma@pulsecare.demo',
    patientEmails: createdPatients.map((c) => c.email),
  };
}
