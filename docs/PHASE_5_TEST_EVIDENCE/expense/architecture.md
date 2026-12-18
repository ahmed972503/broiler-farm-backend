# Expense offline architecture (Phase 5 inspection)

Flags not changed. `ROZ_MARRA_LEDGER_ENABLED` remains false.

## Blank Kharcha (`apps/mobile/app/(worker)/kharcha.tsx`)
- Online: `POST /api/sheets/kharcha`
- OfflineStore: none
- Idempotency/queue: none at client

## Roz-Marra (`ExpenseSection` + `saveHandlers.handleSaveExpense`)
- Gated by `ROZ_MARRA_LEDGER_ENABLED` (false)
- Local: AsyncStorage `@broiler_farm_offline_expenses_v2`
- Online attempt: `POST /api/expenses`
- On API failure: console warn “will sync later” but **no** `OfflineStore.enqueueMutation('EXPENSE')`
- Server: `syncService` supports `EXPENSE` entity

## Missing work before enabling Roz-Marra for offline production
1. Enqueue EXPENSE with clientMutationId
2. Drive sync via `/api/sync`
3. Verify worker auth on expense create
4. Isolated DB + device airplane tests
