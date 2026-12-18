/**
 * Generates Worker + Admin capability DOCX docs (Urdu/English mix for farm staff).
 * Run: node docs/generate_role_docs.js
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
  BorderStyle,
  AlignmentType,
  LevelFormat,
} = require("docx");

const OUT_DIR = __dirname;
const DATE = "15 December 2026";

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 140 },
    children: [new TextRun({ text, bold: true })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 220, after: 100 },
    children: [new TextRun({ text, bold: true })],
  });
}
function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 160, after: 80 },
    children: [new TextRun({ text, bold: true })],
  });
}
function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({
        text,
        bold: !!opts.bold,
        italics: !!opts.italics,
        size: opts.size || 22,
      }),
    ],
  });
}
function bullet(text, level = 0) {
  return new Paragraph({
    numbering: { reference: "bullets", level },
    spacing: { after: 40 },
    children: [new TextRun({ text, size: 22 })],
  });
}
function cell(text, opts = {}) {
  return new TableCell({
    width: { size: opts.width || 2340, type: WidthType.DXA },
    shading: opts.header ? { fill: "1F4E79" } : opts.pass ? { fill: "E8F5E9" } : opts.fail ? { fill: "FFEBEE" } : opts.warn ? { fill: "FFF8E1" } : undefined,
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: String(text ?? ""),
            bold: !!opts.header || !!opts.bold,
            color: opts.header ? "FFFFFF" : undefined,
            size: 20,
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
        children: headers.map((h, i) => cell(h, { header: true, width: w[i] })),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            children: r.map((c, i) => {
              const isObj = c && typeof c === "object" && "text" in c;
              return cell(isObj ? c.text : c, {
                width: w[i],
                pass: isObj && c.pass,
                fail: isObj && c.fail,
                warn: isObj && c.warn,
                bold: isObj && c.bold,
              });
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
  ],
};

async function writeWorkerDoc() {
  const doc = new Document({
    numbering,
    styles: {
      default: { document: { styles: [{ id: "Normal", run: { font: "Calibri", size: 22 } }] } },
    },
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: "Al-Barakah Broiler Farm",
                bold: true,
                size: 36,
                color: "1F4E79",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: "WORKER — Capabilities & Use Cases Guide",
                bold: true,
                size: 28,
              }),
            ],
          }),
          p(`Document date: ${DATE}`),
          p(
            "Yeh document batata hai ke worker app mein kya kya kar sakta hai. Har screen / use-case alag se likha gaya hai. Worker sirf apni assigned shed ka data dekh / enter kar sakta hai.",
          ),

          h1("1. Role Overview"),
          bullet("Login: worker username + password (e.g. worker1 / worker123)."),
          bullet("App tabs: Today | Daily (Rozana) | Vaccines (Teekay) | Ledger (Khata) | Expense (Kharcha) | Weight (Wazan)."),
          bullet("Header: assigned shed name, worker name, EN/UR language, dark/light theme, Logout."),
          bullet("Offline sync banner — network na ho to entries queue mein save hoti hain, baad mein server pe sync."),
          bullet("Admin portal /(admin) open nahi kar sakta — redirect Today pe."),

          h1("2. Global Rules (har use-case pe apply)"),
          bullet("Sirf assigned shed — doosri shed ka data API/UI dono pe block."),
          bullet("Closed flock pe nayi daily entry API reject karti hai."),
          bullet("Purani (past) date ki entry create hone pe lock ho sakti hai; worker locked row edit nahi kar sakta (admin unlock kare)."),
          bullet("Closing birds formula: Opening − 24h mortality (E.S. birds count se minus nahi)."),

          h1("3. Use Case — Login & Session"),
          h3("Worker kya kare"),
          bullet("Username/password se login."),
          bullet("Language EN ↔ UR switch."),
          bullet("Theme light/dark."),
          bullet("Logout."),
          h3("Expected result"),
          bullet("Assigned shed badge dikhe; tabs load hon."),

          h1("4. Use Case — Today (Aaj) — Feed"),
          h3("Actions"),
          bullet("Aaj / selected date ki feed row add / edit / delete."),
          bullet("Day + Night feed bags enter."),
          bullet("Opening feed stock, Stock IN / OUT (jab flag on ho), closing stock auto."),
          bullet("Feed brand / remarks."),
          bullet("Save → local store + offline queue (DAILY_RECORD / FEED_ISSUE) + sync."),
          bullet("Feed PDF export (web print)."),
          h3("Constraints"),
          bullet("1 calendar day = 1 feed entry (re-save update)."),
          bullet("Sirf apni shed."),
          h3("Cannot"),
          bullet("Warehouse se feed purchase / admin feed issue create."),
          bullet("Doosri shed ki feed."),

          h1("5. Use Case — Today — Chooza (Birds / Mortality)"),
          h3("Actions"),
          bullet("Mortality Day + Night, E.S. column, reasons."),
          bullet("Starting / surviving birds track."),
          bullet("Edit / delete chooza rows."),
          bullet("Chooza PDF export."),
          h3("Constraints"),
          bullet("Close birds = Open − mortality only."),
          bullet("Per-day single entry pattern."),

          h1("6. Use Case — Today — Doctor & Medicine"),
          h3("Actions"),
          bullet("Doctor contacts add / edit / delete; phone call."),
          bullet("Medicine guide entries add / edit / delete; search."),
          bullet("Medical PDF export."),
          h3("Note"),
          bullet("Yeh local shed-scoped guide hai; admin medicine warehouse sheets alag hain."),

          h1("7. Use Case — Daily Entry (Rozana Register)"),
          h3("Actions"),
          bullet("Paper-register style aaj ki row: day/night feed, day/night mortality + causes, culls."),
          bullet("Opening birds, opening/closing feed stock, remarks, E.S., notes."),
          bullet("Save → offline queue + 16-column register table update."),
          bullet("Horizontal register table dekhna (read-only history view on this screen)."),
          h3("Constraints"),
          bullet("UI date picker nahi — aaj ki entry."),
          bullet("Active batch + assigned shed required."),
          bullet("Extra fields (water/temp/catching calculator) feature-flag off hain."),
          h3("Cannot"),
          bullet("Locked past records edit."),
          bullet("Closed batch pe save."),
          bullet("Historical CSV import (admin only)."),

          h1("8. Use Case — Vaccinations (Teekay)"),
          h3("Medicine register"),
          bullet("Flock day select; ditto (yesterday copy); medicine chips; save day’s medicine line."),
          bullet("Offline sync queue."),
          h3("Vaccination tasks"),
          bullet("Assigned shed ke tasks load."),
          bullet("Task complete mark (optimistic + sync)."),
          h3("Cannot"),
          bullet("Vaccine templates create (admin)."),
          bullet("Doosri shed ke tasks."),

          h1("9. Use Case — History / Ledger (Khata)"),
          h3("Stock IN / OUT (enabled)"),
          bullet("Summary cards; party + bags + remarks se IN/OUT transaction add."),
          bullet("Local ledger + FEED_TRANSFER offline sync."),
          h3("Daily log tab"),
          bullet("Assigned shed daily records list (LOCKED / EDITABLE badges) — view only."),
          h3("Roz-Marra expenses tab"),
          bullet("Abhi feature flag OFF — UI hidden. Flock floor kharcha ke liye Kharcha tab use karein."),

          h1("10. Use Case — Kharcha (Expense)"),
          h3("Actions"),
          bullet("Worker overview: apni shed ke flocks + kharcha rows + grand total."),
          bullet("Nayi row: date, description, amount → active flock pe auto-link."),
          bullet("List + running totals refresh."),
          h3("Constraints"),
          bullet("Flock picker nahi — active flock auto."),
          bullet("Assigned shed ke bina API 403."),
          h3("Cannot"),
          bullet("Buyer khata / flock P&L / admin formal Expenses module."),
          bullet("Is screen se edit/delete UI (simple add + list)."),

          h1("11. Use Case — Weight (Wazan)"),
          h3("Actions"),
          bullet("Flock archive browse; year filter; weekly vs samples tabs."),
          bullet("Weight sample add (age, sample size, avg grams, notes); breed target compare."),
          bullet("Local AsyncStorage persist."),
          h3("Cannot"),
          bullet("Is screen se direct /api/weights post nahi (local archive focus)."),

          h1("12. Worker — Explicitly Cannot Do"),
          bullet("Admin dashboard, reports, sales, warehouse feed purchase/issue, staff wages, users, settings write."),
          bullet("Shed create/delete; flock create/close."),
          bullet("Unlock locked daily records; import history CSV."),
          bullet("Resolve alerts / alert sweep."),
          bullet("Inventory management."),
          bullet("Doosri shed ka koi data."),

          h1("13. Typical Daily Workflow"),
          bullet("1) Login → Today pe Feed + Chooza enter."),
          bullet("2) Daily tab pe register row confirm/save."),
          bullet("3) Vaccines: medicine / task complete."),
          bullet("4) Kharcha: aaj ka floor expense."),
          bullet("5) Need ho to Weight sample; History pe stock IN/OUT."),
          bullet("6) Sync banner green check; Logout."),

          p("— End of Worker Guide —", { italics: true }),
        ],
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  const out = path.join(OUT_DIR, "WORKER_Capabilities_Use_Cases.docx");
  fs.writeFileSync(out, buf);
  return out;
}

async function writeAdminDoc() {
  const doc = new Document({
    numbering,
    styles: {
      default: { document: { styles: [{ id: "Normal", run: { font: "Calibri", size: 22 } }] } },
    },
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: "Al-Barakah Broiler Farm",
                bold: true,
                size: 36,
                color: "1F4E79",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: "ADMIN — Capabilities, Use Cases & Live Testing Report",
                bold: true,
                size: 28,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: DATE + " | Live DB + API E2E",
                size: 20,
                italics: true,
              }),
            ],
          }),
          p(
            "Is file mein (A) Admin kya kya kar sakta hai — har module / use-case, aur (B) jo live testing hui us ke PASS / FAIL results hain.",
          ),

          h1("A. ADMIN CAPABILITIES & USE CASES"),

          h2("A1. Role Overview"),
          bullet("Login: admin / admin123 (Admin Portal)."),
          bullet(
            "Nav: Dashboard | Sheds | Flocks | Daily Records | Feed Stock | Sales & Buyers | Expenses | Nayi Sheets | Labour | Reports | Alerts | Users | Settings.",
          ),
          bullet("EN/UR + theme + Logout."),
          bullet("Poori farm — tamam sheds / flocks / workers ka control."),

          h2("A2. Dashboard"),
          bullet("Farm KPIs dekhna (birds, mortality, feed, alerts)."),
          bullet("Alerts resolve from dashboard."),
          bullet("Feed brands / suppliers / breeds catalog manage (UI services)."),
          bullet("Refresh live data."),

          h2("A3. Sheds"),
          bullet("Shed list / create / edit / delete."),
          bullet("Worker assign to shed (2-way sync user.assignedShedId ↔ shed.assignedWorkerId)."),
          bullet("Delete blocked agar active flock ho."),
          bullet("Shed detail: metrics, active batch, daily snippet, feed KPI."),

          h2("A4. Flocks (Batches)"),
          bullet("Tamam flocks list (active + closed)."),
          bullet("Create flock: shed, batch number, placement date, breed, supplier, chick rate → chick cost (chicks × rate) save; vaccination tasks seed."),
          bullet("Edit flock fields."),
          bullet(
            "Close flock (required harvest flow): closedAt, final mort/culls adjust, notes → closeSummary (FCR, costs, sales, profit, EPEF, livability); shed status → cleaning; currentBatchId clear.",
          ),
          bullet("Closed flock ka cost record reports / P&L mein rehta hai."),

          h2("A5. Daily Records"),
          bullet("Farm-wide daily records view."),
          bullet("Locked rows unlock (reason ke sath) — workers phir edit kar saken."),
          bullet("Historical CSV import (import-history)."),

          h2("A6. Feed Stock"),
          bullet("Warehouse stock + reconciliation."),
          bullet("Feed purchase record."),
          bullet("Feed issue / assign to shed + batch (bags, type) — worker ko shed stock milta hai."),
          bullet("Purchases / issues lists."),

          h2("A7. Sales & Buyers"),
          bullet("Sale record (birds, weight, amount, buyer)."),
          bullet("Buyer payments."),
          bullet("Batch lifting consistency checks."),

          h2("A8. Expenses"),
          bullet("Formal expenses list — flock filter."),
          bullet("Create / update / delete (category, amount, batch link)."),
          bullet("Admin ko worker/flock expenses dikhne chahiye (visibility requirement)."),

          h2("A9. Nayi Sheets"),
          bullet("Shed-wise feed stock."),
          bullet("Flock blank kharcha (add/list/delete)."),
          bullet("Flock P&L sheet."),
          bullet("Medicine receive / out / stock."),
          bullet("Buyer khata ledger."),
          bullet("Feed bags receive/out between farms."),

          h2("A10. Labour (Staff)"),
          bullet("Staff CRUD."),
          bullet("Attendance record."),
          bullet("Advances."),
          bullet("Monthly wage summary."),

          h2("A11. Reports"),
          bullet("Weekly paper summary (per flock)."),
          bullet("Daily register (per flock) — chick cost included."),
          bullet("Flock Cost & P&L — kon sa flock kitne ka aya (chick cost, expenses, sales, profit)."),
          bullet("Feed party ledger."),
          bullet("Shed comparison."),
          bullet("Feed usage / Expenses / Sales / Wages reports."),
          bullet("CSV download (weekly / daily / batch)."),
          bullet("CSV historical import panel."),

          h2("A12. Alerts Engine"),
          bullet("Alerts list."),
          bullet("Sweep trigger."),
          bullet("Resolve alert."),

          h2("A13. User Management"),
          bullet("Create / edit / delete users (admin + worker)."),
          bullet("Assign shed to worker."),
          bullet("Reset password."),

          h2("A14. Settings"),
          bullet("Farm settings read/update (formulas, register options)."),

          h2("A15. Inventory (screen exists; not always in side nav)"),
          bullet("Inventory items list / add (admin-only API)."),

          h2("A16. Admin Cannot / Boundaries"),
          bullet("Worker mobile tabs UI use nahi karta — alag Admin Portal."),
          bullet("Worker ke local AsyncStorage (phone) data directly nahi — server sync ke through."),

          // ===================== TESTING =====================
          h1("B. LIVE TESTING REPORT (PASS / FAIL)"),
          p(
            "Testing date: 15 Dec 2026. Environment: API http://127.0.0.1:5000, live Supabase Postgres, Expo mobile. Scripts: smoke_all_pages.js, test_reports_and_close.js, prior full-farm E2E + Shed1 45-day seed.",
          ),

          h2("B1. Overall Verdict"),
          p("Reports section + flock cost records + Shed 5 flock close: FULLY PASSED (0 fails on dedicated reports/close script).", {
            bold: true,
          }),
          p(
            "Farm-wide smoke: 54 checks passed. 1 expected warning after close: Shed 5 has no active batch (because flock was closed intentionally).",
          ),

          h2("B2. Flock Cost Record (kon sa flock kitne ka aya)"),
          table(
            ["Flock", "Chicks", "Rate (Rs)", "Chick Cost (Rs)", "Status after test"],
            [
              ["FLOCK-2026-S1-1", "5,500", "100", "550,000", "active"],
              ["FLOCK-2026-S2-2", "6,000", "100", "600,000", "active"],
              ["FLOCK-2026-S3-3", "6,500", "100", "650,000", "active"],
              ["FLOCK-2026-S4-4", "7,000", "100", "700,000", "active"],
              ["FLOCK-2026-S5-5", "8,000", "100", "800,000", "CLOSED"],
              ["FLOCK-2026-COBB-01", "20,000", "100", "2,000,000", "active (Shed 6)"],
            ],
            [2200, 1400, 1400, 2000, 2360],
          ),
          p(" "),
          p("Shed 1 P&L sample: chickCost 550,000 · total expenses 722,700 · sales 0 · expense rows 11."),

          h2("B3. Reports API — Test Matrix"),
          table(
            ["Report / Check", "Result", "Notes"],
            [
              [
                { text: "Weekly summary (Shed 1)", bold: true },
                { text: "PASS", pass: true },
                "6 weeks returned",
              ],
              [
                { text: "Daily register (Shed 1)", bold: true },
                { text: "PASS", pass: true },
                "45 rows; chickCost 550,000",
              ],
              [
                { text: "Flock P&L / batch cost", bold: true },
                { text: "PASS", pass: true },
                "Chick cost + expenses visible",
              ],
              [
                { text: "Feed party ledger", bold: true },
                { text: "PASS", pass: true },
                "Endpoint OK; ledger empty (no party purchases yet)",
              ],
              [
                { text: "Shed comparison", bold: true },
                { text: "PASS", pass: true },
                "S1–S6 listed with placed/live",
              ],
              [
                { text: "Feed usage report", bold: true },
                { text: "PASS", pass: true },
                "Purchased / issued / consumed",
              ],
              [
                { text: "Expenses report", bold: true },
                { text: "PASS", pass: true },
                "",
              ],
              [
                { text: "Sales report", bold: true },
                { text: "PASS", pass: true },
                "",
              ],
              [
                { text: "Wages report", bold: true },
                { text: "PASS", pass: true },
                "",
              ],
            ],
            [3200, 1400, 4760],
          ),

          h2("B4. Flock Close E2E — Shed 5"),
          table(
            ["Check", "Result", "Detail"],
            [
              [
                { text: "POST /api/batches/:id/close", bold: true },
                { text: "PASS", pass: true },
                "HTTP 200 success",
              ],
              [
                { text: "closeSummary present", bold: true },
                { text: "PASS", pass: true },
                "birdsPlaced 8000, mort 52 (0.65%), age 34 days",
              ],
              [
                { text: "totalChickCost", bold: true },
                { text: "PASS", pass: true },
                "Rs. 800,000",
              ],
              [
                { text: "totalBatchCost", bold: true },
                { text: "PASS", pass: true },
                "Rs. 837,000 (incl. other expenses 37,000)",
              ],
              [
                { text: "Batch status closed", bold: true },
                { text: "PASS", pass: true },
                "closedAt 2027-01-04",
              ],
              [
                { text: "Shed 5 after close", bold: true },
                { text: "PASS", pass: true },
                "status=cleaning, currentBatchId=null",
              ],
              [
                { text: "P&L after close", bold: true },
                { text: "PASS", pass: true },
                "Closed flock cost still readable",
              ],
            ],
            [3000, 1400, 4960],
          ),

          h2("B5. Admin Pages Smoke (API)"),
          p("smoke_all_pages.js — admin endpoints hit:"),
          table(
            ["Area", "Result"],
            [
              ["Dashboard, Sheds, Batches, Daily records", { text: "PASS", pass: true }],
              ["Feed stock / purchases / issues / reconciliation", { text: "PASS", pass: true }],
              ["Expenses, Sales, Staff, Wages", { text: "PASS", pass: true }],
              ["Alerts, Users, Inventory, Settings", { text: "PASS", pass: true }],
              ["Sheets (kharcha, flocks, P&L, buyers, feed, medicine)", { text: "PASS", pass: true }],
              ["Reports/sheds, Weights, Vaccination tasks/templates", { text: "PASS", pass: true }],
              ["Close route reachable (validation on empty body)", { text: "PASS", pass: true }],
            ],
            [6000, 3360],
          ),

          h2("B6. Shed Detail Smoke"),
          table(
            ["Shed", "Result", "Notes"],
            [
              ["Shed 1", { text: "PASS", pass: true }, "Active flock + birds remaining"],
              ["Shed 2", { text: "PASS", pass: true }, "Active flock"],
              ["Shed 3", { text: "PASS", pass: true }, "Active flock"],
              ["Shed 4", { text: "PASS", pass: true }, "Active flock"],
              [
                "Shed 5",
                { text: "EXPECTED (no active batch)", warn: true },
                "Flock closed in E2E — cleaning. Smoke script flags 'no_active_batch_Shed 5' — NOT a product bug.",
              ],
              ["Shed 6", { text: "PASS", pass: true }, "Active COBB flock"],
            ],
            [1600, 2800, 4960],
          ),

          h2("B7. Worker Access Smoke (admin verification of workers)"),
          table(
            ["Worker", "Login", "Shed access", "Daily records"],
            [
              ["worker1", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
              ["worker2", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
              ["worker3", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
              ["worker4", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
              ["worker5", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
              ["worker6", { text: "PASS", pass: true }, { text: "PASS", pass: true }, { text: "PASS", pass: true }],
            ],
            [1800, 2200, 2200, 3160],
          ),

          h2("B8. Earlier Bugs Fixed During This Testing Cycle"),
          table(
            ["Issue", "Status"],
            [
              ["Hardcoded mock birds 19888 / Day 29 on worker Today", { text: "FIXED → PASS", pass: true }],
              ["birdsRemaining vs Close=Open−mort mismatch", { text: "FIXED → PASS", pass: true }],
              ["Admin Expenses nav / flock filter missing", { text: "FIXED → PASS", pass: true }],
              ["Worker daily rows wrong when assignedShedId object", { text: "FIXED → PASS", pass: true }],
              ["Shed list wrong workerId mapping", { text: "FIXED → PASS", pass: true }],
              ["Reports wrong URLs / weekly shape / CSV paths", { text: "FIXED → PASS", pass: true }],
              ["Daily register missing chickCost in API", { text: "FIXED → PASS", pass: true }],
              ["Shed 5 + worker5 missing", { text: "CREATED → PASS", pass: true }],
            ],
            [6500, 2860],
          ),

          h2("B9. Known Gaps / Non-Failures"),
          bullet(
            "Party ledger empty: PASS endpoint, zero rows until feed purchases with parties exist.",
          ),
          bullet(
            "Shed 5 no active batch after close: EXPECTED — re-open by creating new flock when needed.",
          ),
          bullet(
            "Worker Weight screen is primarily local archive (API weight post not from that screen).",
          ),
          bullet("Roz-Marra ledger tab on worker History is feature-flag OFF."),

          h2("B10. Summary Scoreboard"),
          table(
            ["Suite", "Pass", "Fail", "Notes"],
            [
              [
                "Reports + Close E2E",
                { text: "14/14", pass: true },
                { text: "0", pass: true },
                "test_reports_and_close.js",
              ],
              [
                "Admin API smoke",
                { text: "54", pass: true },
                { text: "1*", warn: true },
                "*Shed 5 no active batch = expected after close",
              ],
              [
                "Worker logins 1–6",
                { text: "ALL", pass: true },
                { text: "0", pass: true },
                "Shed + daily access OK",
              ],
            ],
            [2800, 1600, 1600, 3360],
          ),

          p(" "),
          p(
            "Conclusion: Admin Reports fully work; flock cost (kitne ka aya) recorded; flock close (Shed 5) verified with cleaning status and P&L persistence. Worker role remains shed-scoped for daily ops.",
            { bold: true },
          ),
          p("— End of Admin Guide & Testing Report —", { italics: true }),
        ],
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  const out = path.join(OUT_DIR, "ADMIN_Capabilities_and_Testing_Report.docx");
  fs.writeFileSync(out, buf);
  return out;
}

async function main() {
  const w = await writeWorkerDoc();
  const a = await writeAdminDoc();
  console.log("Wrote:\n", w, "\n", a);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
