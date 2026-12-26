# Money Map — INF-6 and INF-7
Apply this changes-only ZIP to the repository **after INF-4**. Upload all files together. No old files need deleting. Preserve the private storage and backup/sync repositories; do not reset your browser data.

## INF-6
- Hosted HTML, CSS, scripts, install manifest/icons and app-scoped service worker are separate. The source is organised into `src/core/` (constants/helpers, calculations, state schema, backup, encryption, sync) and `src/app/` (state/config, storage, feedback, rendering, backup/recovery, sync service, finance UI, motion/dialogs, plan UI, navigation and startup).
- The original closures intentionally remain intact in generated `js/core.js` and `js/app.js`. These source sections share lexical state and are composed in listed order by `tools/build.mjs`; they are not independently imported ES modules. This is a low-risk staged modularisation, not a rewrite of state or sync logic. Edit source, not generated scripts.
- `npm run build` generates the hosted bundles, service worker and `money-map-local.html` (single-file direct-open fallback). `npm run check` verifies reproducible output; `npm test` runs the existing self-tests, widget redaction, and new status/offline checks. Node 22+; no install required.
- Hosted CSP permits same-origin scripts and worker assets (no inline scripts); existing inline CSS is retained. GitHub is still the only external connection target. Local single-file fallback retains original inline CSP; no service worker in file mode.
- Cache only explicit public shell URLs. Never cache private finance data, authenticated requests, other apps or arbitrary responses. New worker waits for prior Money Map documents to close; close all tabs and embedded viewers, then reopen. Data, crypto, storage schema, remote file names and sync algorithms are unchanged.

## INF-7
Settings → Backup & sync overview → Share backup and sync status. Off by default. Shares only a fixed sync-state enum, recovery availability, last export-request timestamp (not proof of file completion) and report timestamp. Web Locks required; disable removes owned report. Reports are device-local, readable by trusted same-origin pages and never uploaded. Dashboard must be registered and updated with INF-7. Existing private widget consent is independent.

## Verification
48 original in-memory self-tests, two widget redaction checks and six new service-worker/status tests passed. Service worker checks use a test double; live browser and PWA tests are still required (browser binary missing).
1. Back up existing data first. Deploy complete files. Check all views, totals, forms, settings, mobile sheets, sample/real data safeguards and the self-test tab.
2. Test sync using a disposable private repository/account. Confirm encryption and conflicts work as before. Do not test against production data unless explicitly authorised.
3. Wait for offline ready, close/reopen offline, edit disposable data, reconnect. Verify existing local records and sync. Confirm install, safe area, iframe and standalone.
4. Toggle status sharing; MySpace → Settings → Backup should show only metadata. Export and confirm timestamp changes; turn sharing off and confirm removal. If using direct file, open money-map-local.html instead of relying on a browser allowing external file scripts.
5. Revert the commit for rollback. If an installed worker serves older shell, close all Money Map windows/viewers, reopen online and wait for update. Never clear origin storage.
