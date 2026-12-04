# STACKYR Master Operating System — Phase 2 Backend Implementation Plan

> **Purpose**: Zero-error, production-ready backend implementation blueprint derived directly from the audited STACKYR Phase 1 React frontend (`src/services/mockServices/stackyrService.js`, `src/mock/seedData.js`, `src/utils/permissions.js`, `src/utils/calculations.js`, `src/app/router.jsx`, and `src/contexts/*`). Following this specification guarantees **100% schema, permission, calculation, notification, and API parity** when switching `VITE_USE_MOCK_API=false`.

---

## 1. Target Backend Stack & Project Structure

### Core Stack
- **Runtime & Framework**: Node.js `>=20.x` + Express.js `^4.21` (ESM modules matching frontend `"type": "module"`)
- **Database**: MongoDB Atlas + Mongoose `^8.x`
- **Validation**: `zod` (every `POST`/`PATCH`/`PUT` request body validated against schemas matching Section 4)
- **Authentication & Cookies**: `jsonwebtoken` + `cookie-parser` (`httpOnly`, `SameSite=Lax`, `Secure` in HTTPS production), `bcryptjs` / `argon2` for passwords, `otplib` for TOTP 2FA
- **Vault Encryption**: Node built-in `node:crypto` (`aes-256-gcm` with per-record 12-byte random IV & 16-byte AuthTag)
- **Object Storage**: Cloudflare R2 / AWS S3 (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) + `multer` + `jszip` for library source packages, profile avatars, and company logo uploads
- **Security Hardening**: `helmet`, `cors` (origin whitelist + `credentials: true`), `express-rate-limit` (strict rate limits on `/auth/login`, `/auth/2fa/verify`, and `/vault/:id/reveal`)
- **Testing**: `vitest` + `supertest` + `mongodb-memory-server`

### Recommended Repository Layout (`backend/`)
```text
backend/
├── src/
│   ├── config/          # env.js (zod-validated env vars), db.js, r2.js
│   ├── middleware/      # auth.js, rbac.js, validate.js, errorHandler.js, rateLimit.js
│   ├── models/          # 18 Mongoose schemas with toJSON (_id -> id) transform
│   ├── services/        # Business logic: calculations, audit, notifications, vaultCrypto
│   ├── controllers/     # Thin HTTP handlers delegating to services
│   ├── routes/          # /api/v1/* Express routers
│   ├── seeds/           # seedDatabase.js matching src/mock/seedData.js
│   └── app.js & server.js
└── tests/               # Parity tests ported from verifyLogic/Cookies/Workflows
```

### Environment Variables (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
MONGO_URI=mongodb+srv://...
JWT_ACCESS_SECRET=<64-char-random>
JWT_REFRESH_SECRET=<64-char-random>
VAULT_MASTER_KEY_HEX=<64-hex-chars-32-bytes>
TOTP_ENCRYPTION_KEY_HEX=<64-hex-chars-32-bytes>
R2_ENDPOINT=https://<account>.r2.cloudflarestorage.com
R2_BUCKET=stackyr-assets
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
```

---

## 2. Frontend-to-Backend Integration Rules (Zero-Error Cutover Checklist)

Before switching `VITE_USE_MOCK_API=false` in [`frontend/src/services/api.js`](frontend/src/services/api.js), honor these **5 strict compatibility contracts**:

1. **`id` Normalization (`_id` → `id`)**:
   - Every frontend lookup checks `.id` (e.g. `u.id`, `ws.id`, `task.workspaceId`, `ws.memberIds.includes(user.id)`).
   - Add a global Mongoose plugin that maps `_id` → `id` (string), deletes `_id` and `__v` on `toJSON`/`toObject`, AND allows custom string/ObjectId lookups cleanly if seeded with deterministic IDs (`usr_founder`, `ws_web_1`, etc.) or ObjectIds.
2. **Existing API Client ([`frontend/src/services/api.js`](frontend/src/services/api.js))**:
   - `apiClient` is pre-configured with `baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'`, `withCredentials: true`, `Content-Type: application/json`.
   - Backend CORS **must** enable `credentials: true` and exact `origin` (`http://localhost:5173`), never `origin: '*'`.
3. **Async Service Migration in [`DataContext.jsx`](frontend/src/contexts/DataContext.jsx)**:
   - Phase 1 `stackyrService` calls run synchronously (`const res = runAction(fn, ...args)`).
   - For Phase 2 HTTP integration:
     - On login/session restore, hydrate snapshot or modular fetches (`GET /bootstrap/state` + targeted refreshes).
     - Convert `runAction` in `DataContext.jsx` to `async` + add `await` at mutation handlers in pages (`try { await runAction(...) } catch (err) { toast.error(...) }`), or wrap an optimistic cache refresh helper so no React component crashes on unresolved Promises.
