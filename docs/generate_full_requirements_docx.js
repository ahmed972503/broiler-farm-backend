/**
 * Full Requirements Specification DOCX for testing.
 * Run: node docs/generate_full_requirements_docx.js
 */
const fs = require("fs");
const path = require("path");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  LevelFormat,
  BorderStyle,
} = require("docx");

const OUT = path.join(__dirname, "FULL_REQUIREMENTS_SPECIFICATION.docx");
const DATE = "17 December 2026";

function h1(t) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 140 },
    children: [new TextRun({ text: t, bold: true })],
  });
}
function h2(t) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    children: [new TextRun({ text: t, bold: true })],
  });
}
function h3(t) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 180, after: 80 },
    children: [new TextRun({ text: t, bold: true })],
  });
}
function p(t, opts = {}) {
  return new Paragraph({
    spacing: { after: 70 },
    children: [
      new TextRun({
        text: t,
        bold: !!opts.bold,
        italics: !!opts.italics,
        size: opts.size || 22,
      }),
    ],
  });
}
function bullet(t, level = 0) {
  return new Paragraph({
    numbering: { reference: "bullets", level },
    spacing: { after: 36 },
    children: [new TextRun({ text: t, size: 21 })],
  });
}
function req(id, text) {
  return new Paragraph({
    numbering: { reference: "reqs", level: 0 },
    spacing: { after: 40 },
    children: [
      new TextRun({ text: `${id} — `, bold: true, size: 21 }),
      new TextRun({ text: text, size: 21 }),
    ],
  });
}
function cell(text, opts = {}) {
  return new TableCell({
    width: { size: opts.w || 2340, type: WidthType.DXA },
    shading: opts.header
      ? { fill: "1F4E79" }
      : opts.must
        ? { fill: "FFF3E0" }
        : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
    },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: String(text ?? ""),
            bold: !!opts.header || !!opts.bold,
            color: opts.header ? "FFFFFF" : undefined,
            size: 18,
          }),
        ],
      }),
    ],
  });
}
function table(headers, rows, widths) {
  const w = widths || headers.map(() => Math.floor(9360 / headers.length));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    rows: [
      new TableRow({
        children: headers.map((h, i) => cell(h, { header: true, w: w[i] })),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            children: r.map((c, i) => {
              const o = c && typeof c === "object" && "t" in c;
              return cell(o ? c.t : c, { w: w[i], must: o && c.must, bold: o && c.bold });
            }),
          }),
      ),
    ],
  });
}

const numbering = {
  config: [
    {
      reference: "bullets",
      levels: [
        {
          level: 0,
          format: LevelFormat.BULLET,
          text: "•",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 360, hanging: 180 } } },
        },
        {
          level: 1,
          format: LevelFormat.BULLET,
          text: "○",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 180 } } },
        },
      ],
    },
    {
      reference: "reqs",
      levels: [
        {
          level: 0,
          format: LevelFormat.DECIMAL,
          text: "%1.",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 420, hanging: 280 } } },
        },
      ],
    },
  ],
};

