---
name: Private medical portal account
description: Access and provisioning rules for the private introductory medical-study portal.
---

The private medical portal uses the normal sign-in flow. Its one designated account may be provisioned on first login only after a successful WhatsApp OTP; do not expose a public route or create the account from an unverified phone claim.

**Why:** The user wants a unique private account for the named learner, not a generic public sign-up or a separate login mechanism.

**How to apply:** Keep the allowlisted phone server-side, verify ownership before creating the account, and grant portal access only to that account.
