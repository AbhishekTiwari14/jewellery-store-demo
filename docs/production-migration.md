# Production migration checklist

This demo is not production-ready merely because it deploys.

- Replace fictional legal/business text, policies, tax/shipping/returns rules and customer communications after legal review.
- Set `DEMO_MODE=false`; remove public viewer and simulator/reset access; provision named least-privilege staff accounts with MFA/SSO via a production identity design.
- Perform a separate reviewed implementation for live payments. Add capture/refund reconciliation, disputes, settlement reporting, PCI/privacy review and key rotation. Never reuse Test Mode logic by changing a key prefix.
- Move to a production Atlas tier, backups/PITR, alerts, stable/private network access, tested restores, capacity planning and index/query monitoring.
- Replace process-local rate limiting with shared durable limiting; add WAF/bot/abuse controls and security monitoring.
- Define data classification, consent records, retention/deletion, access/export requests, incident response and vendor DPAs. Never migrate demo customer records.
- Add transactional boundaries/reconciliation for multi-item settlement failure recovery and operational runbooks for stuck reservations/webhooks/cron.
- Configure verified production email/media/analytics environments with least-privilege keys and deletion/retention policies.
- Run independent security, accessibility (WCAG 2.2 AA), privacy and load reviews across the supported browser/device matrix.
- Add CI/CD protected environments, dependency/SAST/secret scanning, preview isolation, approval gates, observability/SLOs and rollback drills.
- Validate currency/tax/accounting, invoices, inventory valuation and refund/return rules with qualified advisors.
