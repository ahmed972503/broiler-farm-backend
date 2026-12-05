# Pending Requirements

> **Status:** Implementation started (new screens under Admin → **Nayi Sheets**). Purani screens untouched.

**Source:** Voice notes + Excel khata screenshot (`voicenotes/`) — Dec 2026.

### Implementation constraint (locked)

- Saari nayi requirements **bilkul nayi screens / naye routes** pe add hongi.
- **Pehle se bani hui screens ko change / refactor mat karna** (sales, feed, expenses, daily medicine, worker flows, etc. as-is rahen).
- Purane APIs/models **sirf read / reuse** ho sakte hain jahan zaroori ho; unke existing UI flows touch nahi.

### Worker vs Admin (kharcha-related)

| Feature | Worker | Admin |
|---------|--------|-------|
| Blank flock kharcha (kiryana/labour) | Yes — apni shed/flock only | Yes — saari flocks |
| Apni shed feed baqi | Yes | Yes — saari sheds |
| Buyer cash khata | No | Yes |
| Medicine receive/out + paise | No | Yes |
| Feed bags purchase/out + rate | No | Yes |
| Flock P&L (profit) | No | Yes |
| Roz-marra categorized (history) | Already exists | — |

---

## Revised summary (4 deliverables)

| # | Sheet / feature | Purpose (1 line) | Build vs extend |
|---|-----------------|------------------|-----------------|
| **1** | **Buyer Cash Khata** | Excel-style party ledger: Weight×Rate (جمع), payments (بنام), running Balance | **Extend** existing Sales + BuyerPayment |
| **2** | **Medicine Receive + Out** | Stock In (supplier, qty, paise) + Out (doosre farm) — rozana peene wali sheet alag rehti hai | **New** registers (+ optional inventory link) |
| **3** | **Feed Bags Receive + Out** | Bags In (qty, rate, remarks) + Out (doosre farm / chotiyan) | **Extend** FeedPurchase + FeedTransfer; polish admin UI |
| **4** | **Rozana Blank Kharcha** | Khali sheet: kiryana, labour, kapde, kuch bhi — daily add + running + flock total | **New** blank register (categorized Expenses alag / optional bridge) |

**Already in app — touch later only if user asks**

- Worker rozana flock sheet (feed / mortality / peene wali dawai)
- Categorized admin Expenses
- Feed + mortality formulas (user: baad mein check kya add karna hai)

**Explicitly not in this batch:** baaki photo sheets; plastic/screen-feet undecided (optional later).

---

## How we will implement (plan — not started)

Shared approach for all four:

1. `packages/shared` — types + Zod schemas + pure balance/stock helpers  
2. `apps/api` — Mongoose models + admin routes + RBAC  
3. `apps/mobile` admin screens — paper-sheet style tables, Roman Urdu labels where useful  
4. Offline sync mutations where worker/admin may enter offline  
5. Tests for running balance / stock math  

### §1 Buyer Cash Khata

- **API:** `GET /api/sales/ledger/:buyerName` ko chronological **merged rows** do: sale → Credit (weight, rate, amount); payment → Debit; har row pe running `balance`. Opening/prior balance query param ya pehli synthetic row.
- **UI:** Admin → Buyer list → **Khata** screen: columns Date | Description | Weight | Rate | Debit (بنام) | Credit (جمع) | Balance. Sale/payment entry existing flows se; khata read-model.
- **Reuse:** `Sale`, `BuyerPayment`, `calculateBuyerBalance` — naya “ledger row” store zaroori nahi agar merge query se ban jaye.

### §2 Medicine Receive + Out

- **New models:** `MedicineReceive` (date, supplier, medicineName, qty, unit, amount, receivedBy, signed/notes); `MedicineOut` (date, medicineName, qty, destinationFarm, reason, chargedTo, linkReceiveId?).
- **API:** CRUD + `GET stock-summary` = received − out (− daily use later optional).
- **UI:** Admin tabs **Receive** | **Out** | **Stock**. Rozana peene wali dawai **nahi** tootni.

### §3 Feed Bags Receive + Out

