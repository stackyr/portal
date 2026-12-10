import { apiClient, extractApiError } from './api';

async function unwrap(promise, fallbackMsg) {
  try {
    const res = await promise;
    return res?.data?.data;
  } catch (err) {
    throw new Error(extractApiError(err, fallbackMsg));
  }
}

export const apiService = {
  async getSnapshot() {
    return unwrap(apiClient.get('/bootstrap/state'), 'Failed to load workspace snapshot.');
  },

  async getPublicConfig() {
    return unwrap(
      apiClient.get(`/company/public-config?t=${Date.now()}`),
      'Failed to load public company config.'
    );
  },

  // ---------- EMPLOYEES ----------
  async listEmployees() {
    return unwrap(apiClient.get('/employees'), 'Failed to list employees.');
  },

  async createEmployee(_actor, payload) {
    return unwrap(apiClient.post('/employees', payload), 'Failed to onboard employee.');
  },

  async updateEmployee(_actor, employeeId, updates) {
    return unwrap(apiClient.patch(`/employees/${employeeId}`, updates), 'Failed to update employee.');
  },

  async uploadEmployeeAvatar(employeeId, file) {
    const form = new FormData();
    form.append('avatar', file);
    return unwrap(
      apiClient.post(`/employees/${employeeId}/avatar`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }),
      'Failed to upload avatar.'
    );
  },

  async deleteEmployee(_actor, employeeId) {
    return unwrap(apiClient.delete(`/employees/${employeeId}`), 'Failed to remove employee.');
  },

  // ---------- ATTENDANCE & LEAVES ----------
  async checkInOut() {
    return unwrap(apiClient.post('/attendance/clock'), 'Failed to clock attendance.');
  },

  async deleteAttendance(_actor, attendanceId) {
    return unwrap(apiClient.delete(`/attendance/${attendanceId}`), 'Failed to delete attendance log.');
  },

  async submitLeaveRequest(_actor, payload) {
    return unwrap(apiClient.post('/leaves', payload), 'Failed to submit leave request.');
  },

  async reviewLeave(_actor, leaveId, decision, comment = '') {
    return unwrap(
      apiClient.patch(`/leaves/${leaveId}/review`, { decision, comment }),
      'Failed to review leave request.'
    );
  },

  async deleteLeave(_actor, leaveId) {
    return unwrap(apiClient.delete(`/leaves/${leaveId}`), 'Failed to delete leave request.');
  },

  // ---------- PAYROLL & PAYOUT ----------
  async listPayrolls() {
    return unwrap(apiClient.get('/payrolls'), 'Failed to fetch payrolls.');
  },

  async createPayrollDraft(_actor, payload) {
    return unwrap(apiClient.post('/payrolls', payload), 'Failed to create payroll draft.');
  },

  async transitionPayrollStatus(_actor, payrollId, nextStatus, comment = '') {
    return unwrap(
      apiClient.patch(`/payrolls/${payrollId}/status`, { nextStatus, comment }),
      'Failed to update payroll status.'
    );
  },

  async disbursePayout(_actor, payrollId, payload) {
    return unwrap(
      apiClient.post(`/payrolls/${payrollId}/disburse`, payload),
      'Failed to disburse payout.'
    );
  },

  async deletePayroll(_actor, payrollId) {
    return unwrap(apiClient.delete(`/payrolls/${payrollId}`), 'Failed to delete payroll record.');
  },

  // ---------- WORKSPACES & TASKS ----------
  async createWorkspace(_actor, payload) {
    return unwrap(apiClient.post('/workspaces', payload), 'Failed to create workspace.');
  },

  async updateWorkspace(_actor, workspaceId, updates = {}) {
    return unwrap(
      apiClient.patch(`/workspaces/${workspaceId}`, updates),
      'Failed to update workspace.'
    );
  },

  async deleteWorkspace(_actor, workspaceId) {
    return unwrap(apiClient.delete(`/workspaces/${workspaceId}`), 'Failed to delete workspace.');
  },

  async createTask(_actor, payload) {
    return unwrap(apiClient.post('/tasks', payload), 'Failed to create task.');
  },

  async updateTaskStatus(_actor, taskId, status, note = '') {
    return unwrap(
      apiClient.patch(`/tasks/${taskId}/status`, { status, note }),
      'Failed to update task status.'
    );
  },

  async reviewTask(_actor, taskId, decision, comment = '') {
    return unwrap(
      apiClient.post(`/tasks/${taskId}/review`, { decision, comment }),
      'Failed to submit task review.'
    );
  },

  async addTaskComment(_actor, taskId, text) {
    return unwrap(
      apiClient.post(`/tasks/${taskId}/comments`, { text }),
      'Failed to add comment.'
    );
  },

  async deleteTask(_actor, taskId) {
    return unwrap(apiClient.delete(`/tasks/${taskId}`), 'Failed to delete task.');
  },

  // ---------- MODULAR LIBRARY ----------
  async createLibraryItem(_actor, payload) {
    if (payload?.rawZipFile) {
      const form = new FormData();
      form.append('title', payload.title);
      form.append('description', payload.description);
      form.append('division', payload.division || 'WEB');
      form.append('category', payload.category || 'FRONTEND_UI');
      if (payload.version) form.append('version', payload.version);
      if (payload.techStack) form.append('techStack', JSON.stringify(payload.techStack));
      if (payload.dependencies) form.append('dependencies', JSON.stringify(payload.dependencies));
      if (payload.envTemplate) form.append('envTemplate', payload.envTemplate);
      if (payload.documentation) form.append('documentation', payload.documentation);
      if (payload.isPublished !== undefined) form.append('isPublished', String(payload.isPublished));
      form.append('packageZip', payload.rawZipFile);
      return unwrap(
        apiClient.post('/library', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        }),
        'Failed to upload library package.'
      );
    }
    return unwrap(apiClient.post('/library', payload), 'Failed to submit library item.');
  },

  async reviewLibraryItem(_actor, itemId, decision, comment = '') {
    return unwrap(
      apiClient.post(`/library/${itemId}/review`, { decision, comment }),
      'Failed to review library item.'
    );
  },

  async togglePublishLibraryItem(_actor, itemId, isPublished) {
    return unwrap(
      apiClient.patch(`/library/${itemId}/publish`, { isPublished }),
      'Failed to update publish status.'
    );
  },

  async deleteLibraryItem(_actor, itemId) {
    return unwrap(apiClient.delete(`/library/${itemId}`), 'Failed to delete library item.');
  },

  // ---------- WEB DIVISION ----------
  async submitClientIntake(_actor, payload) {
    return unwrap(apiClient.post('/web/intakes', payload), 'Failed to submit client intake.');
  },

  async deleteClientIntake(_actor, intakeId) {
    return unwrap(apiClient.delete(`/web/intakes/${intakeId}`), 'Failed to delete client intake.');
  },

  async createQuotation(_actor, payload) {
    return unwrap(apiClient.post('/web/quotations', payload), 'Failed to create quotation.');
  },

  async approveQuotation(_actor, quotationId, status) {
    return unwrap(
      apiClient.patch(`/web/quotations/${quotationId}/review`, { status }),
      'Failed to update quotation status.'
    );
  },

  async deleteQuotation(_actor, quotationId) {
    return unwrap(apiClient.delete(`/web/quotations/${quotationId}`), 'Failed to delete quotation.');
  },

  async createDocument(_actor, payload) {
    return unwrap(apiClient.post('/web/documents', payload), 'Failed to create document.');
  },

  async addDocumentVersion(_actor, docId, payload) {
    return unwrap(
      apiClient.post(`/web/documents/${docId}/versions`, payload),
      'Failed to add document version.'
    );
  },

  async updateDocumentStatus(_actor, docId, status, comment = '') {
    return unwrap(
      apiClient.patch(`/web/documents/${docId}/status`, { status, comment }),
      'Failed to update document status.'
    );
  },

  async deleteDocument(_actor, docId) {
    return unwrap(apiClient.delete(`/web/documents/${docId}`), 'Failed to delete document.');
  },

  // ---------- APPS DIVISION ----------
  async createApp(_actor, payload) {
    return unwrap(apiClient.post('/apps', payload), 'Failed to register app.');
  },

  async deleteApp(_actor, appId) {
    return unwrap(apiClient.delete(`/apps/${appId}`), 'Failed to delete app.');
  },

  async toggleChecklistItem(_actor, appId, stage, itemId) {
    return unwrap(
      apiClient.patch(`/apps/${appId}/checklists/${stage}/${itemId}`),
      'Failed to toggle checklist item.'
    );
  },

  async advanceAppReleaseStage(_actor, appId, stage) {
    return unwrap(
      apiClient.patch(`/apps/${appId}/stage`, { stage }),
      'Failed to update release stage.'
    );
  },

  async approveAppProductionRelease(_actor, appId) {
    return unwrap(
      apiClient.post(`/apps/${appId}/release-authorize`),
      'Failed to authorize release.'
    );
  },

  async updateClosedTestingDay(_actor, appId, dayNumber, payload) {
    return unwrap(
      apiClient.patch(`/apps/${appId}/closed-testing/day/${dayNumber}`, payload),
      'Failed to log testing day.'
    );
  },

  async saveAppRevenueRecord(_actor, payload) {
    return unwrap(apiClient.post('/apps/revenues', payload), 'Failed to save app revenue.');
  },

  async deleteAppRevenueRecord(_actor, revenueId) {
    return unwrap(apiClient.delete(`/apps/revenues/${revenueId}`), 'Failed to delete revenue record.');
  },

  async generateSquadBonusToPayroll(_actor, payload) {
    return unwrap(
      apiClient.post('/apps/bonuses/generate', payload),
      'Failed to generate squad bonus.'
    );
  },

  async deleteAppBonus(_actor, bonusId) {
    return unwrap(apiClient.delete(`/apps/bonuses/${bonusId}`), 'Failed to delete squad bonus.');
  },

  // ---------- VAULT ----------
  async listVaultMetadata(_actor, divisionFilter) {
    const q = divisionFilter && divisionFilter !== 'ALL' ? `?division=${divisionFilter}` : '';
    return unwrap(apiClient.get(`/vault${q}`), 'Failed to fetch vault metadata.');
  },

  async revealVaultSecret(_actor, credentialId, totpCode) {
    return unwrap(
      apiClient.post(`/vault/${credentialId}/reveal`, { totpCode }),
      'Vault 2FA verification failed.'
    );
  },

  async addVaultEntry(_actor, payload) {
    return unwrap(apiClient.post('/vault', payload), 'Failed to store vault entry.');
  },

  async deleteVaultEntry(_actor, credentialId) {
    return unwrap(apiClient.delete(`/vault/${credentialId}`), 'Failed to delete vault entry.');
  },

  // ---------- NOTIFICATIONS & COMPANY SETTINGS ----------
  async markNotificationRead(notificationId) {
    return unwrap(apiClient.patch(`/notifications/${notificationId}/read`), 'Failed to mark read.');
  },

  async markAllNotificationsRead() {
    return unwrap(apiClient.post('/notifications/mark-all-read'), 'Failed to mark all read.');
  },

  async markAllNotificationsReadForUser(_user, division = 'ALL') {
    return unwrap(
      apiClient.post('/notifications/mark-all-read', { division }),
      'Failed to mark notifications read.'
    );
  },

  async deleteNotification(notificationId) {
    return unwrap(
      apiClient.delete(`/notifications/${notificationId}`),
      'Failed to delete notification.'
    );
  },

  async updateCompanySettings(_actor, updates) {
    return unwrap(apiClient.put('/company/settings', updates), 'Failed to update company settings.');
  },

  async updateCompanyDocument(_actor, docKey, payload) {
    return unwrap(
      apiClient.put(`/company/documents/${docKey}`, payload),
      'Failed to update company document.'
    );
  },

  async setCompanyDefaultTheme(_actor, themeConfig) {
    return unwrap(
      apiClient.put('/company/default-theme', themeConfig),
      'Failed to publish company default theme.'
    );
  },

  // ---------- PASSWORD VERIFICATION & RECOVERY ----------
  async requestPasswordChangeCode(currentPassword) {
    return unwrap(
      apiClient.post('/auth/password-change/request-code', { currentPassword }),
      'Failed to issue email verification code.'
    );
  },

  async confirmPasswordChange({ emailCode, newPassword, twoFactorCode }) {
    return unwrap(
      apiClient.post('/auth/password-change/confirm', { emailCode, newPassword, twoFactorCode }),
      'Password verification failed.'
    );
  },

  async forgotPassword(email, purpose = 'reset') {
    return unwrap(
      apiClient.post('/auth/forgot-password', { email, purpose }),
      'Failed to dispatch verification code.'
    );
  },

  async resetPasswordWithCode({ email, emailCode, newPassword, twoFactorCode }) {
    return unwrap(
      apiClient.post('/auth/reset-password', { email, emailCode, newPassword, twoFactorCode }),
      'Failed to reset password.'
    );
  },

  async setup2FA(payload = {}) {
    return unwrap(apiClient.post('/auth/2fa/setup', payload), 'Failed to configure 2FA.');
  },

  // ---------- EMAIL NOTIFICATION HUB ----------
  async getEmailHubOverview() {
    return unwrap(apiClient.get('/emails/overview'), 'Failed to load Email Hub overview.');
  },

  async updateEmailConfig(payload) {
    return unwrap(apiClient.put('/emails/config', payload), 'Failed to update email provider settings.');
  },

  async sendHubEmail(payload) {
    return unwrap(apiClient.post('/emails/send', payload), 'Failed to dispatch email.');
  },

  async sendDiagnosticTestEmail(to) {
    return unwrap(apiClient.post('/emails/test', to ? { to } : {}), 'Failed to send test email.');
  },

  async deleteEmailLog(_actor, logId) {
    return unwrap(apiClient.delete(`/emails/logs/${logId}`), 'Failed to delete email log.');
  },
};