async function main() {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: "Al-Barakah Broiler Farm",
          bold: true,
          size: 40,
          color: "1F4E79",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: "FULL REQUIREMENTS SPECIFICATION",
          bold: true,
          size: 32,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `For Complete Testing · ${DATE} · Version 1.0`,
          italics: true,
          size: 20,
        }),
      ],
    }),

    p(
      "Yeh document poori application ki requirements ek jagah rakhta hai taake har cheez requirements ke mutabiq test ho sake. Har requirement ka ID (REQ-…) checklist ke liye use karein: Pass / Fail / N/A.",
    ),
    p("Legend: MUST = lazmi · SHOULD = preferred · ADMIN = admin only · WORKER = worker only · BOTH = dono roles.", {
      italics: true,
    }),

    // ========== 0. OVERVIEW ==========
    h1("0. Product Overview"),
    bullet("App: Broiler Farm Management System (Expo/React Native + Node API + Postgres)."),
    bullet("Brand / farm: Al-Barakah Broiler Farm."),
    bullet("Roles: Admin (farm owner/manager), Worker (shed in-charge)."),
    bullet("Languages: English + Roman Urdu toggle."),
    bullet("Themes: Light / Dark."),
    bullet("Offline-first worker entry with sync queue."),
    bullet("Goal: Paper register jaisa rozana khata, flock cost, feed, mortality, sales, reports — digital + testable."),

    table(
      ["Area", "Worker", "Admin"],
      [
        ["Daily feed / mortality / register", "Yes (assigned shed)", "Yes (all sheds)"],
        ["Flock create / close", "No", "Yes"],
        ["Feed warehouse purchase / issue", "No", "Yes"],
        ["Sales / buyer khata", "No", "Yes"],
        ["Formal expenses + reports", "No", "Yes"],
        ["Blank flock kharcha", "Yes (own shed)", "Yes (all)"],
        ["Users / settings / alerts resolve", "No", "Yes"],
      ],
      [3200, 3080, 3080],
    ),

    // ========== 1. AUTH ==========
    h1("1. Authentication & Users"),
    h2("1.1 Login / Session"),
    req("REQ-AUTH-01", "MUST: Valid admin credentials open Admin Portal."),
    req("REQ-AUTH-02", "MUST: Valid worker credentials open Worker Today (assigned shed)."),
    req("REQ-AUTH-03", "MUST: Wrong password rejected; no session created."),
    req("REQ-AUTH-04", "MUST: Access token stored securely (web localStorage / mobile secure store)."),
    req("REQ-AUTH-05", "SHOULD: Expired token silently refreshes without forcing re-login."),
    req("REQ-AUTH-06", "MUST: Logout clears session and returns to login."),
    req("REQ-AUTH-07", "MUST: Deactivated user cannot login."),

    h2("1.2 User Management (ADMIN)"),
    req("REQ-USER-01", "MUST: Admin create worker with username, name, password, assigned shed."),
    req("REQ-USER-02", "MUST: Admin edit user; reassign shed updates shed↔worker 2-way."),
    req("REQ-USER-03", "MUST: Admin reset worker password."),
    req("REQ-USER-04", "MUST: Admin delete/deactivate users."),
    req("REQ-USER-05", "MUST: Worker cannot access User Management screens/APIs."),

    // ========== 2. RBAC ==========
    h1("2. Role-Based Access (RBAC)"),
    req("REQ-RBAC-01", "MUST: Worker sees only assigned shed data (UI + API)."),
    req("REQ-RBAC-02", "MUST: Worker cannot open Admin routes; redirect to Today."),
    req("REQ-RBAC-03", "MUST: Worker API calls to other sheds return 403."),
    req("REQ-RBAC-04", "MUST: Worker blocked from admin-only modules: Dashboard finance, Sales, Reports, Staff wages, Inventory, Settings write, Batch create/close, Feed purchase/issue."),
    req("REQ-RBAC-05", "MUST: Admin has farm-wide read/write across all sheds/flocks."),
    req("REQ-RBAC-06", "MUST: Locked past daily records — worker cannot edit; admin can unlock."),

    // ========== 3. SHEDS ==========
    h1("3. Sheds"),
    req("REQ-SHED-01", "MUST: Admin list all sheds with status, worker, active flock summary."),
    req("REQ-SHED-02", "MUST: Admin create / edit / delete shed (delete blocked if active flock)."),
    req("REQ-SHED-03", "MUST: Admin assign/change worker on shed."),
    req("REQ-SHED-04", "MUST: Shed detail shows flock Day (from placement), remaining birds, mortality, daily records Day 1→today."),
    req("REQ-SHED-05", "MUST: Remaining birds = latest daily closing on/before today for active flock (not future seed rows)."),
    req("REQ-SHED-06", "MUST: After flock close, shed status → cleaning; currentBatchId cleared."),
    req("REQ-SHED-07", "WORKER: Header shows assigned shed name clearly."),

    // ========== 4. FLOCKS ==========
    h1("4. Flocks (Batches)"),
    req("REQ-FLK-01", "MUST: Admin create flock: shed, batch number, placement date, breed, supplier, chick rate."),
    req("REQ-FLK-02", "MUST: Chick cost = chicksPlaced × chickRate; stored as initialCost / chick cost record."),
    req("REQ-FLK-03", "MUST: Only one active flock per shed."),
    req("REQ-FLK-04", "MUST: Creating flock seeds vaccination tasks + chick expense."),
    req("REQ-FLK-05", "MUST: Flock day = placement day is Day 1; today day = days since placement + 1."),
    req("REQ-FLK-06", "MUST: Admin close flock with closedAt, optional final mort/culls, notes."),
    req("REQ-FLK-07", "MUST: Close computes closeSummary: placed, remaining, mortality %, feed, FCR, costs, sales, profit, EPEF, livability."),
    req("REQ-FLK-08", "MUST: Closed flock cost/P&L still readable in reports."),
    req("REQ-FLK-09", "MUST: Worker/Admin never mix another flock’s bird counts (e.g. 8000) into a 5500 flock."),
    req("REQ-FLK-10", "MUST: Ledger rows date ≥ placement date; filter by active batchId."),

    // ========== 5. WORKER TODAY ==========
    h1("5. Worker — Today (Feed / Chooza / Doctor)"),
    h2("5.1 Common"),
    req("REQ-TOD-01", "MUST: Tabs: Feed | Chooza | Doctor."),
    req("REQ-TOD-02", "MUST: KPI badge LIVE BIRDS = STARTING LIVE BIRDS field (same number)."),
    req("REQ-TOD-03", "MUST: Header flock day matches form FLOCK DAY (placement-based)."),
    req("REQ-TOD-04", "MUST: EN/UR + theme + logout + sync banner."),
    req("REQ-TOD-05", "MUST: Pull-to-refresh reloads from server for active flock."),
    req("REQ-TOD-06", "MUST: Offline save queues mutations; sync when online."),

    h2("5.2 Feed Calculation"),
    req("REQ-FEED-W-01", "MUST: Enter date, flock day, SF Open, day/night feed bags, optional Stock IN/OUT."),
    req("REQ-FEED-W-02", "MUST: SF CLOSE = SF Open + IN − OUT − 24h feed; never negative."),
    req("REQ-FEED-W-03", "MUST: Block save if used feed > available stock; show clear alert."),
    req("REQ-FEED-W-04", "MUST: 1 calendar day = 1 feed entry (re-save updates same day)."),
    req("REQ-FEED-W-05", "MUST: Flock Feed Ledger shows Day 1 → current flock day (ascending), this flock only."),
    req("REQ-FEED-W-06", "MUST: Table full width on desktop/web."),
    req("REQ-FEED-W-07", "MUST: Edit/delete row; edit also cannot create negative SF CLOSE."),
    req("REQ-FEED-W-08", "SHOULD: Export Feed PDF."),

    h2("5.3 Chooza / Mortality"),
    req("REQ-CHO-01", "MUST: Starting birds, day/night mortality, culls/E.S., reason, surviving = start − 24h mort (E.S. not deducted from close)."),
    req("REQ-CHO-02", "MUST: 1 calendar day = 1 chooza entry."),
    req("REQ-CHO-03", "MUST: Flock Chooza Ledger Day 1 → current day; starting birds on Day 1 = chicksPlaced."),
    req("REQ-CHO-04", "MUST: Rows cannot show another flock’s placement (reject opening > chicksPlaced)."),
    req("REQ-CHO-05", "MUST: LIVE BIRDS KPI = last through-today closing = admin remaining for same flock."),
    req("REQ-CHO-06", "SHOULD: Export Chooza PDF."),

    h2("5.4 Doctor & Medicine Guide"),
    req("REQ-DOC-01", "MUST: Add/edit/delete doctor contacts; call action."),
    req("REQ-DOC-02", "MUST: Add/edit/delete medicine guide entries; search."),
    req("REQ-DOC-03", "SHOULD: Medical PDF export."),

    // ========== 6. WORKER DAILY ==========
    h1("6. Worker — Daily Entry (Rozana Register)"),
    req("REQ-DR-01", "MUST: Paper-register style row: day/night feed, mortality, culls, stocks, remarks, E.S."),
    req("REQ-DR-02", "MUST: Save offline-first; merge to 16-column register view."),
    req("REQ-DR-03", "MUST: Past dates lock for worker; admin unlock required to edit."),
    req("REQ-DR-04", "MUST: Closed batch rejects new daily records."),
    req("REQ-DR-05", "MUST: Worker list filtered to assigned shed only."),

    // ========== 7. VACCINES ==========
    h1("7. Vaccinations & Daily Medicine"),
    req("REQ-VAC-01", "WORKER: View tasks for assigned shed; mark complete."),
    req("REQ-VAC-02", "WORKER: Medicine register — day select, ditto yesterday, save."),
    req("REQ-VAC-03", "ADMIN: Create/edit vaccination templates."),
    req("REQ-VAC-04", "MUST: New flock auto-creates standard vaccine tasks."),
    req("REQ-VAC-05", "MUST: Rozana peene wali dawai sheet separate from Medicine Receive/Out stock sheets."),

    // ========== 8. WORKER LEDGER / KHARCHA / WEIGHT ==========
    h1("8. Worker — Ledger, Kharcha, Weight"),
    req("REQ-LED-01", "WORKER: Stock IN/OUT ledger (when flag on); local + sync."),
    req("REQ-LED-02", "WORKER: Daily log tab read-only with LOCKED/EDITABLE badges."),
    req("REQ-LED-03", "WORKER: Kharcha — add date/description/amount linked to active flock; see totals."),
    req("REQ-LED-04", "WORKER: Cannot pick other flocks; auto active flock."),
    req("REQ-WGT-01", "WORKER: Record weight samples; compare to breed target (local archive OK)."),

    // ========== 9. ADMIN DASHBOARD ==========
    h1("9. Admin — Dashboard & Alerts"),
    req("REQ-DASH-01", "MUST: Farm KPIs — birds, mortality, feed, alerts."),
    req("REQ-DASH-02", "MUST: Shed cards with age, live birds, last entry."),
    req("REQ-ALRT-01", "MUST: Mortality spike alert when 24h mort ≥ threshold (~1%)."),
    req("REQ-ALRT-02", "MUST: Missed daily entry warning."),
    req("REQ-ALRT-03", "MUST: Admin resolve alerts; trigger sweep."),
    req("REQ-ALRT-04", "WORKER: Can list alerts for awareness; cannot resolve (admin)."),

    // ========== 10. ADMIN DAILY ==========
    h1("10. Admin — Daily Records"),
    req("REQ-ADR-01", "MUST: View farm-wide daily records."),
    req("REQ-ADR-02", "MUST: Unlock locked row with reason."),
    req("REQ-ADR-03", "MUST: Historical CSV import into daily register."),
    req("REQ-ADR-04", "MUST: Shed detail daily list Day 1 → today for active flock (same as worker ledger source)."),

    // ========== 11. FEED ADMIN ==========
    h1("11. Admin — Feed Stock"),
    req("REQ-FEED-A-01", "MUST: Record feed purchase; warehouse stock increases."),
    req("REQ-FEED-A-02", "MUST: Issue/assign feed to shed+batch; warehouse decreases."),
    req("REQ-FEED-A-03", "MUST: Stock / reconciliation / purchases / issues lists."),
    req("REQ-FEED-A-04", "SHOULD: Low stock alert when warehouse below threshold."),
    req("REQ-FEED-A-05", "MUST: Feed party ledger endpoint available for reports."),

    // ========== 12. SALES ==========
    h1("12. Admin — Sales & Buyers"),
    req("REQ-SALE-01", "MUST: Record sale: birds, weight, rate/kg, buyer, amount."),
    req("REQ-SALE-02", "MUST: Buyer payments update running balance."),
    req("REQ-SALE-03", "MUST: Partial payment status supported."),
    req("REQ-SALE-04", "MUST: Buyer Cash Khata (Nayi Sheets): Date | Desc | Weight | Rate | Debit (بنام) | Credit (جمع) | Balance."),
    req("REQ-SALE-05", "MUST: Credit = Weight × Rate; payments as Debit; running balance after each row."),
    req("REQ-SALE-06", "MUST: Prior/opening balance carries forward."),
    req("REQ-SALE-07", "MUST: Buyer khata admin-only."),

    // ========== 13. EXPENSES ==========
    h1("13. Expenses & Blank Kharcha"),
    req("REQ-EXP-01", "MUST: Admin formal expenses CRUD with categories; filter by flock."),
    req("REQ-EXP-02", "MUST: Expense linked to batch updates flock cost."),
    req("REQ-EXP-03", "MUST: Admin sees worker/flock related costs (visibility)."),
    req("REQ-KH-01", "MUST: Blank flock kharcha — free description + amount + date; running total."),
    req("REQ-KH-02", "MUST: Worker: own shed active flock only; Admin: all flocks."),
    req("REQ-KH-03", "MUST: Flock grand total visible."),
    req("REQ-KH-04", "MUST: Blank kharcha separate from categorized Expenses module."),

    // ========== 14. NAYI SHEETS ==========
    h1("14. Admin — Nayi Sheets (Paper Registers)"),
    h2("14.1 Medicine Receive + Out"),
    req("REQ-MED-01", "MUST: Medicine Receive: date, supplier, name, qty, unit, amount, received by, notes."),
    req("REQ-MED-02", "MUST: Medicine Out: date, name, qty, destination farm, reason, charged-to."),
    req("REQ-MED-03", "MUST: Stock summary = received − out."),
    req("REQ-MED-04", "MUST: Does not replace rozana peene wali dawai sheet."),

    h2("14.2 Feed Bags Receive + Out"),
    req("REQ-FB-01", "MUST: Feed bags Receive: date, qty, rate (visible), amount, remarks."),
    req("REQ-FB-02", "MUST: Feed bags Out: qty, destination, reason, charged-to."),
    req("REQ-FB-03", "MUST: Large receives can be split into multiple lines."),
    req("REQ-FB-04", "MUST: Pattern consistent with medicine In/Out UX."),

    h2("14.3 Other sheets"),
    req("REQ-SHT-01", "MUST: Shed-wise feed stock view."),
    req("REQ-SHT-02", "MUST: Flock P&L sheet."),
    req("REQ-SHT-03", "MUST: Worker overview for kharcha/flocks where applicable."),

    // ========== 15. STAFF ==========
    h1("15. Labour / Staff"),
    req("REQ-STF-01", "MUST: Staff CRUD."),
    req("REQ-STF-02", "MUST: Attendance: Present / Absent / Half / Leave."),
    req("REQ-STF-03", "MUST: Advances recorded."),
    req("REQ-STF-04", "MUST: Monthly wage = present×wage + half×0.5×wage − advances."),

    // ========== 16. REPORTS ==========
    h1("16. Reports (ADMIN)"),
    req("REQ-REP-01", "MUST: Weekly paper summary per flock."),
    req("REQ-REP-02", "MUST: Daily register report per flock including chickCost."),
    req("REQ-REP-03", "MUST: Flock Cost & P&L — kon sa flock kitne ka aya (chick cost, expenses, sales, profit)."),
    req("REQ-REP-04", "MUST: Shed comparison report."),
    req("REQ-REP-05", "MUST: Feed usage, expenses, sales, wages reports."),
    req("REQ-REP-06", "MUST: Feed party ledger report."),
    req("REQ-REP-07", "MUST: CSV export for weekly / daily / batch."),
    req("REQ-REP-08", "MUST: Closed flock still appears in P&L/cost record."),

    // ========== 17. INVENTORY / SETTINGS ==========
    h1("17. Inventory & Settings"),
    req("REQ-INV-01", "MUST: Admin inventory items list/add (admin API)."),
    req("REQ-INV-02", "SHOULD: Medicine expiry within 30 days alerts."),
    req("REQ-SET-01", "MUST: Admin read/update farm settings (formulas, register options)."),
    req("REQ-SET-02", "WORKER: May read settings; cannot write."),

    // ========== 18. DATA INTEGRITY ==========
    h1("18. Data Integrity & Sync (Critical)"),
    req("REQ-SYNC-01", "MUST: Worker LIVE BIRDS = Admin remaining birds for same shed/flock."),
    req("REQ-SYNC-02", "MUST: Worker ledger Day 1 starting = chicksPlaced of that flock."),
    req("REQ-SYNC-03", "MUST: No cross-shed/cross-batch contamination in Today tables."),
    req("REQ-SYNC-04", "MUST: Stale local cache (19480, 19888, 8000-on-5500, pre-placement dates) discarded on load."),
    req("REQ-SYNC-05", "MUST: Hydrate worker Today from active batchId daily records."),
    req("REQ-SYNC-06", "MUST: Feed SF CLOSE never displays or saves negative."),
    req("REQ-SYNC-07", "MUST: Through-today filter: ignore future-dated seed rows for remaining birds & Day N ledger."),

    // ========== 19. I18N / UX ==========
    h1("19. UX, i18n, Platforms"),
    req("REQ-UX-01", "MUST: EN ↔ UR toggle on admin and worker."),
    req("REQ-UX-02", "MUST: Light/Dark theme toggle."),
    req("REQ-UX-03", "MUST: Admin desktop sidebar; mobile hamburger nav."),
    req("REQ-UX-04", "MUST: Worker bottom tabs with large touch targets."),
    req("REQ-UX-05", "SHOULD: Worker daily entry completable in < 60 seconds."),

    // ========== 20. NON-FUNCTIONAL ==========
    h1("20. Non-Functional"),
    req("REQ-NF-01", "MUST: API secured with JWT + RBAC middleware."),
    req("REQ-NF-02", "MUST: Postgres as system of record (live DATABASE_URL)."),
    req("REQ-NF-03", "SHOULD: Audit log on flock close and critical admin actions."),
    req("REQ-NF-04", "MUST: Offline queue entity types support daily record / feed / expense / vaccine sync."),
    req("REQ-NF-05", "SHOULD: Automated unit/API tests for formulas, RBAC, batch close."),

    // ========== 21. FUTURE ==========
    h1("21. Future / Out of Current Batch (Documented)"),
    bullet("SuperAdmin + per-customer feature flags (screens on/off) — idea only."),
    bullet("Plastic/screen feet material sheet — undecided."),
    bullet("Multi-tenant billing plans — later."),
    p("Inhen abhi Pass criteria mein mat gino unless separately approved.", { italics: true }),

    // ========== TEST MATRIX ==========
    h1("22. Testing Matrix (How to Use This Doc)"),
    p("Har REQ-ID ke liye tester likhe:"),
    table(
      ["REQ-ID", "Role", "Steps (short)", "Expected", "Result"],
      [
        ["REQ-…", "Admin/Worker", "…", "…", "Pass / Fail"],
        ["", "", "", "", ""],
        ["", "", "", "", ""],
      ],
      [1600, 1400, 2400, 2400, 1560],
    ),
    p(" "),
    h2("22.1 Smoke checklist (must-run every release)"),
    bullet("Admin login → Sheds → Shed 1 remaining = worker LIVE BIRDS."),
    bullet("Worker1 Today → Feed + Chooza ledgers Day 1 → today; Day 1 start = 5500 for S1."),
    bullet("Negative feed blocked."),
    bullet("Header Day = form Flock Day."),
    bullet("Close one flock → shed cleaning + P&L retained."),
    bullet("Reports: weekly, daily, batch P&L, sheds, feed, expenses, sales, wages."),
    bullet("RBAC: worker cannot open admin sales/reports."),

    h2("22.2 Known good reference data (Shed 1 sample)"),
    table(
      ["Field", "Expected (example)"],
      [
        ["Batch", "FLOCK-2026-S1-1"],
        ["Chicks placed", "5500"],
        ["Placement", "2026-12-09 = Day 1"],
        ["If today 2026-12-15", "Flock Day 7"],
        ["Remaining (through today)", "Matches last daily closing ≤ today"],
        ["Worker vs Admin birds", "Identical"],
      ],
      [3600, 5760],
    ),

    p(" "),
    p("— End of Full Requirements Specification —", { italics: true }),
    p("Document generated for complete requirement-based testing of Al-Barakah Broiler Farm app.", {
      italics: true,
    }),
  ];

  const doc = new Document({
    numbering,
    sections: [{ properties: {}, children }],
  });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(OUT, buf);
  console.log("Wrote", OUT, buf.length, "bytes");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
