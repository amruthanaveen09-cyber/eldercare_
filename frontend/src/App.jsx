import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { NotificationProvider } from './context/NotificationContext';
import { AlarmProvider } from './context/AlarmContext';
import { Loader } from './components/ui';
import AppLayout from './layouts/AppLayout';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ResidentsPage from './pages/ResidentsPage';
import ResidentProfilePage from './pages/ResidentProfilePage';
import MedicationsPage from './pages/MedicationsPage';
import DailySchedulePage from './pages/DailySchedulePage';
import ChecklistPage from './pages/ChecklistPage';
import AdministrationRecordsPage from './pages/AdministrationRecordsPage';
import EmergencyDoctorsPage from './pages/EmergencyDoctorsPage';
import MedicalReportsPage from './pages/MedicalReportsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader label="Verifying ElderCare session…" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader label="Loading ElderCare…" />
      </div>
    );
  }
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <NotificationProvider>
            <AlarmProvider>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/residents" element={<ResidentsPage />} />
                  <Route path="/residents/:id" element={<ResidentProfilePage />} />
                  <Route path="/medications" element={<MedicationsPage />} />
                  <Route path="/schedule" element={<DailySchedulePage />} />
                  <Route path="/checklist" element={<ChecklistPage />} />
                  <Route path="/records" element={<AdministrationRecordsPage />} />
                  <Route path="/emergency" element={<EmergencyDoctorsPage />} />
                  <Route path="/medical-reports" element={<MedicalReportsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AlarmProvider>
          </NotificationProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
