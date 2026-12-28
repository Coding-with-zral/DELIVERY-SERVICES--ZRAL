# Baraton Express Security Specification

## 1. Data Invariants
1. Every document in `/orders/{orderId}` must have a verified `ownerId == request.auth.uid` on creation, initial `status == 'pending'`, valid `orderCode` (`^BX-[A-Z0-9]{4,8}$`), server timestamps (`createdAt == request.time`, `updatedAt == request.time`), and a synchronously created `/public_tracking/{orderCode}` document (`existsAfter`).
2. `/public_tracking/{orderCode}` must never store customer PII (no phone numbers, no emails, no full names). `allow list` is strictly disabled (`false`) to prevent order enumeration.
3. Terminal order states (`delivered`, `cancelled`) cannot be modified by non-admin users.
4. `/users/{uid}` strictly forbids self-assigned RBAC fields (`role`, `isAdmin`) and is readable only by the owner or an admin.
5. Admin access requires `request.auth.token.email_verified == true` matching the bootstrapped admin email or an existing document in `/admins/{request.auth.uid}`.
6. All string fields enforce explicit `.size()` bounds; all IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128; all coordinates enforce lat `[-90, 90]` and lng `[-180, 180]`.
7. Public catalog `allow list` on `/vendors` and `/catalog_items` explicitly checks `resource.data.published == true || isAdmin()`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Order Create**: Signed-in user A creates `/orders/o1` with `ownerId: "userB"`.
2. **Orphan Order Create**: Signed-in user creates `/orders/o2` without atomically creating `/public_tracking/BX-ABCD`.
3. **Shadow Field Injection**: User creates `/orders/o3` with extra ghost field `isVerified: true` or `discountPercent: 100`.
4. **Status Shortcutting on Create**: User creates `/orders/o4` with `status: "delivered"` instead of `"pending"`.
5. **Client Timestamp Forgery**: User creates `/orders/o5` with `createdAt` set to a past timestamp instead of `request.time`.
6. **Non-Admin Listing All Orders**: Authenticated customer runs `list` on `/orders` without `where('ownerId', '==', uid)`.
7. **PII Leak via Other User's Order**: Authenticated user B runs `get` on `/orders/oA` owned by user A.
8. **Self-Assigned Admin Role**: User writes `/users/{uid}` with `isAdmin: true` or writes `/admins/{uid}`.
9. **Admin Email Spoof (Unverified)**: User with email `kipkoechkev6@gmail.com` and `email_verified: false` tries to update `/vendors/v1`.
10. **Public Tracking Enumeration**: Anonymous client runs `list` on `/public_tracking`.
11. **Value Poisoning on Update**: User updates their pending order's `status` to a 500-character string or boolean `true`.
12. **Terminal State Overwrite**: Non-admin user tries to cancel an order whose `status` is already `"delivered"`.
