import React, { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import MainLayout from '../layouts/MainLayout';
import ProtectedRoute from './ProtectedRoute';
import { AppSplashLoader } from '../components/ui/LoadingSkeleton';
import { PERMISSIONS, ROLES } from '../utils/permissions';
import { useAuth } from '../contexts/AuthContext';

// Auth (eager core shell + lightweight lazy reset)
import LoginPage from '../pages/auth/LoginPage';
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage'));
const TwoFactorPage = lazy(() => import('../pages/auth/TwoFactorPage'));

// Shared OS (Dashboard eager; secondary routes lazy code-split)
import PersonalDashboard from '../pages/shared/PersonalDashboard';
const EmployeeDirectory = lazy(() => import('../pages/shared/EmployeeDirectory'));
const EmployeeProfile = lazy(() => import('../pages/shared/EmployeeProfile'));
const AttendanceManagement = lazy(() => import('../pages/shared/AttendanceManagement'));
const LeaveManagement = lazy(() => import('../pages/shared/LeaveManagement'));
const PayrollManagement = lazy(() => import('../pages/shared/PayrollManagement'));
const PayoutPortal = lazy(() => import('../pages/shared/PayoutPortal'));
const TeamWorkspace = lazy(() => import('../pages/shared/TeamWorkspace'));
const WorkspaceDetail = lazy(() => import('../pages/shared/WorkspaceDetail'));
const TaskDetails = lazy(() => import('../pages/shared/TaskDetails'));
const NotificationCenter = lazy(() => import('../pages/shared/NotificationCenter'));
const EmailNotificationHub = lazy(() => import('../pages/shared/EmailNotificationHub'));
const ApprovalsCenter = lazy(() => import('../pages/shared/ApprovalsCenter'));
const ProfileSettings = lazy(() => import('../pages/shared/ProfileSettings'));
const CompanySettings = lazy(() => import('../pages/shared/CompanySettings'));
const AuditLogs = lazy(() => import('../pages/shared/AuditLogs'));
const CompanyDocumentPage = lazy(() => import('../pages/shared/CompanyDocumentPage'));
const AppearanceSettingsPage = lazy(() => import('../pages/settings/AppearanceSettingsPage'));

// STACKYR Web
const WebDivisionDashboard = lazy(() => import('../pages/web/WebDivisionDashboard'));
const ModularLibrary = lazy(() => import('../pages/web/ModularLibrary'));
const ComponentPreview = lazy(() => import('../pages/web/ComponentPreview'));
const ClientIntakePage = lazy(() => import('../pages/web/ClientIntakePage'));
const QuotationBuilderPage = lazy(() => import('../pages/web/QuotationBuilderPage'));
const DocumentReviewPage = lazy(() => import('../pages/web/DocumentReviewPage'));
const ClientCredentialVaultPage = lazy(() => import('../pages/web/ClientCredentialVaultPage'));

// STACKYR Apps
const AppsDivisionDashboard = lazy(() => import('../pages/apps/AppsDivisionDashboard'));
const AppManagementStudioPage = lazy(() => import('../pages/apps/AppManagementStudioPage'));
const AppDetailsPage = lazy(() => import('../pages/apps/AppDetailsPage'));
const ReleasePipelinePage = lazy(() => import('../pages/apps/ReleasePipelinePage'));
const ClosedTestingTrackerPage = lazy(() => import('../pages/apps/ClosedTestingTrackerPage'));
const AppRevenueStudioPage = lazy(() => import('../pages/apps/AppRevenueStudioPage'));
const MarginCalculatorPage = lazy(() => import('../pages/apps/MarginCalculatorPage'));
const SquadBonusManagementPage = lazy(() => import('../pages/apps/SquadBonusManagementPage'));
const MobileStarterLibraryPage = lazy(() => import('../pages/apps/MobileStarterLibraryPage'));

function AdaptiveDocLayout() {
  const { user } = useAuth();
  return user ? <MainLayout /> : <AuthLayout />;
}

export default function AppRouter() {
  const { loading } = useAuth();

  if (loading) {
    return <AppSplashLoader />;
  }

  return (
    <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/2fa" element={<TwoFactorPage />} />
        </Route>

        {/* Company Info, Policies & Staff Discipline (accessible across all pages & roles) */}
        <Route element={<AdaptiveDocLayout />}>
          <Route path="/about" element={<CompanyDocumentPage key="about" docKey="about" />} />
          <Route path="/privacy-policy" element={<CompanyDocumentPage key="privacy" docKey="privacy" />} />
          <Route path="/terms" element={<CompanyDocumentPage key="terms" docKey="terms" />} />
          <Route path="/staff-discipline" element={<CompanyDocumentPage key="discipline" docKey="discipline" />} />
        </Route>

        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<PersonalDashboard />} />
          <Route
            path="/employees"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.EMPLOYEE_READ]}>
                <EmployeeDirectory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employees/:id"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.EMPLOYEE_READ]}>
                <EmployeeProfile />
              </ProtectedRoute>
            }
          />
          <Route path="/attendance" element={<AttendanceManagement />} />
          <Route path="/leaves" element={<LeaveManagement />} />
          <Route
            path="/payroll"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.PAYROLL_DRAFT, PERMISSIONS.PAYROLL_APPROVE]}>
                <PayrollManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payouts"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.PAYOUT_DISBURSE, PERMISSIONS.PAYROLL_READ_APPROVED, PERMISSIONS.PAYSLIP_GENERATE]}>
                <PayoutPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workspaces"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.WORKSPACE_READ]}>
                <TeamWorkspace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workspaces/:id"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.WORKSPACE_READ]}>
                <WorkspaceDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tasks/:id"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.WORKSPACE_READ]}>
                <TaskDetails />
              </ProtectedRoute>
            }
          />
          <Route path="/notifications" element={<NotificationCenter />} />
          <Route
            path="/email-hub"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.EMAIL_HUB_SEND]}>
                <EmailNotificationHub />
              </ProtectedRoute>
            }
          />
          <Route path="/approvals" element={<ApprovalsCenter />} />
          <Route path="/settings/appearance" element={<AppearanceSettingsPage />} />
          <Route path="/settings/profile" element={<ProfileSettings />} />
          <Route
            path="/settings/company"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.SETTINGS_COMPANY]}>
                <CompanySettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute permissions={[PERMISSIONS.AUDIT_READ]}>
                <AuditLogs />
              </ProtectedRoute>
            }
          />

          {/* STACKYR WEB DIVISION */}
          <Route
            path="/web/dashboard"
            element={
              <ProtectedRoute division="WEB" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <WebDivisionDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/library"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.LIBRARY_READ_AUTHORIZED]}>
                <ModularLibrary defaultCategory="ALL" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/backend-apis"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.LIBRARY_READ_AUTHORIZED]}>
                <ModularLibrary key="backend" defaultCategory="BACKEND_API" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/starters"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.LIBRARY_READ_AUTHORIZED]}>
                <ModularLibrary key="full" defaultCategory="FULL_PROJECT" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/library/:id"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.LIBRARY_READ_AUTHORIZED]}>
                <ComponentPreview />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/intake"
            element={
              <ProtectedRoute division="WEB" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <ClientIntakePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/quotations"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.QUOTATION_CREATE, PERMISSIONS.QUOTATION_APPROVE]}>
                <QuotationBuilderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/documents"
            element={
              <ProtectedRoute division="WEB" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <DocumentReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/web/vault"
            element={
              <ProtectedRoute division="WEB" permissions={[PERMISSIONS.VAULT_UNLOCK]}>
                <ClientCredentialVaultPage divisionScope="WEB" />
              </ProtectedRoute>
            }
          />

          {/* STACKYR APPS DIVISION */}
          <Route
            path="/apps/dashboard"
            element={
              <ProtectedRoute division="APPS" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <AppsDivisionDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/studio"
            element={
              <ProtectedRoute division="APPS" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <AppManagementStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/studio/:id"
            element={
              <ProtectedRoute division="APPS" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <AppDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/pipeline"
            element={
              <ProtectedRoute division="APPS" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <ReleasePipelinePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/testing"
            element={
              <ProtectedRoute division="APPS" roles={[ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF]}>
                <ClosedTestingTrackerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/revenue"
            element={
              <ProtectedRoute division="APPS" permissions={[PERMISSIONS.REVENUE_READ]}>
                <AppRevenueStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/calculator"
            element={
              <ProtectedRoute division="APPS" permissions={[PERMISSIONS.REVENUE_READ]}>
                <MarginCalculatorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/bonuses"
            element={
              <ProtectedRoute division="APPS" permissions={[PERMISSIONS.BONUS_CONFIGURE, PERMISSIONS.REVENUE_READ]}>
                <SquadBonusManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/vault"
            element={
              <ProtectedRoute division="APPS" permissions={[PERMISSIONS.VAULT_UNLOCK]}>
                <ClientCredentialVaultPage divisionScope="APPS" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apps/starters"
            element={
              <ProtectedRoute division="APPS" permissions={[PERMISSIONS.LIBRARY_READ_AUTHORIZED]}>
                <MobileStarterLibraryPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
  );
}
