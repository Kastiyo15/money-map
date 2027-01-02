# Money Map 1.3.0: data safety and accurate figures

Complete replacement for 1.2.1. Existing data, backups and sync files keep working; nothing is reset.

## Before you update
1. Download a backup from Settings.
2. Replace the repository files with these, then close every Money Map tab and viewer and reopen.
3. Update every device before editing. 1.2.1 ignores start dates and overdrafts, so its totals would differ.

## Data safety
- Sample figures are never uploaded. Sync pauses while they show, and "Go back to my numbers" restores yours.
- Changes typed over the sample are copied to Earlier versions before anything replaces them.
- If there is no room to keep a copy, nothing is replaced.
- Update balances loads the chosen date's own figures and saves only the balances you change.
- Removing a past balance can be undone, and happens only when you save.

## Figures
- Payroll deductions come off on payday.
- ISA payments stay counted after their date passes. Limits are held per tax year, and the £12,000 cash ISA limit for under-65s applies from 6 April 2027.
- Typed goals move on from a dated figure. Goals sharing an account or payment split it.
- Income, bills, subscriptions and deductions can have a start date.
- Current accounts can be overdrawn. Future balances are refused, and any already saved don't count until their date.
- The forecast starts from your current account balance and shows the lowest point before payday.

Edit `src/`, then run `npm run build`, `npm run check` and `npm test`.