- **Reuse:** `FeedPurchase` ≈ Receive (bags, ratePerBag, remarks); `FeedTransfer` `transfer_out` / `transfer_in` ≈ Out / In from other farm.
- **UI gap close:** Admin Feed pe **Transfer** form + **Receive/Out sheets** view; rate screen pe; split lines for badi qty (1500 bags).
- **Fix:** reports party-ledger path inconsistently mounted — wire correct `/api/feed/party-ledger`.

### §4 Rozana Blank Kharcha

- **New model:** `DailyKharchaEntry` (date, description free text, amount, batchId?/farm scope, createdBy) — category **optional**, not required.
- **API:** list by batch/date range; create/update/delete; totals endpoint (running + flock grand total).
- **UI:** Blank lines sheet — add row → running total footer; flock end pe “kul kharcha = X”.
- **Bridge (later):** optional “save as Expense misc” — pehli version independent.

### Suggested build order

1. §4 Blank Kharcha (simplest, high daily use)  
2. §2 Medicine In/Out (clear new domain)  
3. §1 Buyer Khata UI + ledger merge (finance critical)  
4. §3 Feed sheets UI on top of existing APIs  

---

## 1. Buyer / Party Cash Khata (Sales Ledger)

### Goal

Admin ko buyer (murghi uthane wali party) ka **running cash khata** chahiye — bilkul Excel party ledger jaisa — jahan sale aur payment ek hi hisab mein dikhein aur balance har row ke baad update ho.

### Columns (Excel-style)

| Column | Urdu | Behaviour |
|--------|------|-----------|
| Date | — | Entry ki tareekh |
| Description | — | e.g. `Paid Online`, ya blank for sale/lifting row |
| Weight | — | Kg uthaye (sale/lifting rows only) |
| Rate | — | Per-kg rate (manually set / editable) |
| Debit | بنام | Party ki **payment** (cash/online) |
| Credit | جمع | Sale amount = **Weight × Rate** (auto-calc) |
| Balance | — | Running balance after each row |

### Accounting flow

1. **Opening / prior balance** peeche se carry hota hai (jo pehle se lena/dena bacha ho).
2. **Payment** → Debit (بنام) mein jati hai; balance us hisab se adjust hota hai.
3. **Lifting / sale** → Weight × Rate se Credit (جمع) banta hai; yeh amount balance mein **add** hota hai (party ka dena badhta hai).
4. Baad ki **payments** usi balance se **minus** hoti hain.
5. Har row ke baad **updated Balance** dikhe.
6. Negative balance (parentheses style, e.g. `(1,734,658)`) = party abhi bhi farm ko paise **deni** hai.

### Example from sample sheet (13–17 Nov)

| Date | Description | Weight | Rate | Debit (بنام) | Credit (جمع) | Balance |
|------|-------------|--------|------|--------------|--------------|---------|
| — | (prior / after 55L payment context) | — | — | 5,500,000 | — | 1,478,547 |
| 14-Nov | (lifting) | 21,485 | 363 | — | 7,799,055 | (6,320,508) |
| 15-Nov | (lifting) | 13,575 | 362 | — | 4,914,150 | (11,234,658) |
| 17-Nov | Paid Online | — | — | 5,000,000 | — | (6,234,658) |
| 17-Nov | Paid Online | — | — | 4,500,000 | — | (1,734,658) |

- Credit check: `21485 × 363 = 7,799,055`, `13575 × 362 = 4,914,150`.
- Spoken note vs sheet: rate kabhi **373** bola gaya, sheet pe **363/362**; payments memory mein 35/50/39 lakh, sheet pe **55 / 50 / 45** lakh — implementation sheet rules follow kare, not spoken approximations.

### Rules (must)

- [ ] Per-**buyer/party** running ledger (not only per single sale invoice).
- [ ] Sale/lifting row: enter Weight + Rate → Credit auto = Weight × Rate.
- [ ] Payment row: Description (e.g. Paid Online) + Debit amount; Weight/Rate empty.
- [ ] Running Balance after every row; show owed amount clearly (paren / negative convention).
- [ ] Prior receivable/payable balance carries into new period.
- [ ] Admin-only (workers must not see financial khata) — existing RBAC ke mutabiq.

### Out of scope for now

- Implementation / UI / API changes (wait until remaining requirements are captured).
- Feed bag party ledger (already separate feature) — yeh **cash buyer khata** hai, feed boriyon wala nahi.

