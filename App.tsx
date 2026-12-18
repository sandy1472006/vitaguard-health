import { Loader2 } from 'lucide-react';
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LandingPage from './pages/LandingPage';
import PortalSelectorPage from './pages/PortalSelectorPage';
import ResearchDashboard from './pages/ResearchDashboard';
import AdminAuthPage from './pages/auth/AdminAuthPage';
import { DoctorLoginPage, DoctorRegisterPage } from './pages/auth/DoctorAuthPages';
import { PatientLoginPage, PatientRegisterPage } from './pages/auth/PatientAuthPages';
import AdminDashboard from './pages/dashboards/AdminDashboard';
import DoctorDashboard from './pages/dashboards/DoctorDashboard';
import PatientDashboard from './pages/dashboards/PatientDashboard';

function ProtectedRoute({
  allowedRole,
  loginPath,
  children,
}: {
  allowedRole: 'patient' | 'doctor' | 'admin';
  loginPath: string;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center gap-2 text-sm text-[#6C757D]">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Verifying session…</span>
      </div>
    );
  }

  if (!user || user.role !== allowedRole) {
    return <Navigate to={loginPath} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/portals" element={<PortalSelectorPage />} />
          <Route path="/research" element={<ResearchDashboard />} />

          {/* Patient Portal */}
          <Route path="/patient/login" element={<PatientLoginPage />} />
          <Route path="/patient/register" element={<PatientRegisterPage />} />
          <Route
            path="/patient/dashboard"
            element={
              <ProtectedRoute allowedRole="patient" loginPath="/patient/login">
                <PatientDashboard />
              </ProtectedRoute>
            }
          />

          {/* Doctor Portal */}
          <Route path="/doctor/login" element={<DoctorLoginPage />} />
          <Route path="/doctor/register" element={<DoctorRegisterPage />} />
          <Route
            path="/doctor/dashboard"
            element={
              <ProtectedRoute allowedRole="doctor" loginPath="/doctor/login">
                <DoctorDashboard />
              </ProtectedRoute>
            }
          />

          {/* Admin Portal */}
          <Route path="/admin/login" element={<AdminAuthPage />} />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
