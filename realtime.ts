import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { resolveUserFromToken, type AuthenticatedDbUser } from '../middleware/auth.ts';

interface ConnectedClient {
  ws: WebSocket;
  user: AuthenticatedDbUser;
}

declare global {
  var _pulseCareWsClients: Set<ConnectedClient> | undefined;
  var _pulseCareWss: WebSocketServer | undefined;
}

function getClients(): Set<ConnectedClient> {
  if (!global._pulseCareWsClients) {
    global._pulseCareWsClients = new Set<ConnectedClient>();
  }
  return global._pulseCareWsClients;
}

export function attachRealtimeServer(server: HttpServer): void {
  if (global._pulseCareWss) return;

  const wss = new WebSocketServer({ server, path: '/ws' });
  global._pulseCareWss = wss;

  wss.on('connection', async (ws, req) => {
    try {
      const url = new URL(req.url ?? '/ws', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(4001, 'Missing authentication token');
        return;
      }

      const resolved = await resolveUserFromToken(token);
      if (!resolved?.dbUser || resolved.dbUser.status === 'deactivated') {
        ws.close(4003, 'Unauthorized');
        return;
      }

      const client: ConnectedClient = {
        ws,
        user: resolved.dbUser,
      };
      const clients = getClients();
      clients.add(client);

      ws.send(
        JSON.stringify({
          type: 'connection:ready',
          payload: {
            userId: client.user.id,
            role: client.user.role,
          },
        }),
      );

      ws.on('close', () => {
        clients.delete(client);
      });

      ws.on('error', () => {
        clients.delete(client);
      });
    } catch {
      ws.close(4000, 'Connection error');
    }
  });
}

export function emitToUser(userId: number, type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload });
  for (const client of getClients()) {
    if (client.user.id === userId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  }
}

export function emitToAdmins(type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload });
  for (const client of getClients()) {
    if (client.user.role === 'admin' && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  }
}

export function emitToDoctor(doctorId: number, type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload });
  for (const client of getClients()) {
    if (
      client.user.role === 'doctor' &&
      client.user.doctorId === doctorId &&
      client.user.doctorApprovalStatus === 'approved' &&
      client.ws.readyState === WebSocket.OPEN
    ) {
      client.ws.send(message);
    }
  }
}

export function emitToPatient(patientId: number, type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload });
  for (const client of getClients()) {
    if (
      client.user.role === 'patient' &&
      client.user.patientId === patientId &&
      client.ws.readyState === WebSocket.OPEN
    ) {
      client.ws.send(message);
    }
  }
}