4. **Numeric & Date Format Parity**:
   - All money fields are integer/numeric INR (`baseAmount`, `bonuses`, `appMarginBonus`, `allowances`, `deductions`, `netPayable`, `subtotal`, `discount`, `tax`, `totalINR`, `admobINR`, `iapINR`, `platformFeesINR`, `netMarginINR`).
   - Short dates follow `YYYY-MM-DD` strings (`joinedAt`, `startDate`, `deadline`, `dueDate`, `fromDate`, `toDate`, `date`, `createdAt` on docs/quotes), while timestamps use ISO-8601 UTC strings (`timestamp`, `paidAt`, `lastRevealedAt`, `reviewedAt`, `notifications.createdAt`).
5. **Dual-Mode Storage Adapter for Files & Avatars**:
   - Replace client-side `DataURL` strings (`profileImage`, `companyLogo`, `zipPackage.dataUrl`, `files[].content`) with R2 public/presigned URLs while returning identical response keys (`files`, `zipPackage`, `profileImage`, `companyLogo`) so `UserAvatar`, `BrandLogo`, `LibraryFolderExplorer`, and `downloadLibrarySource` work without structural changes.

---

## 3. RBAC Matrix, Division Scoping & Privacy Guards

Exact parity with [`frontend/src/utils/permissions.js`](frontend/src/utils/permissions.js):

### Roles (`ROLES`)
- `FOUNDER`: **Unrestricted global access** (`canAccessRoute` always returns `true`; all 34 permissions; divisions `['ALL', 'WEB', 'APPS']`).
- `PAYOUT`: Financial disbursement & approved payroll view (`COMPANY_READ`, `EMPLOYEE_READ`, `SALARY_VIEW_ALL`, `ATTENDANCE_SELF`, `LEAVE_REQUEST`, `PAYROLL_READ_APPROVED`, `PAYOUT_DISBURSE`, `PAYSLIP_GENERATE`, `REVENUE_READ`; **explicitly blocked** from `VAULT_UNLOCK`, `LIBRARY_READ_AUTHORIZED`, `PAYROLL_APPROVE`).
- `HR`: People, attendance, leave approval, payroll drafting, squad bonuses (`COMPANY_READ`, `EMPLOYEE_READ`, `EMPLOYEE_MANAGE`, `SALARY_VIEW_ALL`, `SALARY_MANAGE`, `ATTENDANCE_MANAGE`, `ATTENDANCE_SELF`, `LEAVE_APPROVE`, `LEAVE_REQUEST`, `PAYROLL_DRAFT`, `PAYSLIP_GENERATE`, `BONUS_CONFIGURE`, `WORKSPACE_READ`; **explicitly blocked** from `PAYOUT_DISBURSE`, `PAYROLL_APPROVE`, `SETTINGS_COMPANY`).
- `ADMIN`: Full operational division control (`COMPANY_READ`, `EMPLOYEE_READ`, `EMPLOYEE_MANAGE`, `ATTENDANCE_MANAGE`, `ATTENDANCE_SELF`, `LEAVE_APPROVE`, `LEAVE_REQUEST`, `WORKSPACE_MANAGE`, `WORKSPACE_READ`, `TASK_MANAGE`, `TASK_UPDATE`, `LIBRARY_READ_AUTHORIZED`, `LIBRARY_SUBMIT`, `LIBRARY_MANAGE`, `LIBRARY_PUBLISH`, `QUOTATION_CREATE`, `QUOTATION_APPROVE`, `DOCUMENT_MANAGE`, `APP_MANAGE`, `TESTING_MANAGE`, `REVENUE_READ`, `AUDIT_READ`, plus `setCompanyDefaultTheme`; **explicitly blocked** from `PAYROLL_APPROVE`, `PAYOUT_DISBURSE`, `SALARY_VIEW_ALL`, `SALARY_MANAGE`, `VAULT_UNLOCK`, `RELEASE_APPROVE`, `SETTINGS_COMPANY`).
- `STAFF`: Single-division execution (`EMPLOYEE_READ`, `ATTENDANCE_SELF`, `LEAVE_REQUEST`, `WORKSPACE_READ`, `TASK_UPDATE`, `LIBRARY_READ_AUTHORIZED`, `LIBRARY_SUBMIT`, `PAYSLIP_GENERATE`). Note: A `STAFF` user set as `workspace.teamLeaderId` gains task review (`DONE` / `REVISION`) & `/approvals` task-queue authority for that workspace only.

### Mandatory Server-Side Field Privacy Rules
1. **Passwords & TOTP Secrets**: Never include `passwordHash` or `totpSecretEncrypted` in any API JSON response (`select('-passwordHash -totpSecretEncrypted')`).
2. **Employee Directory & Profile Visibility (`canViewEmployeeProfile`)**:
   - `FOUNDER`, `HR`, `PAYOUT`, `ADMIN`: see all users.
   - `STAFF`: **must only receive**: (a) self, (b) `FOUNDER` & `HR` users, (c) users sharing at least one `Workspace.memberIds`. Exclude unrelated staff from other squads/divisions.
