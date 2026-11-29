# Long Outstanding & Abnormal Balance — Phase 1 foundation

Draft only. No SAP transaction data, secrets, or customer master committed. No database migration, sidebar change, deployment, or production write.

## Accounting contract (provisional)
- Baseline and movement dates are ISO calendar dates, baseline <= movement. Eligible posting <= baseline and clearing absent or later than baseline.
- GL 11 debit normal, GL 21 credit normal; opposite sign abnormal regardless of age; normal nonzero age >365 days LO; zero OS. Other accounts require explicit approved mapping.
- Clearing on or before movement closes an eligible baseline row. Partial clearing, reversal, opening balance (IB), duplicate handling and report reconciliation need finance validation before rollout.
- Engine uses integer minor units with strict two-decimal input for now; confirm SAP source currency/precision, reject unsupported amounts rather than silently round. API must serialize integer units as strings and convert to display IDR only in aggregation/presentation.
- Signed net for reports; absolute per-line gross for exposure. Pending heatmap uses Open LO and AB independently; mode is controlled by parent, click emits company/group/status/movement. Component consumes display amounts already aggregated in IDR and is not yet wired to API.
- Raw drill-down and XLSX export must use identical scoped predicates and include all matching rows, not just the page.

## Remaining Phase 1
Inspect live schema/auth/authorization and import source, implement immutable versioned snapshots, mapping masters, staging with batch validation, duplicates/quarantine and atomic promotion. Use indexed server aggregates and paginated raw data, no public/client bundle of SAP data. Limit import/export to authorized roles, log access. Reconcile source vs reports before enabling routes. No production migration until reviewed.

## Verification
Run `node --test scripts/balance-monitoring.test.mjs`. Engine assertions executed in isolation before commit; full Next.js build/CI, native component browser test, database and real-workbook reconciliation remain pending.
