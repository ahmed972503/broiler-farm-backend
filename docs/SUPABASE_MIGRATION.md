# Neon → Supabase (full Postgres DB shift)

Is app pehle se **standard Postgres** (`pg` + `DATABASE_URL`) use karti hai.  
Supabase bhi Postgres hai — **code rewrite nahi**, mainly **connection string + data migrate**.

App auth abhi bhi **JWT (apps/api)** pe hai. Yeh guide **sirf database** shift karti hai (users/sheds/JSONB tables). Supabase Auth optional baad mein.

---

## 0. Pehle decide

| Item | Value |
|------|--------|
| Source | Current Neon `DATABASE_URL` (direct, **non-pooler** for dump) |
| Target | Supabase project Postgres |
| Downtime | Short — dump ke baad API ko nayi URL pe point karo |

---

## 1. Supabase project banao

1. Open [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. **New project** → region (closest, e.g. Singapore / Mumbai)
3. Strong DB password save karo
4. Project create hone do (1–2 min)

---

## 2. Connection strings copy karo

Supabase → **Project Settings → Database**

| Use | Which URL |
|-----|-----------|
| App runtime (API) | **Connection pooling** → Mode **Transaction** → URI (`…pooler.supabase.com:6543…`) |
| `pg_dump` / restore / migrations | **Direct connection** → URI (`…db.….supabase.co:5432…`) |

Dono mein password replace karo. SSL usually `?sslmode=require`.

Example shapes:

```text
# App (.env) — pooler
DATABASE_URL=postgresql://postgres.XXXX:PASSWORD@aws-0-….pooler.supabase.com:6543/postgres

# Dump/restore only — direct
DATABASE_URL_DIRECT=postgresql://postgres:PASSWORD@db.XXXX.supabase.co:5432/postgres
```

---

## 3. Data migrate (Neon → Supabase)

### Easy path (script — Node, no pg_dump needed)

1. Supabase **direct** string set karo (`db.*.supabase.co:5432`)
2. Neon direct URL auto-load hoti hai `apps/api/.env` → `DATABASE_URL_UNPOOLED` se
3. Repo root se:

```powershell
$env:SUPABASE_DATABASE_URL = "postgresql://postgres:PASS@db.XXXX.supabase.co:5432/postgres"
powershell -ExecutionPolicy Bypass -File scripts/migrate-neon-to-supabase.ps1
```

Ya seedha:

```powershell
$env:SUPABASE_DATABASE_URL = "postgresql://postgres:PASS@db.XXXX.supabase.co:5432/postgres"
cd "D:\Poultary Farm\apps\api"
node ..\..\scripts\migrate-neon-to-supabase.mjs
```

Optional classic dump: `$env:USE_PG_DUMP="1"` (needs `pg_dump`/`pg_restore` on PATH).

### Manual path

```powershell
# 1) Dump from Neon (custom format)
pg_dump "%NEON_DATABASE_URL%" --format=custom --no-owner --no-acl -f broiler_neon.dump

# 2) Restore into Supabase (direct URL)
pg_restore --dbname="%SUPABASE_DATABASE_URL%" --no-owner --no-acl --clean --if-exists broiler_neon.dump
```

Agar `pg_restore` extensions pe fail kare (Neon-only extensions), errors ignore karke tables check karo — app ko chahiye:

- Native: `users`, `sheds`
- JSONB (auto-created on first API use bhi):  
  `batches`, `daily_records`, `sales`, `buyer_payments`, `daily_kharcha_entries`, `feed_issues`, `feed_purchases`, … (baqi `createNeonModel` tables)

---

## 4. App `.env` update

File: `apps/api/.env` (create if missing; copy from `.env.example`)

```env
DATABASE_URL=postgresql://postgres.XXXX:PASSWORD@….pooler.supabase.com:6543/postgres
# optional alias
POSTGRES_URL=postgresql://postgres.XXXX:PASSWORD@….pooler.supabase.com:6543/postgres
```

Neon URLs hata do / comment.

---

## 5. Verify

```powershell
cd "D:\Poultary Farm"
npm start
```

Check:

- API log: Postgres initialized / tables verified  
- Login: `admin` / `admin123` (agar dump mein same users)  
- Admin → Nayi Sheets → buyers / flocks  
- Worker kharcha

SQL (Supabase → SQL Editor):

```sql
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM sheds;
SELECT COUNT(*) FROM sales;
SELECT COUNT(*) FROM batches;
```

---

## 6. Cutover checklist

- [ ] Supabase project created  
- [ ] Dump from Neon direct URL  
- [ ] Restore to Supabase direct URL  
- [ ] `apps/api/.env` → Supabase **pooler** `DATABASE_URL`  
- [ ] Local `npm start` OK  
- [ ] Production host env vars updated (Vercel/Railway/etc.)  
- [ ] Neon project pause/delete **sirf** jab 1–2 din stable ho  

---

## Notes / pitfalls

1. **Pooler vs Direct** — app = pooler (`6543`); dump/restore = direct (`5432`).  
2. **SSL** — `pg` pehle se `rejectUnauthorized: false` use karta hai; Supabase ke saath OK.  
3. **Empty Supabase** — agar dump skip karo, pehli API start pe `users`/`sheds` create + default admin/worker seed ho sakte hain; baqi JSONB tables pehli hit pe banti hain — **purana farm data nahi aayega**.  
4. **Supabase Auth** is migrate mein include nahi — baad mein alag step.  
5. Disk: D: pe space kam ho to dump file `C:\Users\mahme\AppData\Local\Temp\` pe rakho.

---

## Cutover command (jab Supabase ready ho)

Neon URLs pehle se `apps/api/.env` mein hain. Sirf Supabase direct URI set karke migrate:

```powershell
$env:SUPABASE_DATABASE_URL = "postgresql://postgres:PASS@db.XXXX.supabase.co:5432/postgres"
powershell -ExecutionPolicy Bypass -File "D:\Poultary Farm\scripts\migrate-neon-to-supabase.ps1"
```

Phir `apps/api/.env` mein `DATABASE_URL` (aur `DATABASE_URL_UNPOOLED`) ko Supabase **pooler** / direct se replace karo, `npm start` se verify.