3. **Salary Masking (`canViewEmployeeSalary`)**:
   - Unless `viewer.id === target.id` OR viewer has `SALARY_VIEW_ALL` (`FOUNDER`, `HR`, `PAYOUT`), return `baseSalary: null` and block `updates.baseSalary` unless `SALARY_MANAGE` (`FOUNDER`, `HR`).
4. **Role Changes**: Only `FOUNDER` can mutate `user.role`.
5. **Attendance Privacy**: `STAFF` can only read/write their own `Attendance` records; `ATTENDANCE_MANAGE` (`FOUNDER`, `HR`, `ADMIN`) sees authorized attendance records.
6. **Credential Vault**: Never return `secretValue` in `GET /vault`. Decryption happens exclusively inside `POST /vault/:id/reveal` after live TOTP verification (`VAULT_UNLOCK` + `FOUNDER` only) and writes an `AuditLog` with **secrets masked**.

---

## 4. Complete Database Schemas (18 Collections)

### 4.1 `CompanySettings` (Singleton Document)
- `companyName` (String), `brandShortName` (String), `brandTagline` (String), `companyLogo` (String URL)
- `currency`: `'INR'`, `defaultTaxPercent`: Number (default `18`)
- `quotationRates`: `{ frontendHourINR, backendHourINR, designHourINR, hostingSetupINR, monthlyMaintenanceINR }`
- `playConsolePolicy`: `{ closedTestingRequiredDays: 14, requiredOptedInTesters: 12, policyReferenceLabel }`
- `appFeeDefaults`: `{ iapServiceFeePercent: 15, subscriptionServiceFeePercent: 15, admobPlatformCutPercent: 0 }`
- `securityPolicy`: `{ vaultAutoLockMinutes: 5, enforce2FAForRoles: ['FOUNDER', 'PAYOUT'] }`
- `defaultThemeConfig`: `{ themeId, appearanceMode, accentColor, backgroundStyle, glassIntensity, glassBlur, borderRadius, interfaceDensity, typography, animationMode, sidebarTheme, sidebarCustomColor, sidebarActiveStyle, sidebarGlassOpacity, sidebarStyle, sidebarPosition, iconStyle, updatedBy, updatedAt }`
- `legalAndDocs`: `{ about, privacy, terms, discipline }`, each `{ title, subtitle, updatedAt, updatedBy, sections: [{ id, heading, body }] }`

### 4.2 `User`
- `employeeId` (unique `STK-XXXX`), `name`, `email` (unique lowercase), `passwordHash`, `role` (enum), `division` (`'WEB' | 'APPS' | 'ALL'`), `assignedDivisions` (`[String]`), `designation`, `baseSalary` (Number), `status` (`'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'SUSPENDED'`), `twoFactorEnabled` (Boolean), `totpSecretEncrypted` (String, optional), `joinedAt` (`YYYY-MM-DD`), `phone`, `avatarColor`, `profileImage` (URL), `permissions` (`[String]` optional overrides), `themePrefs` (Object — synced user UI/theme/widget preferences).

### 4.3 `Workspace`
- `name`, `description`, `division` (`'WEB' | 'APPS'`), `workspaceType` (`'CLIENT_WEB' | 'APP_SQUAD'`), `clientOrAppInfo`, `stage` (`'REQUIREMENT_INTAKE' | 'PLANNING' | 'ACTIVE_DEVELOPMENT' | 'QA_REVIEW' | 'CLOSED_TESTING' | 'LIVE' | 'COMPLETED'`), `teamLeaderId` (User ref), `memberIds` (`[User ref]`), `roleAssignments` (`Map<String, String>`), `startDate`, `deadline`, `progressPercent` (0–100 server-computed from tasks), `status` (`'DRAFT' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED'`).

### 4.4 `Task`
- `workspaceId` (Workspace ref), `title`, `description`, `assignedTo` (User ref), `createdBy` (User ref), `priority` (`'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'`), `status` (`'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE'`), `reviewStatus` (`'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REVISION_REQUIRED'`), `reviewComment`, `reviewedBy`, `reviewedAt`, `dueDate`, `comments: [{ id, authorId, text, createdAt }]`, `attachments: [String]`, `activityHistory: [String]`.

### 4.5 `Payroll`
- `staffId` (User ref), `employeeName`, `division`, `month`, `year` (Number), `baseAmount`, `bonuses`, `appMarginBonus`, `allowances`, `deductions`, `netPayable` (server-computed), `status` (`'HR_DRAFT' | 'FOUNDER_REVIEW' | 'FOUNDER_APPROVED' | 'READY_FOR_PAYOUT' | 'PAID' | 'ON_HOLD' | 'REJECTED' | 'CANCELLED'`), `transactionId` (unique sparse index), `paidBy`, `paidAt`, `founderComment`.
- **Indexes**:
  - Compound unique partial index `{ staffId: 1, month: 1, year: 1 }` where `status != 'CANCELLED'`
  - Sparse unique index on `transactionId` (uppercase trimmed non-empty)

