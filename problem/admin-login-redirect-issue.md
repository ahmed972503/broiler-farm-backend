# Issue Report: Admin Login Redirecting to Worker Dashboard

**Date:** 2026-11-28  
**Component:** Authentication, Role Routing & Route Guard  
**Impacted Application:** Mobile / Web App (`@broiler/mobile`)  
**Status:** Resolved  

---

## 1. Problem Description
When logging in with **Admin** credentials (`admin / admin123`), the application redirected the user to the **Worker Dashboard** (`/(worker)/today`) instead of the **Admin Dashboard** (`/(admin)/dashboard`).

---

## 2. Root Cause Analysis (Wajah)

The issue occurred due to a combination of three factors:

### A. Route Persistence Across Sessions (`@broiler_farm_last_route`)
To support browser refresh without losing user progress, the app persists the active pathname into `AsyncStorage` under the key:
```
@broiler_farm_last_route
```
When a worker was previously active on the farm register screen, this key held the value:
```
"/(worker)/today"
```

### B. Missing Cleanup on User Logout
When the user logged out from the worker account, `useAuthStore.ts` cleared the auth token and user object, but **did not clear** `@broiler_farm_last_route`:
```ts
// BEFORE (Bug):
logout: async () => {
  await AsyncStorage.removeItem(AUTH_USER_KEY);
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  await AsyncStorage.removeItem(AUTH_REFRESH_KEY);
  // @broiler_farm_last_route was NOT removed!
}
```

### C. Blind Redirection in Root Layout (`_layout.tsx`) & Index Screen (`index.tsx`)
In `_layout.tsx`, the route listener observed that the user had just authenticated while on `/login` (`inAuthGroup`). It retrieved `@broiler_farm_last_route` from storage without verifying if that route was permitted or intended for the new user's role:
```ts
// BEFORE (Bug in _layout.tsx):
if (inAuthGroup) {
  AsyncStorage.getItem("@broiler_farm_last_route").then((savedRoute) => {
    if (savedRoute && savedRoute !== "/login") {
      router.replace(savedRoute as any); // Stale worker route loaded for Admin!
    } else {
      router.replace(user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today");
    }
  });
}
```
Because the previous worker route was still in storage, the newly logged-in Admin was forcibly sent to `/(worker)/today`.

---

## 3. Solution & Fix Implementation (Mukammal Hal)

The issue was fixed at four levels to guarantee strict role separation:

### 1. Direct Role Navigation on Login (`login.tsx`)
Immediately after credentials are authenticated, the login screen explicitly computes the target dashboard according to `user.role`, saves it, and navigates immediately:
```ts
// apps/mobile/app/(auth)/login.tsx
await setAuth(res.data.user, res.data.accessToken, res.data.refreshToken);
const targetRoute = res.data.user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today";
await AsyncStorage.setItem("@broiler_farm_last_route", targetRoute);
router.replace(targetRoute as any);
```

### 2. Immediate Role Dispatch in Layout Guard (`_layout.tsx`)
In `_layout.tsx`, if authentication is triggered from the login screen (`inAuthGroup`), the stale saved route is bypassed in favor of the user's role dashboard:
```ts
// apps/mobile/app/_layout.tsx
if (inAuthGroup) {
  const target = user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today";
  AsyncStorage.setItem("@broiler_farm_last_route", target).catch(() => {});
  router.replace(target as any);
}
```

### 3. Role-Permission Check in Root Index (`index.tsx`)
In `index.tsx`, when loading saved routes on launch, a role-compatibility check ensures that an Admin is never routed into `/(worker)` and a Worker is never routed into `/(admin)`:
```ts
// apps/mobile/app/index.tsx
if (user?.role === "worker" && saved.startsWith("/(admin)")) {
  setTargetRoute("/(worker)/today");
} else if (user?.role === "admin" && saved.startsWith("/(worker)")) {
  setTargetRoute("/(admin)/dashboard");
} else {
  setTargetRoute(saved);
}
```

### 4. Storage Cleanup on Logout (`useAuthStore.ts`)
Logging out now completely purges `@broiler_farm_last_route`:
```ts
// apps/mobile/src/store/useAuthStore.ts
logout: async () => {
  await AsyncStorage.removeItem(AUTH_USER_KEY);
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  await AsyncStorage.removeItem(AUTH_REFRESH_KEY);
  await AsyncStorage.removeItem("@broiler_farm_last_route");
  set({ user: null, token: null, refreshToken: null, isAuthenticated: false, isLoading: false });
}
```

---

## 4. Verification & Testing
- **TypeScript Compilation:** Ran `npx --workspace=@broiler/mobile tsc --noEmit` — 0 errors.
- **Admin Login Verification:** Logging in with `admin` now lands directly on `/(admin)/dashboard`.
- **Worker Login Verification:** Logging in with `worker1` lands directly on `/(worker)/today`.
- **Cross-Session Safety:** Switching accounts or logging out guarantees no residual route bleeding.