### Open questions (confirm later)

- Balance sign convention UI pe: parentheses only, red/green, or “Party dena / Farm dena” labels?
- Payment methods beyond “Paid Online” (cash, bank, cheque)?
- Multiple buyers; search/filter by buyer name/phone?
- PDF/CSV export of this khata?

---

## 2. Medicine Stock — Receive (In) + Out Sheets

> **Note:** Yeh **stock / purchase / transfer** sheets hain. Existing **rozana peene wali dawai sheet** (birds ke paani mein dawai) alag feature hai — usko replace nahi karna.

### Goal

Medicine ka **stock hisab** rakhna — kitni medicine **receive** hui (kharidi / aayi), aur kitni **out** gayi (doosre farm / emergency transfer). Taake jab bill / charge settle ho, sirf **hamare farm** wali medicine charge ho; jo doosre farm chali gayi woh galat tarah saade hisab pe na lage.

### A. Medicine Receive sheet (In)

Jab medicine farm pe aaye / main bande ne receive ki:

| Field | Meaning |
|-------|---------|
| Date / kab aayi | Receive date |
| Received by | Main banda / jis ne li |
| Supplier name | Kis party / shop se aayi |
| Medicine name | Proper dawai ka naam |
| Quantity | Kitni (e.g. 10 litre, bottles, packs) |
| Amount (paise) | Kitne paise bane / bill amount |
| Notes / sign | Paper pe signed sheet bhi hoti hai — digital pe optional remark / “signed” flag |

**Source context:** Ab paper pe kai sheets ban jati hain (1st, 2nd, 3rd signed). App mein **ek proper Receive Medicine sheet/register** chahiye jahan yeh sab fields hon.

### B. Medicine Out sheet (Out / transfer)

Jab receive ki hui medicine farm se **bahar** jaye:

| Field | Meaning |
|-------|---------|
| Date | Out / transfer date |
| Medicine name | Kaunsi dawai |
| Quantity out | Kitni gayi (e.g. 2 litre) |
| Destination | Kis farm / kis ko di |
| Reason | e.g. Emergency, doosra farm maang gaya |
| Linked receive (optional) | Kis receive batch / stock se nikali |
| Charged to | **Doosra farm** (ya jis pe bill jana chahiye) — saade farm pe auto-charge na ho |

**Example (voice):**

1. Receive: **10 litre** medicine aayi (Receive sheet pe).
2. Emergency: kisi ne **2 litre** doosre farm pe le gayi.
3. Out sheet pe 2 litre record → baqi stock **8 litre**; bill settle karte waqt 2 litre **doosre farm** ke hisab pe, hamare farm pe nahi.

### Rules (must)

- [ ] Alag registers: **Medicine Receive (In)** aur **Medicine Out**.
- [ ] Receive: supplier + medicine name + quantity + amount + date (+ received by).
- [ ] Out: quantity + destination farm/person + reason; stock / charge saade farm se adjust.
- [ ] Out entries is liye zaroori hain ke baad mein “foot / settle” karte waqt galat charge na lage.
- [ ] Running stock ideal: `received − out − (shed pe istemal, agar link ho)` — shed daily-peena link baad mein decide.
- [ ] Admin (aur jo role medicine stock dekhe) — workers ko financial amount hide karna optional/open.

### Explicitly not this section

- Rozana “paani mein peene wali” dawai list (already in app as daily medicine sheet).
- Vaccination schedule sheet (already separate).

### Open questions (confirm later)

- Pehli line voice mein “roz tak peena / poore paise” — kya dosing schedule poochha tha, ya sirf stock sheets? (Abhi stock In/Out assume kiya.)
- Units: litre / ml / bottle / pack — free text ya fixed unit list?
- Out ke baad doosre farm ka alag receivable/khata banana hai ya sirf note?
- Expiry / “life” (shelf life) Receive pe required field hai?
- Paper “signed 3rd sheet” → app pe photo upload + signed checkbox?

### Confirmed set (voice follow-up)

User ne confirm kiya ke yeh teen cheezein proper hain / chahiye:

