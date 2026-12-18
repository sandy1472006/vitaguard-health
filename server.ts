import http from 'node:http';
import path from 'node:path';
import * as dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import adminRoutes from './src/routes/admin.ts';
import authRoutes from './src/routes/auth.ts';
import doctorRoutes from './src/routes/doctor.ts';
import patientRoutes from './src/routes/patient.ts';
import researchRoutes from './src/routes/research.ts';
import wearableRoutes from './src/routes/wearables.ts';
import { startMedicationReminderScheduler } from './src/services/medicationReminderService.ts';
import { attachRealtimeServer } from './src/services/realtime.ts';

dotenv.config();

async function bootstrap() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'PulseCare' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/patient', patientRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/wearables', wearableRoutes);
  app.use('/api/research', researchRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const server = http.createServer(app);
  attachRealtimeServer(server);
  startMedicationReminderScheduler();

  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`PulseCare server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start PulseCare server:', err);
  process.exit(1);
});
