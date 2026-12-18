# Offline architecture (code inspection + unit tests)

## Storage
- Primary: `expo-sqlite` sync_queue + entity_cache + conflict_audit_log
- Fallback: AsyncStorage web queue keys (`@broiler_offline_sync_queue_v1`, …)
- Weight archive: AsyncStorage `@broiler_farm_multi_flock_weights_v2` (still local)

## Queue
- `OfflineStore.enqueueMutation(entity, action, payload, clientMutationId?)`
- Idempotent by `clientMutationId`
- `useSyncStore.syncWithServer` POSTs `/api/sync`; removes synced/conflict/duplicate IDs
- Phase 3: 401 → one refresh-token retry then re-POST

## Operations
| Operation | Offline enqueue | Server entity |
|-----------|-----------------|---------------|
| Daily entry (daily-entry / today feed+chooza) | Yes `DAILY_RECORD` | syncService DAILY_RECORD |
| Weight sample | Yes `WEIGHT_RECORD` (Phase 3 wired) + local AsyncStorage archive | syncService WEIGHT_RECORD |
| Worker kharcha expenses | No OfflineStore usage found | N/A while ROZ_MARRA flag off |

## Device scenarios (airplane / restart / interrupt)
**BLOCKED** — no emulator; not executed. Unit coverage: offlineStore + sync store tests only.