1. **Rozana / daily sheet** (peene wali / har-roz wali — existing daily flow)
2. **Medicine Receive** sheet
3. **Medicine Out** sheet

---

## 3. Feed / Stock Bags — Receive (In) + Out Sheets

> Medicine In/Out jaisa pattern, lekin **boriyan / bags** (feed ya stock) ke liye. Doosre farm ko bags dena track ho, taake saade farm pe galat charge na lage.

### Goal

Jab bags **aayein** (receive) aur jab bags **bahar** jayein (out / doosre farm), dono ki **alag sheets** hon — screen pe rate + quantity dikhe, remarks likhne ki jagah ho, aur Out pe clear ho ke kitni bags kis farm gayi.

### A. Receive (In) sheet — bags

| Field | Meaning |
|-------|---------|
| Date | Kab aayi |
| Item / type | e.g. feed bags (dana) |
| Quantity | Kitni bags (example voice: **1500 bags**) |
| Rate | Dana / bag rate — **screen pe dikhe** jab receive entry ho |
| Amount | Auto ya manual (qty × rate) |
| Remarks / rest | **Likhne ki jagah** (notes, partial unload, do dafa entry, etc.) |
| Received by / supplier | Optional — medicine receive jaisa |

**Voice notes:**

- Badi quantity ek saath aa sakti hai (e.g. 1500 bags); entry pad pe **do dafa / split** karke bhi ho sake.
- Rate receive ke waqt screen pe nazar aaye.

### B. Out sheet — bags (doosre farm / transfer)

| Field | Meaning |
|-------|---------|
| Date | Out date |
| Quantity out | Kitni bags gayi (examples: **900**, **100**) |
| Destination | Doosra farm / unki chotiyan (chicks) ke liye, etc. |
| Reason | Transfer, emergency, maang, etc. |
| Charged to | **Doosra farm** — saade hisab pe poori receive mat lagaao |
| Remarks | Optional |

**Voice example:** Saadi taraf se bags out — maslan 900 bags / 100 bags doosre farm di chotiyan waste; banda le jaye → **Out sheet** pe record. Receive + Out mil ke stock/charge clear rahe.

### Related mention — plastic / bada screen (feet)

Same voice mein **plastic / bada screen** bhi aaya: ~**80–90 feet** sheet/screen aayi. Possible ke:

- ya to **alag material In sheet** (feet mein), medicine/feed jaisa In (+ Out agar transfer ho),  
- ya sirf feed-bags wale In ka example mix ho gaya.

**Open:** Plastic/screen (feet) alag sheet chahiye ya sirf bags?

### Explicitly out of this batch

- Jo **sale / payment / buyer khata** sheets hain → pehle se §1; dobara mat mangna.
- Jo baaki sheets user ne **photo** ki thin lekin is kaam ke saath **nahi** chahiye → ignore for now.
- **Feed + mortality** wala existing module → baad mein user khud batayega usme kya add karna hai ya nahi; abhi change mat karo.

### Rules (must)

- [ ] **Feed/stock bags Receive (In)** sheet: qty, rate (visible on screen), remarks, date.
- [ ] **Bags Out** sheet: qty, destination farm, reason; charge/stock saade farm se adjust.
- [ ] Pattern medicine In/Out jaisa rahe (consistent UX).
- [ ] Large receive split/multiple lines allowed (do dafa entry).
- [ ] Do **not** implement until remaining requirements finish + explicit go-ahead.

### Open questions

- Sirf **feed bags**, ya general “stock bags” (kisi bhi item)?
- Plastic / screen **feet** wali In sheet alag banaani hai?
- Existing feed purchase + feed-transfer APIs reuse, ya bilkul nayi “sheet” UI jaise paper register?

---

## 4. Rozana Kharcha — Blank Daily Expense Sheet

> Voice clarification (“nahi… ek sheet khali blank hove”): yeh **§3 bags In/Out se alag** hai. Ek **khali / blank sheet** chahiye jahan koi bhi rozana kharcha likha ja sake — fixed category form nahi, free entry.

### Goal

Har din (ya jab bhi kharcha ho) ek **blank expense sheet** pe likho: jo bhi samaan / kharcha aaya. Running total badhta rahe. Jab sheet / page / flock mukammal ho, **poora page / flock total** dikhe (e.g. is flock mein kiryana-type kharcha **1½ lakh**).