### 4.6 `Attendance`
- `userId` (User ref), `date` (`YYYY-MM-DD`), `checkIn` (`HH:mm`), `checkOut` (`HH:mm | null`), `status` (`'PRESENT' | 'ON_LEAVE' | 'ABSENT'`), `hours` (Number).
- **Index**: Unique `{ userId: 1, date: 1 }`.

### 4.7 `LeaveRequest`
- `userId`, `employeeName`, `division`, `leaveType` (`'CASUAL' | 'SICK' | 'EARNED' | 'UNPAID'`), `fromDate`, `toDate`, `reason`, `status` (`'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'`), `reviewerComment`, `reviewedBy`.

### 4.8 `LibraryItem`
- `title`, `description`, `division` (`'WEB' | 'APPS'`), `category` (`'FRONTEND_UI' | 'BACKEND_API' | 'FULL_PROJECT' | 'MOBILE_FLUTTER' | 'MOBILE_RN' | 'MOBILE_KOTLIN'`), `techStack` (`[String]`), `version`, `authorId` (User ref), `isPublished` (Boolean), `approvalStatus` (`'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'DRAFT'`), `reviewComment`, `packageMode` (`'FOLDER_FILES' | 'ZIP_PACKAGE'`), `files: [{ path, name, size, content, isBinary, storageKey }]`, `zipPackage: { fileName, size, storageKey, manifest: [String] } | null`, `usageCount`, `previewType`, `dependencies: [String]`, `envTemplate`, `documentation`, `code`, `versions: [String]`, `createdAt`.

### 4.9 `ClientIntake`, `Quotation`, `Document` (STACKYR Web)
- **`ClientIntake`**: `clientName`, `email`, `phone`, `businessCategory`, `requirements`, `referenceWebsites`, `features: [String]`, `deadline`, `budgetRange`, `linkedWorkspaceId`, `createdAt`.
- **`Quotation`**: `id` (`QT-YYYY-NNN`), `workspaceId`, `projectTitle`, `clientName`, `clientEmail`, `items: [{ id, name, category, quantity, unitPrice }]`, `discountType` (`'FLAT' | 'PERCENT'`), `discountValue`, `discount`, `taxPercent`, `tax`, `totalINR` (all monetary totals server-calculated), `status` (`'PENDING_FOUNDER' | 'APPROVED' | 'REJECTED'`), `approvedBy`, `approvedAt`, `createdAt`.
- **`Document`**: `workspaceId`, `title`, `documentType` (`'SRS' | 'NDA' | 'CONTRACT' | 'DESIGN_SPEC'`), `status` (`'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED'`), `uploadedBy`, `approvedBy`, `figmaUrl`, `versions: [{ version, uploadedAt, notes, fileName, storageKey }]`, `comments: [{ id, authorId, text, createdAt }]`.

### 4.10 `App`, `ClosedTestingTracker`, `AppRevenue`, `AppBonus` (STACKYR Apps)
- **`App`**: `workspaceId`, `name`, `packageName`, `description`, `platform` (`'Flutter' | 'Android' | 'React Native' | 'iOS'`), `version`, `playConsoleStatus`, `admobStatus`, `releaseStage` (`'IDEATION_ASO' | 'DEVELOPMENT' | 'CLOSED_TESTING' | 'PLAY_REVIEW' | 'LIVE'`), `founderReleaseApproved` (Boolean), `monthlyRevenueINR`, `monthlyExpensesINR`, `checklists: { IDEATION_ASO, DEVELOPMENT, CLOSED_TESTING, PLAY_REVIEW, LIVE }`.
- **`ClosedTestingTracker`**: `appId` (unique App ref), `startDate`, `optedInTesters`, `dailyActiveTesters`, `retentionPercent`, `issuesDiscovered`, `notes`, `days: [{ day: 1..14, status: 'PENDING' | 'COMPLETED', activeTesters, note }]`.
- **`AppRevenue`**: `appId`, `month`, `year`, `admobINR`, `iapINR`, `otherRevenueINR`, `platformFeeRatePercent`, `customPlatformFeesINR`, `adSpendINR`, `operationalCostINR`, `squadCostINR`.
- **`AppBonus`**: `appId`, `month`, `year`, `qualifyingMarginINR`, `bonusRuleLabel`, `totalPoolINR`, `perMemberINR`, `beneficiaryIds: [User ref]`, `status: 'ATTACHED_TO_PAYROLL'`, `createdAt`. **Unique Index**: `{ appId: 1, month: 1, year: 1 }` (anti-double-count).

