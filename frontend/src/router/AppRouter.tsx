import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

const LoginPage = lazy(() => import('@/pages/LoginPage').then((module) => ({ default: module.LoginPage })));
const MFAPage = lazy(() => import('@/pages/MFAPage').then((module) => ({ default: module.MFAPage })));
const ForgotPasswordPage = lazy(() =>
  import('@/pages/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('@/pages/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage }))
);
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const DocumentsPage = lazy(() => import('@/pages/DocumentsPage').then((module) => ({ default: module.DocumentsPage })));
const DocumentViewerPage = lazy(() =>
  import('@/pages/DocumentViewerPage').then((module) => ({ default: module.DocumentViewerPage }))
);
const UploadPage = lazy(() => import('@/pages/UploadPage').then((module) => ({ default: module.UploadPage })));
const WorkflowPage = lazy(() => import('@/pages/WorkflowPage').then((module) => ({ default: module.WorkflowPage })));
const AIToolsPage = lazy(() => import('@/pages/AIToolsPage').then((module) => ({ default: module.AIToolsPage })));
const AuditLogsPage = lazy(() => import('@/pages/AuditLogsPage').then((module) => ({ default: module.AuditLogsPage })));
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const UserManagementPage = lazy(() =>
  import('@/pages/UserManagementPage').then((module) => ({ default: module.UserManagementPage }))
);
const NotificationsPage = lazy(() =>
  import('@/pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage }))
);
const MessagesPage = lazy(() => import('@/pages/MessagesPage').then((module) => ({ default: module.MessagesPage })));
const ActivityPage = lazy(() => import('@/pages/ActivityPage').then((module) => ({ default: module.ActivityPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })));

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center p-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-5 py-4 text-sm text-slate-300 shadow-lg">
        Chargement de la page...
      </div>
    </div>
  );
}

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export function AppRouter() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={withSuspense(<LoginPage />)} />
      <Route path="/mfa" element={withSuspense(<MFAPage />)} />
      <Route path="/forgot-password" element={withSuspense(<ForgotPasswordPage />)} />
      <Route path="/reset-password" element={withSuspense(<ResetPasswordPage />)} />

      {/* Protected - wrapped in MainLayout */}
      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={withSuspense(<DashboardPage />)} />
        <Route path="documents" element={withSuspense(<DocumentsPage />)} />
        <Route path="documents/:id" element={withSuspense(<DocumentViewerPage />)} />
        <Route
          path="upload"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN', 'CADRE', 'INSPECTEUR', 'RH', 'COMPTABLE']}>
              <UploadPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="workflow"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN', 'CADRE', 'INSPECTEUR']}>
              <WorkflowPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="ai"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN', 'CADRE', 'INSPECTEUR', 'RH', 'COMPTABLE']}>
              <AIToolsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="reports"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN', 'CADRE', 'COMPTABLE', 'RH']}>
              <ReportsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="audit"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN', 'CADRE']}>
              <AuditLogsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="users"
          element={withSuspense(
            <ProtectedRoute roles={['ADMIN']}>
              <UserManagementPage />
            </ProtectedRoute>
          )}
        />
        <Route path="notifications" element={withSuspense(<NotificationsPage />)} />
        <Route path="messages" element={withSuspense(<MessagesPage />)} />
        <Route path="activity" element={withSuspense(<ActivityPage />)} />
        <Route path="settings" element={withSuspense(<SettingsPage />)} />
      </Route>

      {/* Fallback */}
      <Route path="/404" element={withSuspense(<NotFoundPage />)} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}