### Kya likh sakte hain (examples — kuch bhi)

- Kiryana / khane-peene ka samaan  
- Labour / mazdoori / “varti” (wages)  
- Kapde / koi bhi samaan jo aaya  
- Koi bhi other farm kharcha jo fixed “Feed / Medicine / Sale” sheet pe nahi jaata  

Matlab: **generic daily miscellaneous expense register** — blank lines, user khud description + amount bhare.

### Behaviour

| Concept | Detail |
|---------|--------|
| Blank lines | Sheet pe khali rows; har entry: date (optional if “today”), description, amount |
| Day 1 example | Kiryana pe **8,000** → sheet total **8,000** |
| Day 2 example | Kapde **4,000** add → pehle 8,000 + 4,000 = **12,000** running |
| Daily add | Har nayi entry pe **running total** update |
| Page / flock total | Jab sheet mukammal / poora page / poora flock — dikhao: “is page / flock mein total kharcha = X” (voice: e.g. **1½ lakh** kiryana wagaira pe) |

### Fields (minimal)

| Field | Meaning |
|-------|---------|
| Date | Roz / entry date |
| Description | Free text — kya kharcha (kiryana, labour, kapde, …) |
| Amount (Rs) | Kitna laga |
| Running total | Sheet pe chalta jama |
| Page / flock total | Mukammal sheet ya flock-level sum |

### Rules (must)

- [ ] **Blank / free-form** sheet — koi sirf-fixed category force na ho (chips/suggestions OK, required nahi).
- [ ] Rozana entries add hoti rahen; **running total** hamesha dikhe.
- [ ] Page complete / flock complete pe **grand total** clear dikhe.
- [ ] Ye buyer khata (§1), medicine In/Out (§2), bags In/Out (§3) se **alag** module/sheet.
- [ ] Existing categorized Expenses (Chicks, Feed, Medicine, …) ke saath overlap baad mein decide — abhi yeh “blank har cha register” alag spec hai.
- [ ] Do **not** implement until explicit go-ahead.

### Open questions

- Scope: per **shed**, per **flock/batch**, ya poori farm ek sheet?
- “Poora page” = UI pe page break / print page, ya sirf flock-end total?
- Labour ko alag Staff payroll se link karna hai ya yahan sirf note+amount?
- Photo/bill attach optional?

---

## 5. Future idea — SuperAdmin + per-customer screen on/off

> **Status:** Idea only — not in current build batch. Feasibility: **haan, possible.**

### Problem

App **versatile / multi-customer** banani hai. Har customer ki requirements alag:
- Kisi ko Buyer Khata + Blank Kharcha chahiye
- Kisi ko Medicine In/Out nahi chahiye
- Kisi ko sirf feed bags sheets

SuperAdmin customers ke hisaab se **screens on/off** kare jo woh customer chahe.

### Possible architecture (high level)

| Layer | Idea |
|-------|------|
| **Tenant / Customer** | Har farm/company = ek `tenant` (customer account) |
| **SuperAdmin** | Platform-level role — saare customers manage; app screens ka feature catalog |
| **Feature flags** | Per tenant: `{ buyerKhata: true, medicineStock: false, blankKharcha: true, ... }` |
| **Admin (customer)** | Sirf apne tenant ka data; menu mein **sirf enabled** screens |
| **Worker** | Wahi flags + existing RBAC |

Nayi sheets (§1–§4) pehle se **alag screens** hon → flags se on/off easy (purani screens break kiye baghair).

### Feasibility

- **Haan possible** — common SaaS pattern (feature flags / entitlements).
- Abhi monolith mein bhi shuru ho sakta hai: `Tenant` + `enabledFeatures[]` + nav filter.
- Baad mein billing/plans (Basic vs Pro) same flags pe map ho sakte hain.

### Out of scope for now

- SuperAdmin UI, multi-tenant DB isolation, billing — **abhi implement nahi**.
- Pehle §1–§4 nayi screens; flags tab wire karna jab multi-customer seriously start ho.

---

## 6. _(next requirement)_

<!-- Append new sections as more voice notes / specs arrive. Do not implement until explicitly asked. -->