### 4.11 `VaultCredential`, `Notification`, `AuditLog`
- **`VaultCredential`**: `division` (`'WEB' | 'APPS'`), `workspaceId`, `label`, `provider`, `environment`, `usernameOrKeyId`, `encryptedPreview`, `encryptedPayload: { ciphertext, iv, authTag }`, `requires2FA: true`, `lastRevealedAt`, `revealHistory: [{ userId, at, action }]`.
- **`Notification`**: `recipientRoles: [String]`, `recipientUserIds: [User ref]`, `division` (`'ALL' | 'WEB' | 'APPS'`), `category` (`'APPROVAL' | 'COMPLETE' | 'STATUS' | 'CREATE' | 'FINANCE' | 'SECURITY'`), `type`, `title`, `message`, `link`, `isRead` (Boolean) / `readByUserIds: [User ref]`, `createdAt`.
- **`AuditLog`** (append-only): `userId`, `actorName`, `action`, `resourceType`, `resourceId`, `ipAddress`, `userAgent`, `timestamp`, `metadata` (strictly masked of secrets/passwords).

---

## 5. Complete REST API Specification (`/api/v1`)

All protected routes require `authenticate` middleware (validating `HttpOnly` JWT cookie) and return `{ data, message }` or `{ error }`.

### 5.1 Auth, Session & Personal Theme Preferences
| Method & Path | Access | Behavior, Validation & Side Effects |
|---|---|---|
| `POST /auth/login` | Public (rate-limited) | Validate email + `argon2/bcrypt` password; reject `SUSPENDED`/`INACTIVE`. If `twoFactorEnabled` or role in `['FOUNDER', 'PAYOUT']`, issue short-lived `pending2FAToken` HttpOnly cookie & return `{ requires2FA: true, user: safePreview }`. Otherwise issue full session cookie & audit `USER_LOGIN` (or `FAILED_LOGIN` on mismatch). |
| `POST /auth/2fa/verify` | Pending 2FA cookie | Verify 6-digit TOTP via `otplib` (`TOTP_ENCRYPTION_KEY_HEX` decrypt); issue full session cookie, clear pending cookie, audit `USER_LOGIN`. |
| `POST /auth/logout` | Authenticated | Clear auth cookies. |
| `GET /auth/me` | Authenticated | Return current user (excluding password/secrets) + `companySettings` summary. |
| `POST /auth/forgot-password` | Public (rate-limited) | Generate hashed 15-min reset token & enqueue email (never reveal whether email exists). |
| `PUT /users/me/theme-prefs` | Authenticated | Persist user's `themePrefs` JSON (active theme, custom themes, sidebarTheme/position/style, widgetOrder, hiddenWidgets). |

### 5.2 Employees & Profiles
| Method & Path | Permission | Behavior |
|---|---|---|
| `GET /employees` | `EMPLOYEE_READ` | Scope list via `canViewEmployeeProfile`; strip `passwordHash`; mask `baseSalary: null` unless self or `SALARY_VIEW_ALL`. |
| `GET /employees/:id` | `EMPLOYEE_READ` | Enforce `canViewEmployeeProfile` (403 otherwise); mask salary (`canViewEmployeeSalary`); filter/include recent attendance ONLY if self or `ATTENDANCE_MANAGE`. |
| `POST /employees` | `EMPLOYEE_MANAGE` | Validate unique email; auto-increment `STK-XXXX`; hash password; notify `['FOUNDER', 'HR', 'ADMIN']` + new user (`CREATE`); audit `EMPLOYEE_CREATED`. |
| `PATCH /employees/:id` | `EMPLOYEE_MANAGE` or Self | Only `SALARY_MANAGE` can modify `baseSalary`; only `FOUNDER` can modify `role`; upload avatar via R2 presigned/multer; notify target + `FOUNDER`/`HR` (`STATUS`); audit `ROLE_CHANGED` or `EMPLOYEE_UPDATED`. |

### 5.3 Attendance & Leaves
| Method & Path | Permission | Behavior |
|---|---|---|
| `GET /attendance` | Authenticated | Return all (or division-filtered) if `ATTENDANCE_MANAGE`, else strictly `userId === req.user.id`. |
| `POST /attendance/clock` | `ATTENDANCE_SELF` | Toggle daily check-in (`PRESENT`) -> check-out (compute decimal `hours`). Block 2nd clock-out same day. Notify `['HR', 'ADMIN']` + self (`CHECK_IN` / `CHECK_OUT`). |
| `GET /leaves` | Authenticated | Return all (division-filtered) if `LEAVE_APPROVE`, else strictly `userId === req.user.id`. |
| `POST /leaves` | `LEAVE_REQUEST` | Create `PENDING` leave; notify `['HR', 'ADMIN', 'FOUNDER']` (`category: 'APPROVAL'`, `link: '/approvals'`). |
| `PATCH /leaves/:id/review` | `LEAVE_APPROVE` (or self for `CANCELLED`) | Update status (`APPROVED | REJECTED | CANCELLED`), save `reviewerComment`, notify applicant (`recipientUserIds`) + `HR`/`ADMIN`/`FOUNDER`, audit `LEAVE_<DECISION>`. |

