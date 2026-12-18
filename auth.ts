import { eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.ts';
import { doctors, patients, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';

export interface AuthenticatedDbUser {
  id: number;
  uid: string;
  email: string;
  role: 'patient' | 'doctor' | 'admin';
  fullName: string;
  phoneNumber: string | null;
  status: string;
  patientId?: number | null;
  doctorId?: number | null;
  doctorApprovalStatus?: string | null;
}

export interface AuthRequest extends Request {
  dbUser?: AuthenticatedDbUser;
  firebaseToken?: {
    uid: string;
    email?: string;
    name?: string;
  };
}

export async function resolveUserFromToken(token: string): Promise<{
  dbUser?: AuthenticatedDbUser;
  firebaseToken?: { uid: string; email?: string; name?: string };
} | null> {
  // 1. Check server-signed session token (email/password or admin sessions)
  const session = verifySessionToken(token);
  if (session) {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);
    const user = rows[0];
    if (!user) return null;

    let patientId: number | null = null;
    let doctorId: number | null = null;
    let doctorApprovalStatus: string | null = null;

    if (user.role === 'patient') {
      const pRows = await db
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.userId, user.id))
        .limit(1);
      patientId = pRows[0]?.id ?? null;
    } else if (user.role === 'doctor') {
      const dRows = await db
        .select({ id: doctors.id, approvalStatus: doctors.approvalStatus })
        .from(doctors)
        .where(eq(doctors.userId, user.id))
        .limit(1);
      doctorId = dRows[0]?.id ?? null;
      doctorApprovalStatus = dRows[0]?.approvalStatus ?? null;
    }

    return {
      dbUser: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        role: user.role as 'patient' | 'doctor' | 'admin',
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        status: user.status,
        patientId,
        doctorId,
        doctorApprovalStatus,
      },
    };
  }

  // 2. Otherwise verify Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    let user = rows[0];
    if (!user && decoded.email) {
      const byEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, decoded.email.toLowerCase()))
        .limit(1);
      user = byEmail[0];
    }

    if (!user) {
      return {
        firebaseToken: {
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
        },
      };
    }

    let patientId: number | null = null;
    let doctorId: number | null = null;
    let doctorApprovalStatus: string | null = null;

    if (user.role === 'patient') {
      const pRows = await db
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.userId, user.id))
        .limit(1);
      patientId = pRows[0]?.id ?? null;
    } else if (user.role === 'doctor') {
      const dRows = await db
        .select({ id: doctors.id, approvalStatus: doctors.approvalStatus })
        .from(doctors)
        .where(eq(doctors.userId, user.id))
        .limit(1);
      doctorId = dRows[0]?.id ?? null;
      doctorApprovalStatus = dRows[0]?.approvalStatus ?? null;
    }

    return {
      firebaseToken: {
        uid: decoded.uid,
        email: decoded.email,
        name: decoded.name,
      },
      dbUser: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        role: user.role as 'patient' | 'doctor' | 'admin',
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        status: user.status,
        patientId,
        doctorId,
        doctorApprovalStatus,
      },
    };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  try {
    const resolved = await resolveUserFromToken(token);
    if (!resolved || !resolved.dbUser) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
      return;
    }
    if (resolved.dbUser.status === 'deactivated') {
      res.status(403).json({ error: 'Account deactivated. Contact your system administrator.' });
      return;
    }
    if (resolved.dbUser.status === 'rejected') {
      res.status(403).json({ error: 'Account registration was declined.' });
      return;
    }
    req.dbUser = resolved.dbUser;
    req.firebaseToken = resolved.firebaseToken;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Unauthorized: Session verification failed.' });
  }
};

export const requireFirebaseTokenOnly = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Firebase token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseToken = {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid Firebase token.' });
  }
};

export function requireRole(...allowedRoles: Array<'patient' | 'doctor' | 'admin'>) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient role permissions.' });
      return;
    }
    if (
      req.dbUser.role === 'doctor' &&
      req.dbUser.doctorApprovalStatus !== 'approved'
    ) {
      res.status(403).json({
        error: 'Doctor account is awaiting administrator approval before accessing clinical records.',
        approvalStatus: req.dbUser.doctorApprovalStatus ?? 'pending',
      });
      return;
    }
    next();
  };
}
