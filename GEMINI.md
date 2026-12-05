# GEMINI.md - Poultry Farm Management System Reference Index

> ⚠️ **STRICT AGENT RULES (MANDATORY)**:
> 1. **ALWAYS READ THIS FILE FIRST**: Under NO circumstances should an agent scan, list, or recursively search directories (`apps/api`, `apps/mobile`, etc.). All API routes, controllers, mobile screens, UI components, hooks, and services are fully indexed here. Read `GEMINI.md` to locate targets immediately.
> 2. **ALWAYS UPDATE THIS FILE ON MODIFICATIONS**: Whenever any file, route, controller, screen, component, hook, or service is added, renamed, modified, or removed, you MUST update this `GEMINI.md` file in the same turn to keep this index perfectly synchronized.

---

## 1. Backend API (`apps/api/src`)

### 1.1 Base & Health Endpoints (`apps/api/src/app.ts`)
| Route / Method | Controller / Handler | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /` | Inline Handler | Public | Returns service status, name, and current UTC server timestamp. |
| `GET /health` | Inline Handler | Public | System uptime health check endpoint for monitoring agents. |
| `GET /debug-version` | Inline Handler | Public | Returns debug build version string and database connection readiness flag. |

---

### 1.2 Authentication & User Management (`apps/api/src/routes/auth.routes.ts` -> `AuthController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/login` | `AuthController.login` | Public | Validates user credentials and returns JWT access and refresh tokens. |
| `POST /api/auth/refresh` | `AuthController.refresh` | Public | Issues a new access token using a valid refresh token. |
| `POST /api/auth/logout` | `AuthController.logout` | Authenticated | Revokes the current session refresh token and logs out the user. |
| `GET /api/auth/me` | `AuthController.me` | Authenticated | Fetches profile and assigned shed details for the currently logged-in user. |
| `POST /api/auth/users` | `AuthController.createUser` | Admin | Registers a new user account with assigned role (Admin/Worker) and shed. |
| `PUT /api/auth/users/:id` | `AuthController.updateUser` | Admin | Updates user name, role, active status, or assigned shed ID. |
| `DELETE /api/auth/users/:id` | `AuthController.deleteUser` | Admin | Deactivates or removes a user account from the system. |
| `POST /api/auth/reset-password` | `AuthController.resetPassword` | Admin | Resets a specific user account's password. |
| `GET /api/auth/users` | `AuthController.listUsers` | Admin | Lists all user accounts with roles and assigned shed details. |

---

### 1.3 Shed Management (`apps/api/src/routes/shed.routes.ts` -> `ShedController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/sheds` | `ShedController.getAllSheds` | Authenticated | Lists all farm sheds with capacity, active batch status, and assigned worker. |
| `GET /api/sheds/:id` | `ShedController.getShedById` | Shed Access | Retrieves full details, active flock, and environment metrics for a single shed. |
| `POST /api/sheds` | `ShedController.createShed` | Admin | Creates a new shed facility with name, dimensions, and bird capacity. |
| `PUT /api/sheds/:id` | `ShedController.updateShed` | Admin | Updates shed name, capacity, status, or assigned worker. |
| `DELETE /api/sheds/:id` | `ShedController.deleteShed` | Admin | Deactivates or deletes an empty shed facility. |

---

### 1.4 Flock / Batch Management (`apps/api/src/routes/batch.routes.ts` -> `BatchController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/batches` | `BatchController.getAllBatches` | Authenticated | Lists all flock batches with status filter (active or closed). |
| `GET /api/batches/:id` | `BatchController.getBatchById` | Authenticated | Retrieves detailed statistics, days old, bird count, and FCR for a flock. |
| `POST /api/batches` | `BatchController.createBatch` | Admin | Places a new flock into a shed with breed, chick count, cost, and supplier. |
| `PUT /api/batches/:id` | `BatchController.updateBatch` | Admin | Updates flock metadata, expected harvest date, or notes. |
| `POST /api/batches/:id/close` | `BatchController.closeBatch` | Admin | Closes a flock batch recording final bird count, total revenue, and close notes. |

---

### 1.5 Daily Shed Records (`apps/api/src/routes/dailyRecord.routes.ts` -> `DailyRecordController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/daily-records` | `DailyRecordController.getDailyRecords` | Authenticated | Lists paginated daily logs filtered by batch ID, shed ID, and date range. |
| `GET /api/daily-records/today/:shedId?`| `DailyRecordController.getTodayRecord` | Shed Access | Fetches or prepares today's daily record for the worker's assigned shed. |
| `POST /api/daily-records` | `DailyRecordController.createDailyRecord` | Shed Access | Submits daily mortality (day/night), feed consumed, water, and temperature. |
| `PUT /api/daily-records/:id` | `DailyRecordController.updateDailyRecord` | Shed Access | Edits an existing daily record if currently unlocked. |
| `POST /api/daily-records/:id/unlock` | `DailyRecordController.unlockDailyRecord` | Admin | Unlocks a previously locked daily log so a worker can amend values. |
| `POST /api/daily-records/import-history`| `DailyRecordController.importHistoricalRegister` | Admin | Bulk imports historical daily flock register logs from CSV/JSON. |

---

### 1.6 Weight Sampling (`apps/api/src/routes/weight.routes.ts` -> `WeightController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/weights` | `WeightController.getWeights` | Authenticated | Retrieves weekly bird sample weighings and calculated averages for a batch. |
| `POST /api/weights` | `WeightController.createWeight` | Shed Access | Records a 5-point weekly sample weighing (sample count, total kg, average g). |

---

### 1.7 Vaccinations & Medications (`apps/api/src/routes/vaccine.routes.ts` -> `VaccineController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/vaccinations/templates` | `VaccineController.getTemplates` | Authenticated | Retrieves standard flock vaccination and medication schedule templates. |
| `POST /api/vaccinations/templates` | `VaccineController.createTemplate` | Admin | Creates a reusable vaccination schedule template with target days and dosage. |
| `GET /api/vaccinations/tasks` | `VaccineController.getTasks` | Authenticated | Lists pending and completed vaccination schedule tasks for a batch. |
| `POST /api/vaccinations/tasks/:id/complete`| `VaccineController.completeTask` | Shed Access | Marks a scheduled vaccination or medication task as administered and completed. |
| `GET /api/vaccinations/medicines` | `VaccineController.getMedicineRecords` | Authenticated | Lists medicine and water treatment administration records for a flock. |
| `GET /api/vaccinations/medicines/yesterday`| `VaccineController.getYesterdayMedicines` | Authenticated | Retrieves yesterday's medicine entry for quick 1-click duplication by worker. |
| `GET /api/vaccinations/medicines/autocomplete-names`| `VaccineController.getAutocompleteNames` | Authenticated | Returns unique previously entered medicine names for UI search suggestions. |
| `GET /api/vaccinations/medicines/daily-sheet`| `VaccineController.getDailyMedicineSheet`| Authenticated | Retrieves the structured daily medicine administration log sheet. |
| `POST /api/vaccinations/medicines/daily-sheet`| `VaccineController.createDailyMedicineSheet`| Shed Access | Submits a multi-line daily medicine administration log sheet. |
| `POST /api/vaccinations/medicines` | `VaccineController.createMedicineRecord`| Shed Access | Logs an individual medicine, antibiotic, or vitamin administration entry. |

---

### 1.8 Feed Inventory & Transfers (`apps/api/src/routes/feed.routes.ts` -> `FeedController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/feed/stock` | `FeedController.getStock` | Authenticated | Retrieves current warehouse feed stock breakdown by feed type and brand. |
| `GET /api/feed/purchases` | `FeedController.getPurchases` | Admin | Lists feed procurement purchase invoices and received bag counts. |
| `POST /api/feed/purchases` | `FeedController.createPurchase` | Admin | Records incoming feed delivery with bags, rate per bag, and supplier name. |
| `GET /api/feed/issues` | `FeedController.getIssues` | Authenticated | Lists history of feed dispatches delivered to farm sheds (scoped to assigned shed for workers). |
| `POST /api/feed/issues` | `FeedController.createIssue` | Admin | Dispatches feed bags from the main godown to a specific shed. |
| `GET /api/feed/reconciliation` | `FeedController.getReconciliation` | Admin | Reconciles purchased, issued, and consumed feed to calculate godown shrinkage. |
| `POST /api/feed/transfers` | `FeedController.createTransfer` | Admin | Records an inter-shed feed transfer from one shed to another. |
| `GET /api/feed/transfers` | `FeedController.getTransfers` | Authenticated | Lists historical log of feed transfers between sheds (scoped to assigned shed for workers). |
| `GET /api/feed/party-ledger` | `FeedController.getPartyLedger` | Admin | Retrieves feed supplier accounts, purchase bills, payments, and balances. |

---

### 1.9 Non-Feed Inventory (`apps/api/src/routes/inventory.routes.ts` -> `InventoryController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/inventory` | `InventoryController.getItems` | Admin | Lists farm equipment, tools, drinkers, feeders, brooders, and consumables. |
| `POST /api/inventory` | `InventoryController.createItem` | Admin | Creates a new inventory asset item with category, quantity, and unit. |
| `PUT /api/inventory/:id` | `InventoryController.updateItem` | Admin | Updates inventory item quantity, physical condition, or location. |
| `DELETE /api/inventory/:id` | `InventoryController.deleteItem` | Admin | Deletes an inventory asset record. |

---

### 1.10 Expenses (`apps/api/src/routes/expense.routes.ts` -> `ExpenseController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/expenses` | `ExpenseController.getExpenses` | Authenticated | Lists operational expenses filtered by batch, category, and date range. |
| `POST /api/expenses` | `ExpenseController.createExpense` | Authenticated | Records an operating expense (chicks, sawdust, diesel, repairs, wages, misc). |
| `PUT /api/expenses/:id` | `ExpenseController.updateExpense` | Authenticated | Modifies an existing expense record. |
| `DELETE /api/expenses/:id` | `ExpenseController.deleteExpense` | Authenticated | Deletes an expense entry. |

---

### 1.11 Sales & Harvesting Liftings (`apps/api/src/routes/sale.routes.ts` -> `SaleController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/sales` | `SaleController.getSales` | Admin | Lists bird sales and harvesting liftings with weights and amounts. |
| `POST /api/sales` | `SaleController.createSale` | Admin | Records a bird lifting sale with crate counts, gross/tare/net weight, and rate. |
| `PUT /api/sales/:id` | `SaleController.updateSale` | Admin | Updates a sale's date, flock, weight, rate, or notes and recalculates totals. |
| `DELETE /api/sales/:id` | `SaleController.deleteSale` | Admin | Deletes a bird sale record. |
| `POST /api/sales/payment` | `SaleController.recordBuyerPayment` | Admin | Records cash or bank payment received against a bird buyer's outstanding account. |
| `PUT /api/sales/payment/:id` | `SaleController.updateBuyerPayment` | Admin | Updates a buyer payment's date, amount, or notes and adjusts linked sale balance. |
| `DELETE /api/sales/payment/:id` | `SaleController.deleteBuyerPayment` | Admin | Deletes a buyer payment record and adjusts linked sale balance. |
| `GET /api/sales/ledger/:buyerName` | `SaleController.getBuyerLedger` | Admin | Retrieves full transaction statement and outstanding balance for a bird buyer. |
| `GET /api/sales/consistency/:batchId`| `SaleController.getLiftingConsistency` | Admin | Audits lifting vehicle weights against flock sample weights to detect anomalies. |

---

### 1.12 Staff & Wages (`apps/api/src/routes/staff.routes.ts` -> `StaffController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/staff` | `StaffController.getStaff` | Admin | Lists farm staff members, contact numbers, and monthly salary baselines. |
| `POST /api/staff` | `StaffController.createStaff` | Admin | Adds a new staff member profile with monthly salary and hire date. |
| `PUT /api/staff/:id` | `StaffController.updateStaff` | Admin | Updates staff profile, active status, contact info, or salary. |
| `POST /api/staff/attendance` | `StaffController.recordAttendance` | Admin | Logs daily attendance status (Present, Absent, Half-Day, Leave) for workers. |
| `GET /api/staff/attendance` | `StaffController.getAttendance` | Admin | Retrieves staff attendance records across a date range. |
| `POST /api/staff/advances` | `StaffController.createAdvance` | Admin | Records a cash salary advance given to a worker. |
| `GET /api/staff/wages` | `StaffController.getWageSummary` | Admin | Computes monthly wage payouts factoring attendance days and advance deductions. |

---

### 1.13 Dashboard (`apps/api/src/routes/dashboard.routes.ts` -> `DashboardController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/dashboard` | `DashboardController.getAdminDashboard` | Admin | Aggregates farm-wide KPIs (birds, mortality %, FCR, stock, revenue, net profit). |

---

### 1.14 Alerts & Audit Sweeps (`apps/api/src/routes/alert.routes.ts` -> `AlertController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/alerts` | `AlertController.getAlerts` | Authenticated | Lists active and resolved anomaly alerts (mortality, feed, vaccines). |
| `POST /api/alerts/:id/resolve` | `AlertController.resolveAlert` | Admin | Marks an active alert as resolved with admin resolution notes. |
| `POST /api/alerts/sweep` | `AlertController.triggerSweep` | Admin | Manually triggers an automated farm-wide audit sweep to check thresholds. |

---

### 1.15 Reports & Analytics (`apps/api/src/routes/report.routes.ts` -> `ReportController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/reports/batch/:id` | `ReportController.getBatchReport` | Admin | Generates comprehensive flock performance and financial profitability report. |
| `GET /api/reports/batch/:id/csv` | `ReportController.getBatchCSV` | Admin | Exports complete flock lifecycle daily metrics as downloadable CSV. |
| `GET /api/reports/weekly-summary/:batchId` | `ReportController.getWeeklySummary` | Admin | Calculates 7-day rolling performance metrics for a specific batch. |
| `GET /api/reports/daily-register/:batchId/csv` | `ReportController.exportDailyRegisterCSV` | Admin | Streams daily register audit logs as a downloadable CSV. |
| `GET /api/reports/weekly-summary/:batchId/csv` | `ReportController.exportWeeklySummaryCSV` | Admin | Streams 7-day weekly summary audit data as CSV. |
| `GET /api/reports/daily-register/:batchId/html`| `ReportController.exportDailyRegisterHTML`| Admin | Generates printable, formatted HTML daily register audit sheet. |
| `GET /api/reports/weekly-summary/:batchId/html`| `ReportController.exportWeeklySummaryHTML`| Admin | Generates printable, formatted HTML weekly summary report sheet. |
| `GET /api/reports/feed-party-ledger` | `ReportController.getFeedPartyLedger` | Admin | Generates feed supplier purchase, payment, and balance ledger report. |
| `GET /api/reports/sheds` | `ReportController.getShedComparison` | Admin | Compares performance metrics (mortality, FCR, cost) across multiple sheds. |
| `GET /api/reports/feed` | `ReportController.getFeedReport` | Admin | Summarizes feed consumption, conversion rates, and shrinkage across batches. |
| `GET /api/reports/expenses` | `ReportController.getExpenseReport` | Admin | Categorizes and aggregates all operational farm expenses. |
| `GET /api/reports/sales` | `ReportController.getSalesLedgerReport` | Admin | Aggregates bird liftings, gross revenue, and outstanding buyer balances. |
| `GET /api/reports/wages` | `ReportController.getWagesReport` | Admin | Summarizes staff salary expenditures, attendance deductions, and advances. |

---

### 1.16 Settings (`apps/api/src/routes/settings.routes.ts` -> `SettingsController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/settings` | `SettingsController.getSettings` | Authenticated | Retrieves global farm settings (growth cycle days, bag kg, alert thresholds). |
| `PUT /api/settings` | `SettingsController.updateSettings` | Admin | Updates global farm configuration thresholds and operational defaults. |

---

### 1.17 Offline Sync (`apps/api/src/routes/sync.routes.ts` -> `SyncController`)
| Route / Method | Controller Method | Auth / Access | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `POST /api/sync` | `SyncController.sync` | Authenticated | Ingests batched offline mutation queue from mobile devices and resolves state. |

---

### 1.18 API Services & Middleware (`apps/api/src/services`, `apps/api/src/middleware`, `apps/api/src/config`)
- `services/alertService.ts`: Evaluates mortality spikes, low feed thresholds, and overdue vaccinations to generate system alerts.
- `services/auditService.ts`: Runs anomaly detection comparing lifting weights with sample weights and flags missing daily entries.
- `services/batchService.ts`: Calculates flock metrics including current age, surviving birds, cumulative mortality %, and FCR.
- `services/cronService.ts`: Sets up node-cron automated background tasks for periodic health sweeps and reminder triggers.
- `services/reportService.ts`: Aggregates reporting data models, formats CSV streams, and compiles HTML printable templates.
- `services/syncService.ts`: Merges offline mutation packets, validates timestamps, and updates database records idempotently.
- `middleware/auth.ts`: Validates JWT Bearer tokens, attaches user payload to `req.user`, and rejects unauthorized requests.
- `middleware/rbac.ts`: Enforces role-based permissions (`requireAdmin`, `requireWorker`, `requireShedAccess`).
- `middleware/validate.ts`: Validates request body, query, or path parameters against shared Zod schemas.
- `middleware/errorHandler.ts`: Central Express error handling middleware converting exceptions into standard JSON error bodies.
- `middleware/requestLogger.ts`: Logs HTTP method, URL, status code, and response time to standard output.
- `config/postgres.ts`: Manages Neon Serverless PostgreSQL connection pool and table migration setups.
- `config/neonModel.ts`: Parameterized SQL query helper executing direct statements against Neon Postgres.

---

## 2. Mobile App (`apps/mobile`)

### 2.1 Navigation & Screens (`apps/mobile/app`)

#### Root Group (`apps/mobile/app/`)
| File Path | Route | UI Text / Headers | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `app/index.tsx` | `/` | — | Initial route that checks auth state and redirects to `/(admin)/dashboard`, `/(worker)/today`, or `/(auth)/login`. |
| `app/_layout.tsx` | Root Layout | — | Top-level layout providing QueryClient, toast container, sync banner, and Stack navigation. |
| `app/+html.tsx` | Web Shell | "Broiler Farm Manager" | Web-only HTML document wrapper configuring viewport meta tags and background styling. |

#### Auth Group (`apps/mobile/app/(auth)/`)
| File Path | Route | UI Text / Headers | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `app/(auth)/_layout.tsx` | `/(auth)` Layout | — | Stack layout for authentication screens with hidden headers. |
| `app/(auth)/login.tsx` | `/(auth)/login` | "Al-Razaq Broiler Farm", "Sign In", "Username", "Password", "Test Connection" | User login screen supporting credential entry, server URL configuration, and connection test. |

#### Admin Group (`apps/mobile/app/(admin)/`)
| File Path | Route | UI Text / Headers | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `app/(admin)/_layout.tsx` | `/(admin)` Layout | "Dashboard", "Flocks", "Register", "Feed", "Sales", "Expenses", "Staff", "Reports", "Alerts", "Sheds", "Items", "Users", "Settings" | Admin navigation layout containing header bar, language toggle (EN/UR), and main navigation drawer/tabs. |
| `app/(admin)/dashboard.tsx` | `/(admin)/dashboard` | "Dashboard", "+ New Batch", "+ Record Sale", "Reports", "Total Birds", "Mortality Rate", "FCR", "Feed Stock", "Net Profit" | Executive dashboard displaying live KPIs, quick action shortcuts, shed health cards, and recent activity. |
| `app/(admin)/alerts/index.tsx` | `/(admin)/alerts` | "System Alerts & Audit Sweeps", "Run Audit Sweep", "Mark Resolved", "Audit Complete" | Alert manager displaying active farm anomaly alerts and allowing manual trigger of audit sweeps. |
| `app/(admin)/batches/index.tsx` | `/(admin)/batches` | "Flock Batches", "+ Place New Flock", "View Details & Manage", "Active Flocks", "Closed Batches" | Flock directory listing active and archived flocks with age, bird counts, and mortality metrics. |
| `app/(admin)/batches/create.tsx`| `/(admin)/batches/create` | "Place New Flock", "Shed Selection", "Flock Number", "Chicks Placed", "Breed", "Supplier", "Placement Date" | Form for placing a new chick flock in a shed with breed selection and supplier purchase details. |
| `app/(admin)/batches/[id].tsx` | `/(admin)/batches/:id` | "Batch Details", "Days Old", "Remaining Birds", "Close Batch", "Total Sale Revenue", "Close Notes" | Flock lifecycle screen showing detailed performance stats, flock editing, and batch closure form. |
| `app/(admin)/daily-records/index.tsx`| `/(admin)/daily-records` | "Daily Records Register", "Unlock Record", "Confirm Unlock", "Mortality", "Feed Consumed", "Water" | Register view of all daily logs across sheds with filter options and admin unlock capability. |
| `app/(admin)/expenses/index.tsx`| `/(admin)/expenses` | "Expense Register", "+ Record Expense", "Category", "Amount (Rs.)", "Paid To", "Hide All / Unhide All", "Hide Rs." | Farm expenditure tracker with monthly collapsible sections (hide/unhide), privacy amount masking, category filter, and receipt notes. |
| `app/(admin)/feed/index.tsx` | `/(admin)/feed` | "Feed Management", "Purchase Feed", "Issue Feed to Shed", "Transfer Feed", "Stock Reconciliation", "Party Ledger" | Feed inventory manager tracking godown bags, supplier purchases, shed dispatches, and inter-shed transfers. |
| `app/(admin)/inventory/index.tsx`| `/(admin)/inventory` | "Inventory & Equipment", "+ Add Item", "Save Item", "Item Name", "Quantity", "Condition", "Location" | Equipment and non-feed asset manager tracking tools, drinkers, feeders, and brooders. |
| `app/(admin)/reports/index.tsx` | `/(admin)/reports` | "Reports & Analytics", "Batch Performance", "Daily Register CSV", "Weekly Summary CSV", "Export HTML", "Import CSV" | Analytical reporting hub for downloading CSV/HTML summaries and bulk importing historical CSV register logs. |
| `app/(admin)/sales/index.tsx` | `/(admin)/sales` | "Sales & Lifting Register", "+ Record Lifting/Sale", "Record Buyer Payment", "Buyer Ledger", "Crates", "Net Weight" | Bird sales and harvesting register for recording liftings, vehicle weights, and tracking buyer payments. |
| `app/(admin)/settings/index.tsx`| `/(admin)/settings` | "Farm Settings", "Activate Routine Reminders", "Test Emergency Alert", "Standard Growth Days", "Mortality Threshold" | System settings screen for configuring growth cycle defaults, feed bag weights, and push alert schedules. |
| `app/(admin)/sheds/index.tsx` | `/(admin)/sheds` | "Sheds & Facilities", "+ Add New Shed", "Capacity", "Assigned Worker", "Active Flock" | Facility manager listing farm sheds, bird capacities, currently assigned workers, and active flocks. |
| `app/(admin)/sheds/[id].tsx` | `/(admin)/sheds/:id` | "Shed Overview", "Contact In-Charge", "+ Place New Flock in this Shed", "Dimensions", "Ventilation" | Detailed shed profile displaying facility specs, assigned worker phone contact, and active batch overview. |
| `app/(admin)/staff/index.tsx` | `/(admin)/staff` | "Staff Management", "Record Attendance", "Give Salary Advance", "Wage Summary", "Base Salary", "Present/Absent" | Staff management screen for recording daily attendance, issuing salary advances, and viewing net wage payouts. |
| `app/(admin)/users/index.tsx` | `/(admin)/users` | "User Management", "Add Worker / User", "Worker Shed Assignment", "Reset Password", "Role Selection" | User administration screen for managing login accounts, changing passwords, and assigning workers to sheds. |

#### Worker Group (`apps/mobile/app/(worker)/`)
| File Path | Route | UI Text / Headers | 1-Line Summary |
| :--- | :--- | :--- | :--- |
| `app/(worker)/_layout.tsx` | `/(worker)` Layout | "Today / Aaj", "Daily / Rozana", "Vaccines / Teekay", "Ledger / Khata", "Weight / Wazan" | Worker tab layout with bilingual bottom tabs, header showing assigned shed, date, and sync status. |
| `app/(worker)/today.tsx` | `/(worker)/today` | "Today's Overview", "Assigned Shed", "Flock Day", "Daily Entry Status", "Vaccine Due Alert", "Quick Entry" | Worker home screen showing today's progress, flock age, pending tasks, and quick entry action buttons. |
| `app/(worker)/daily-entry.tsx` | `/(worker)/daily-entry` | "Daily Farm Register (Rozana Register)", "Day/Night Mortality", "Feed Bags", "Water Intake (L)", "Min/Max Temp" | Daily submission form for recording mortality, feed consumed, water, and temperature with offline auto-save. |
| `app/(worker)/history.tsx` | `/(worker)/history` | "Feed Received & In-Out Khata (Borian & Kharcha Khata)", "Feed In", "Transfer", "Worker Kharcha", "Hide All / Unhide All", "Hide Amounts", "Hidden Entries Archive" | Worker feed ledger and petty expense khata with collapsible monthly sections (hide/unhide accordion), amount privacy masking, item-level hide/unhide archive, and offline sync. |
| `app/(worker)/vaccinations.tsx`| `/(worker)/vaccinations` | "Vaccination & Medicine Log (Teekay Aur Dawai)", "Scheduled Tasks", "Daily Medicine Sheet", "Copy Yesterday" | Vaccination log screen for completing scheduled vaccines, logging vitamins, and duplicating yesterday's doses. |
| `app/(worker)/weight.tsx` | `/(worker)/weight` | "Weekly Weight Sampling (Haftawar Wazan)", "1st/2nd/3rd Week", "5-Point Sampling", "Average Weight vs Standard" | Guided weekly flock sample weighing tool calculating average weight across 5 points and comparing to breed standard. |

---

### 2.2 Mobile UI Components (`apps/mobile/src/components/ui/`)
| Component File | Export Name | 1-Line Summary & UI Usage |
| :--- | :--- | :--- |
| `Badge.tsx` | `Badge` | Pill tag indicating status, category, or severity with color variants (`default`, `success`, `warning`, `danger`, `info`). |
| `Button.tsx` | `Button` | Interactive touchable button with primary, secondary, outline, and danger styles, icon, and loading spinner. |
| `Card.tsx` | `Card` | Card container providing rounded corners, padding, elevation, and consistent theme surface background. |
| `DatePickerModal.tsx`| `DatePickerModal` | Platform-adaptive calendar modal dialog for selecting dates across iOS, Android, and Web. |
| `EmptyState.tsx` | `EmptyState` | Empty placeholder view showing an illustration/icon, explanatory message, and optional action button. |
| `Input.tsx` | `Input` | Text and numeric input field with label, placeholder, helper text, and validation error styling. |
| `LoadingScreen.tsx` | `LoadingScreen` | Full-screen or centered loading state indicator with poultry theme activity spinner. |
| `StatCard.tsx` | `StatCard` | KPI statistic card rendering large numeric values, title labels, status colors, and optional sub-labels. |
| `SyncStatusBanner.tsx`| `SyncStatusBanner` | Sticky status bar indicating online/offline network connectivity and pending unsynced queue item count. |
| `Toast.tsx` | `ToastContainer` | Animated floating notification snackbar displaying auto-dismissing success, error, or warning toasts. |
| `index.ts` | Barrel Export | Re-exports all UI component primitives for clean, unified import statements. |

---

### 2.3 Mobile Services, Hooks, Stores & DB (`apps/mobile/src/`)
| File Path | Primary Export | 1-Line Summary |
| :--- | :--- | :--- |
| `src/api/client.ts` | `apiClient`, `initApiBaseUrl` | Axios/fetch client configured with auth header interceptors, base URL resolution, and error handling. |
| `src/db/offlineStore.ts` | `offlineStore` | AsyncStorage offline storage engine persisting uncommitted daily entries, feeds, weights, and sync queues. |
| `src/hooks/useNotifications.ts`| `useNotifications` | React hook managing push notification tokens, notification permission grants, and incoming tap handlers. |
| `src/services/farmCatalogService.ts`| `farmCatalogService` | Provides standard breed target weights and FCR performance curves (Cobb 500, Ross 308, Hubbard). |
| `src/services/feedBrandService.ts`| `feedBrandService` | Manages feed brand presets, default 50kg bag weights, and feed classification types. |
| `src/services/notificationService.ts`| `notificationService` | Configures and dispatches local scheduled reminders and urgent mortality push notifications. |
| `src/store/useAuthStore.ts` | `useAuthStore` | Zustand store managing JWT authentication tokens, user role (ADMIN/WORKER), and assigned shed ID. |
| `src/store/useSyncStore.ts` | `useSyncStore` | Zustand store tracking online connectivity status, sync progress, and pending mutation queue counts. |
| `src/store/useToastStore.ts` | `useToastStore` | Zustand store controlling global toast messages, alert severity, and display duration. |
| `src/i18n/index.ts` | `t`, `tx`, `setLanguage` | Internationalization engine providing English (`en.json`) and Roman Urdu (`ur.json`, `translations.ts`) strings. |
| `src/theme/index.ts` | `theme`, `colors`, `spacing` | Visual design system specifying color palette (primary green, alert reds, neutral darks) and spacing scales. |
| `src/utils/shedHelper.ts` | `resolveWorkerShed` | Dynamically resolves worker `shedId`, `shedName` (for any shed number), and `isShed1` flag from user/auth state. |

---

### 2.4 Worker Today Components & Modals (`apps/mobile/src/components/worker/today/`)
| Component File | Primary Exports | 1-Line Summary & UI Usage |
| :--- | :--- | :--- |
| `types.ts` | `DailyRegisterRow`, `FeedEntry`, `ChoozaEntry`, `DoctorContactItem`, `MedicalGuideItem`, `MortalityReasonItem`, `DeleteTarget`, `MORTALITY_REASONS`, `INITIAL_*` | TypeScript interfaces and mock/initial data fixtures matching physical notebook flock registers. |
| `helpers.ts` | `getTodayISO`, `calculateFlockDay`, `isoToFormattedDate`, `formattedDateToISO`, `time24To12` | Pure date manipulation, flock age calculation, and 12h/24h time format conversion utilities. |
| `modalStyles.ts` | `modalStyles` | Reusable modal overlays, headers, inputs, action buttons, and calculator summary block styles. |
| `sectionStyles.ts` | `sectionStyles` | Screen, card, table, KPI header, and section switcher styles for worker today views. |
| `styles/todayStyles.ts` | `styles` | Dedicated extracted styles for worker today screen (container, portionWrapper, and screen-level inputs). |
| `FormField.tsx` | `FormField` | Accessible 2px border boxed text input with dynamic focus highlighting and custom label header. |
| `DateSelector.tsx` | `DateSelector` | Selectable calendar picker trigger button opening the visual touch CalendarPickerModal. |
| `CalendarPickerModal.tsx` | `CalendarPickerModal` | Visual month-grid calendar dialog for instant touch date selection with zero keyboard entry. |
| `TimePickerModal.tsx` | `TimePickerModal` | Digital time picker dialog featuring quick presets, AM/PM shift selector, and hour/minute grids. |
| `AddDoctorModal.tsx` | `AddDoctorModal` | Form modal for registering new veterinary doctor contacts into the farm medical directory. |
| `AddMedicineModal.tsx` | `AddMedicineModal` | Form modal for logging new disease diagnoses, prescribed medicines, dosages, and optional costs. |
| `MortalityReasonModal.tsx`| `MortalityReasonModal` | Modal list for selecting standardized mortality causes (Heat Stress, CRD, E.Coli, etc.) or custom reason. |
| `DeleteConfirmModal.tsx` | `DeleteConfirmModal` | High-visibility warning dialog confirming irreversible row deletion for feed, chick, or doctor records. |
| `EditFeedModal.tsx` | `EditFeedModal` | Dialog for amending historical feed logs, bag counts, incoming stock, and brand selections. |
| `EditChoozaModal.tsx` | `EditChoozaModal` | Dialog for updating chick logs, day/night mortality numbers, cull counts, and death reasons. |
| `EditDoctorModal.tsx` | `EditDoctorModal` | Dialog for modifying doctor name, phone contact, specialty, or clinic consultation hours. |
| `EditMedicineModal.tsx` | `EditMedicineModal` | Dialog for editing existing disease treatment plans, instructions, and attending doctor details. |
| `handlers/saveHandlers.ts` | `useSaveHandlers` | Custom hook handling daily feed, chick flock, veterinary doctor, and medicine log persistence and offline sync. |
| `handlers/deleteHandlers.ts` | `useDeleteHandlers` | Custom hook handling deletion state and execution for feed rows, chick rows, doctor contacts, and medical guide records. |
| `handlers/editHandlers.ts` | `useEditHandlers` | Custom hook managing full edit modal state, input fields, row updates, and doctor call actions. |
| `handlers/index.ts` | Barrel Export | Re-exports all today action handler hooks (`useSaveHandlers`, `useDeleteHandlers`, `useEditHandlers`). |
| `pdf/feedPdf.ts` | `exportFeedPdfHtml` | Generates printable landscape HTML report template for daily feed calculation and stock ledger. |
| `pdf/choozaPdf.ts` | `exportChoozaPdfHtml` | Generates printable landscape HTML report template for flock daily mortality and surviving bird counts. |
| `pdf/medicalPdf.ts` | `exportMedicalPdfHtml` | Generates printable HTML report template for veterinary doctor directory and medicine administration guide. |
| `pdf/index.ts` | Barrel Export | Re-exports all worker today printable PDF HTML generators (`exportFeedPdfHtml`, `exportChoozaPdfHtml`, `exportMedicalPdfHtml`). |
| `hooks/usePersistence.ts` | `usePersistence` | Custom hook managing persistent AsyncStorage keys, record loading, and saving for feed, chicks, and medical records. |
| `hooks/useFeedState.ts` | `useFeedState` | Custom hook encapsulating all daily feed calculation state, inputs, toggles, and live derived stock totals. |
| `hooks/useChoozaState.ts` | `useChoozaState` | Custom hook encapsulating all daily flock chick/mortality state, inputs, toggles, and surviving bird totals. |
| `hooks/index.ts` | Barrel Export | Re-exports all worker today state and persistence hooks (`usePersistence`, `useFeedState`, `useChoozaState`). |
| `index.ts` | Barrel Export | Clean barrel aggregator re-exporting all worker today types, helpers, inputs, modals, handler hooks, PDF generators, and state hooks. |

---

### 2.5 Worker History Components, Forms, Modals, Hooks, Handlers & Sections (`apps/mobile/src/components/worker/history/`)
| Component File | Primary Exports | 1-Line Summary & UI Usage |
| :--- | :--- | :--- |
| `types.ts` | `WorkerExpensePreset`, `WorkerCategoryDetail`, `WorkerExpenseItem` | TypeScript interfaces for worker expense presets, category definitions, and petty cash entries. |
| `helpers.ts` | `getWorkerCategoryDetails`, `toggleMonthCollapse`, `toggleAllMonths`, `toggleHideExpense` | Pure category styling helpers and month/item collapse and hide/unhide state management utilities. |
| `forms/FeedTransactionFormCard.tsx` | `FeedTransactionFormCard` | Collapsible form card for recording incoming feed deliveries (Stock IN) and inter-shed transfers (Stock OUT). |
| `forms/NewExpenseFormCard.tsx` | `NewExpenseFormCard` | Collapsible form card for logging petty cash expenses with 1-tap quick presets and category selector. |
| `forms/index.ts` | Barrel Export | Re-exports history entry form cards (`FeedTransactionFormCard`, `NewExpenseFormCard`). |
| `modals/EditExpenseModal.tsx` | `EditExpenseModal` | Modal dialog for editing existing petty cash expense amount, category, description, and paid-to recipient. |
| `hooks/useFeedTransactionState.ts` | `useFeedTransactionState`, `INITIAL_REAL_FEED_IN`, `INITIAL_REAL_FEED_OUT` | Encapsulates all feed stock IN/OUT transactions, available closing stock, form inputs, and bag totals. |
| `hooks/useExpenseState.ts` | `useExpenseState`, `WORKER_ROZMARRA_PRESETS`, `INITIAL_WORKER_EXPENSES` | Encapsulates petty cash expenses, CRUD form modals, filters, monthly grouping, privacy masking, and hidden archive. |
| `hooks/useDailyLogState.ts` | `useDailyLogState` | Encapsulates daily farm log history, offline cache fallbacks, loading, and refresh states. |
| `hooks/index.ts` | Barrel Export | Re-exports history state hooks (`useFeedTransactionState`, `useExpenseState`, `useDailyLogState`). |
| `handlers/saveHandlers.ts` | `useSaveHandlers` | Custom hook managing save execution for feed transactions (stock in/out) and daily petty cash expenses with offline sync. |
| `handlers/editDeleteHandlers.ts` | `useEditDeleteHandlers` | Custom hook managing open, update, and delete actions for petty cash expenses with API persistence. |
| `handlers/index.ts` | Barrel Export | Re-exports history action handler hooks (`useSaveHandlers`, `useEditDeleteHandlers`). |
| `sections/StockInSection.tsx` | `StockInSection` | Extracted JSX section for Stock IN tab displaying incoming feed table. |
| `sections/StockOutSection.tsx` | `StockOutSection` | Extracted JSX section for Stock OUT tab displaying outgoing feed table. |
| `sections/ExpenseSection.tsx` | `ExpenseSection` | Extracted JSX section for Roz-Marra Kharcha tab with KPI banner, filters, month accordions, and edit modal. |
| `sections/DailyLogSection.tsx` | `DailyLogSection` | Extracted JSX section for Daily Log tab displaying historical daily entry cards. |
| `sections/index.ts` | Barrel Export | Re-exports history tab section components (`StockInSection`, `StockOutSection`, `ExpenseSection`, `DailyLogSection`). |
| `index.ts` | Barrel Export | Unified barrel exporting worker history types, helpers, forms, hooks, handlers, sections, and EditExpenseModal. |

---

*Last Updated: 2026-11-29 — All backend routes and mobile screens/components verified and indexed.*