### 5.4 Payroll Lifecycle & Payout Portal
| Method & Path | Permission | Server Calculation & Integrity Rules |
|---|---|---|
| `GET /payrolls` | Authenticated | `STAFF`/`ADMIN` -> own `staffId` only; `PAYOUT` -> `['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD']`; `HR`/`FOUNDER` -> all (division-filterable). |
| `POST /payrolls` | `PAYROLL_DRAFT` | Server computes `calculateNetPayable(...)`; prevent duplicate active cycle for `(staffId, month, year)`; set `FOUNDER_REVIEW` or `HR_DRAFT`; notify `FOUNDER` (`APPROVAL`, `/approvals`) if submitted for review; audit `PAYROLL_DRAFT_CREATED`. |
| `PATCH /payrolls/:id/status` | `PAYROLL_DRAFT` (to `FOUNDER_REVIEW`) or `PAYROLL_APPROVE` (approve/hold/reject) | Reject modifications if `status === 'PAID'`. Enforce `FOUNDER` only for `FOUNDER_APPROVED`, `READY_FOR_PAYOUT`, `ON_HOLD`, `REJECTED`. Notify `PAYOUT`, `HR`, `FOUNDER`, and `[staffId]`. |
| `POST /payrolls/:id/disburse` | `PAYOUT_DISBURSE` | Require non-empty `transactionId` (uppercase); require `status` in `['FOUNDER_APPROVED', 'READY_FOR_PAYOUT']`; block duplicate `transactionId` across all records; set `PAID`, `paidBy`, `paidAt`; notify `FOUNDER`, `HR`, `PAYOUT`, `[staffId]` (`COMPLETE`); audit `SALARY_PAID`. |

### 5.5 Workspaces, Kanban Tasks & Unified Approvals
| Method & Path | Permission | Behavior |
|---|---|---|
| `GET /workspaces` & `GET /workspaces/:id` | `WORKSPACE_READ` | Enforce `canAccessDivision` and (`STAFF` -> `memberIds.includes(user.id)`). |
| `POST /workspaces` | `WORKSPACE_MANAGE` | Enforce `canAccessDivision(actor, division)`; notify `memberIds` + `FOUNDER`/`ADMIN` (`CREATE`); audit `WORKSPACE_CREATED`. |
| `PATCH /workspaces/:id` | `FOUNDER`, `ADMIN`, or `ws.teamLeaderId === user.id` | Update `stage`, `status`, `deadline`, `teamLeaderId`, `memberIds`; notify squad + `FOUNDER`/`ADMIN` (`COMPLETE` if `COMPLETED`, else `STATUS`); audit `WORKSPACE_UPDATED`. |
| `POST /tasks` | `TASK_MANAGE` | Create task, recompute `ws.progressPercent`, notify assignee + team leader + `ADMIN`/`FOUNDER` (`CREATE`). |
| `PATCH /tasks/:id/status` | `TASK_UPDATE` / Reviewer | Recompute `ws.progressPercent`. **Review Gate**: If `!isReviewer` (`FOUNDER`/`ADMIN`/`ws.teamLeaderId`), block direct jump to `DONE` AND block `TODO -> REVIEW` AND block reopening `DONE`. On `REVIEW`, set `reviewStatus: 'PENDING_REVIEW'` & notify reviewers (`APPROVAL`, `/approvals`). |
| `POST /tasks/:id/review` | `FOUNDER`, `ADMIN`, or `ws.teamLeaderId === user.id` | `decision: 'APPROVED' | 'REVISION'`. Approved -> `DONE` (`COMPLETE` notification + `TASK_APPROVED` audit); Revision -> `IN_PROGRESS` + `REVISION_REQUIRED` (`STATUS` notification + audit). Recompute `ws.progressPercent`. |
| `POST /tasks/:id/comments` | `WORKSPACE_READ` (member/admin/founder) | Append comment & activity history entry. |
| `GET /approvals/queue` | `canAccessApprovalsHub` | Aggregated endpoint returning pending items across Tasks (`REVIEW`), Library (`PENDING_APPROVAL`), Leaves (`PENDING`), Payrolls (`FOUNDER_REVIEW`), Quotations (`PENDING_FOUNDER`), Releases (`!founderReleaseApproved`), and recent Approval History — pre-filtered by user's role & division! |

