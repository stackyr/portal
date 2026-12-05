import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import MainLayout from '../layouts/MainLayout';
import ProtectedRoute from './ProtectedRoute';
import { AppSplashLoader } from '../components/ui/LoadingSkeleton';
import { PERMISSIONS, ROLES } from '../utils/permissions';
import { useAuth } from '../contexts/AuthContext';

// Auth
import LoginPage from '../pages/auth/LoginPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import TwoFactorPage from '../pages/auth/TwoFactorPage';

// Shared OS
import PersonalDashboard from '../pages/shared/PersonalDashboard';
import EmployeeDirectory from '../pages/shared/EmployeeDirectory';
import EmployeeProfile from '../pages/shared/EmployeeProfile';
import AttendanceManagement from '../pages/shared/AttendanceManagement';
import LeaveManagement from '../pages/shared/LeaveManagement';
import PayrollManagement from '../pages/shared/PayrollManagement';
import PayoutPortal from '../pages/shared/PayoutPortal';
import TeamWorkspace from '../pages/shared/TeamWorkspace';
import WorkspaceDetail from '../pages/shared/WorkspaceDetail';
import TaskDetails from '../pages/shared/TaskDetails';
import NotificationCenter from '../pages/shared/NotificationCenter';
import EmailNotificationHub from '../pages/shared/EmailNotificationHub';
import ApprovalsCenter from '../pages/shared/ApprovalsCenter';
import ProfileSettings from '../pages/shared/ProfileSettings';
import CompanySettings from '../pages/shared/CompanySettings';
import AuditLogs from '../pages/shared/AuditLogs';
import CompanyDocumentPage from '../pages/shared/CompanyDocumentPage';
import AppearanceSettingsPage from '../pages/settings/AppearanceSettingsPage';

// STACKYR Web
import WebDivisionDashboard from '../pages/web/WebDivisionDashboard';
import ModularLibrary from '../pages/web/ModularLibrary';
import ComponentPreview from '../pages/web/ComponentPreview';
import ClientIntakePage from '../pages/web/ClientIntakePage';
import QuotationBuilderPage from '../pages/web/QuotationBuilderPage';
import DocumentReviewPage from '../pages/web/DocumentReviewPage';
import ClientCredentialVaultPage from '../pages/web/ClientCredentialVaultPage';

// STACKYR Apps
import AppsDivisionDashboard from '../pages/apps/AppsDivisionDashboard';
import AppManagementStudioPage from '../pages/apps/AppManagementStudioPage';
import AppDetailsPage from '../pages/apps/AppDetailsPage';
import ReleasePipelinePage from '../pages/apps/ReleasePipelinePage';
import ClosedTestingTrackerPage from '../pages/apps/ClosedTestingTrackerPage';
import AppRevenueStudioPage from '../pages/apps/AppRevenueStudioPage';
import MarginCalculatorPage from '../pages/apps/MarginCalculatorPage';
import SquadBonusManagementPage from '../pages/apps/SquadBonusManagementPage';
import MobileStarterLibraryPage from '../pages/apps/MobileStarterLibraryPage';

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
