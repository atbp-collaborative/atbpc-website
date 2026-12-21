# Scheduler migration checks

`admin-calendar.mjs` runs the scheduler migrations in disposable PGlite PostgreSQL, with local stubs for Supabase authentication. It never connects to a live database.

Use Node with TypeScript stripping support and install `@electric-sql/pglite` in a temporary directory. Set `PGLITE_MODULE` to the file URL of that installation's `dist/index.js`, then run:

```powershell
node --experimental-strip-types tests/database/admin-calendar.mjs
```

Alternatively, install the package where Node can resolve `@electric-sql/pglite` and omit `PGLITE_MODULE`.

The checks cover migration reruns, SQL/TypeScript conflict parity, blocks, all-day and multi-day holds, role/MFA authorization, atomic creation and audit records, full client/project/address/venue intake persistence, public availability, cancellation, and version-aware reapproval. PGlite serializes statements, so the queued-contender check does not exercise independent PostgreSQL connections.