### 5.6 Modular & Mobile Library + File Storage
| Method & Path | Permission | Behavior |
|---|---|---|
| `GET /library` & `GET /library/:id` | `LIBRARY_READ_AUTHORIZED` | Enforce `canAccessDivision`. Non-published items visible only to `authorId`, `ADMIN`, and `FOUNDER`. |
| `POST /library` | `LIBRARY_SUBMIT` or `LIBRARY_MANAGE` | Accept `FOLDER_FILES` JSON/multipart OR `ZIP_PACKAGE` (`.zip` uploaded to R2, server inspects manifest & extracts previewable code text files). `FOUNDER` can auto-publish (`APPROVED`); non-Founder sets `isPublished: false`, `approvalStatus: 'PENDING_APPROVAL'` & notifies `FOUNDER`/`ADMIN` (`APPROVAL`, `/approvals`). |
| `POST /library/:id/review` | `LIBRARY_PUBLISH` (`FOUNDER`, `ADMIN`) | `APPROVED` (`isPublished: true`) or `REJECTED` with `comment`; notify author + division (`COMPLETE` / `STATUS`); audit. |
| `PATCH /library/:id/publish` | `LIBRARY_PUBLISH` | Toggle `isPublished`; notify & audit. |
| `GET /library/:id/download` | `LIBRARY_READ_AUTHORIZED` | Stream presigned R2 ZIP download or package `files[]` server-side via `jszip`; increment `usageCount`. |

### 5.7 Web Division (Client Intake, Quotations, Documents)
- `POST /web/intakes` (`FOUNDER`, `ADMIN`, `WEB STAFF`): Creates `ClientIntake` + auto-generates `DRAFT` `Workspace` (`CLIENT_WEB`, progress `10%`), notifies `FOUNDER`/`ADMIN` (`CREATE`), audits `CLIENT_INTAKE_CREATED`.
- `POST /web/quotations` (`QUOTATION_CREATE` / `QUOTATION_APPROVE`): Server recomputes `calculateQuotationTotals`; creates `PENDING_FOUNDER` quotation; notifies `FOUNDER`/`ADMIN` (`APPROVAL`, `/approvals`).
- `PATCH /web/quotations/:id/review` (`QUOTATION_APPROVE`): Sets `APPROVED | REJECTED`, `approvedBy`, `approvedAt`; notifies `FOUNDER`/`ADMIN`; audits.
- `POST /web/documents`, `POST /web/documents/:id/versions`, `PATCH /web/documents/:id/status` (`FOUNDER`, `ADMIN`, `WEB STAFF`): Manages versioned SRS/NDA/Contracts & triggers notifications.

### 5.8 Apps Division (Studio, Release Pipeline, 14-Day Testing, Margins, Squad Bonuses)
- `POST /apps` (`APP_MANAGE`): Creates `App` (with 5-stage default checklists) + initializes 14-day `ClosedTestingTracker`; notifies `APPS` division; audits.
- `PATCH /apps/:id/checklists/:stage/:itemId`: Toggles checklist item `done`.
- `PATCH /apps/:id/stage`: Moving to `LIVE` **requires** `RELEASE_APPROVE` (`FOUNDER`) **AND** `app.founderReleaseApproved === true`. Moving to `PLAY_REVIEW` sends `APPROVAL` notification linking `/approvals`.
- `POST /apps/:id/release-authorize` (`RELEASE_APPROVE`): Sets `founderReleaseApproved = true`, completes `PLAY_REVIEW` checklist, notifies `APPS` team (`COMPLETE`), audits `RELEASE_APPROVED`.
- `PATCH /apps/:id/closed-testing/day/:dayNumber` (`TESTING_MANAGE` / `APPS STAFF`): Logs daily testers (`activeTesters`, `optedInTesters`, `note`) & recomputes `retentionPercent`.
- `POST /apps/revenues` (`APP_MANAGE` / `FOUNDER`): Computes net margin via `calculateAppMargin` (supporting custom `platformFeeRatePercent` or `customPlatformFeesINR` override — never hardcoded 15%!). Syncs `app.monthlyRevenueINR` & `app.monthlyExpensesINR`.
- `POST /apps/bonuses/generate` (`BONUS_CONFIGURE` — `HR`, `FOUNDER`): Checks duplicate `(appId, month, year)`, resolves latest revenue + `ws.memberIds` active `STAFF`, computes `calculateSquadBonus`, checks threshold, inserts `AppBonus`, and **atomically attaches** `perMemberINR` to matching `HR_DRAFT` `Payroll` records (or creates new `HR_DRAFT`). Notifies squad + `HR`/`FOUNDER`; audits `APP_BONUS_GENERATED`.

### 5.9 Encrypted Credential Vault & Security Audit
- `GET /vault?division=WEB|APPS` (`VAULT_UNLOCK`): Returns metadata + `encryptedPreview` only (never plaintext).
- `POST /vault` (`VAULT_UNLOCK`): Encrypts `secretValue` with `aes-256-gcm` (`VAULT_MASTER_KEY_HEX`), stores `encryptedPreview` (`••••` + last 4 chars), audits `VAULT_ENTRY_ENCRYPTED`.
- `POST /vault/:id/reveal` (`VAULT_UNLOCK`, strict rate limit): Validates 6-digit `totpCode` via `otplib`, decrypts ciphertext in memory, appends to `revealHistory`, writes `VAULT_SECRET_REVEALED` audit log **without logging secretValue**, returns `{ id, secretValue }`.
- `DELETE /vault/:id` (`VAULT_UNLOCK`): Purges entry & audits `VAULT_ENTRY_DELETED`.
- `GET /audit-logs` (`AUDIT_READ` — `FOUNDER`, `ADMIN`): Paginated reverse-chronological filterable stream. No `PUT`/`PATCH`/`DELETE` endpoints exist for audit logs.

### 5.10 Notifications & Company Governance
- `GET /notifications`: Scoped server-side via `isNotificationForUser(ntf, req.user, division)`.
- `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `DELETE /notifications/:id`.
- `PUT /company/settings` (`SETTINGS_COMPANY` — `FOUNDER`): Updates branding, rates, policies, logo URL; notifies `['FOUNDER', 'ADMIN', 'HR']`; audits `COMPANY_SETTINGS_UPDATED`.
- `PUT /company/documents/:docKey` (`SETTINGS_COMPANY` — `FOUNDER`): Updates `about | privacy | terms | discipline`; audits `COMPANY_DOC_UPDATED`.
- `PUT /company/default-theme` (`FOUNDER` or `ADMIN`): Updates `defaultThemeConfig` for first-time visitors; audits `COMPANY_DEFAULT_THEME_SET`. Also expose public `GET /company/public-config` (returns only non-sensitive branding, `defaultThemeConfig`, and `legalAndDocs` so `/login` and `/about` render organization theme/logo before login!).

---

## 6. Central Calculation Engine Parity (`frontend/src/utils/calculations.js`)

Port [`frontend/src/utils/calculations.js`](frontend/src/utils/calculations.js) 1:1 into `backend/src/services/calculations.js` so server-side persistence and client previews never diverge:
- `calculateNetPayable`: `gross = baseAmount + bonuses + appMarginBonus + allowances`; `netPayable = Math.max(0, Math.round(gross - deductions))`
- `calculateQuotationTotals`: `subtotal = sum(qty * unitPrice)`; `discount = min(subtotal, round(PERCENT ? subtotal*val/100 : val))`; `taxableAmount = max(0, subtotal - discount)`; `tax = round(taxableAmount * taxPercent / 100)`; `totalINR = taxableAmount + tax`
- `calculateAppMargin`: `totalRevenue = admobINR + iapINR + otherRevenueINR`; `platformFeesINR = customOverride ?? round(iapINR * platformFeeRatePercent / 100)`; `netMarginINR = round(totalRevenue - totalExpenses)`
- `calculateSquadBonus`: Eligible only if `netMarginINR >= minMarginThresholdINR && squadMemberIds.length > 0`; `perMemberINR = Math.round(pool / squadMemberIds.length)`

---

## 7. Phased Backend Build & Verification Sequence

1. **Phase A — Foundation & Auth**: Express app + CORS/Helmet/Cookie middleware + Mongoose schemas + Seed script (`seedDatabase.js` matching `seedData.js`) + `/auth/login`, `/auth/2fa/verify`, `/auth/me`, `/company/public-config`.
2. **Phase B — People, Attendance, Leaves, Payroll & Payouts**: Implement employee scoping/salary masking, clock in/out, leaves, and atomic payroll/UTR disbursement checks inside MongoDB transactions.
3. **Phase C — Workspaces, Kanban Review Gate, Approvals & Notifications**: Implement `/workspaces`, `/tasks`, `/approvals/queue`, `pushNotification` helper, and `/notifications`.
4. **Phase D — Web & Apps Divisions + R2 Storage + Vault Encryption**: Wire Cloudflare R2 upload/download (`LibraryItem`, `Document`, avatars, logo), `Quotation`, `App`, `ClosedTesting`, `AppBonus`, and `aes-256-gcm` Vault reveal endpoints.
5. **Phase E — Verification & Cutover**:
   - Port all assertions from `verifyLogic.mjs`, `verifyCookies.mjs`, and `verifyWorkflows.mjs` to `vitest` + `supertest` hitting real Express routes + MongoDB.
   - Replace `stackyrService` calls in `frontend/src/services/mockServices/` (via an adapter checking `USE_MOCK_API` in `frontend/src/services/api.js`) with `apiClient` HTTP calls and update `DataContext.jsx` to `async`/`await` state hydration.
   - Verify end-to-end flows with `VITE_USE_MOCK_API=false` across all 5 roles (`FOUNDER`, `PAYOUT`, `HR`, `ADMIN`, `STAFF`).
