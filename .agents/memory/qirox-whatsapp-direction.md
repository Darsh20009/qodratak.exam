---
name: QIROX WhatsApp direction
description: The current QIROX Project WhatsApp API supports sending messages but does not document inbound webhooks.
---

The current QIROX integration is an outbound fallback only. Interactive student replies are received through the internal Baileys WhatsApp session; keeping the QIROX send path enabled does not provide inbound messages while that session is disconnected.

**Why:** The supplied QIROX API contract documents POST send endpoints for WhatsApp, email, and a generic API channel, but no inbound webhook or event subscription.

**How to apply:** Use the existing QIROX project configuration for outbound WhatsApp and email, keeping SMTP as an email fallback. Do not promise fully interactive WhatsApp quizzes during a Baileys outage unless QIROX supplies an authenticated inbound webhook; if it does, route it into the existing inbound bot handler with signature verification and message deduplication.

Channel-specific WhatsApp keys may be accepted by the WhatsApp send endpoint while the subscription-read endpoint returns 403.

**Why:** An authorized single-message test returned HTTP 202 with the same configuration that was rejected by the read-only subscription check. A subscription permission failure alone is not proof that sending credentials are invalid.

**How to apply:** Verify the intended endpoint with an explicitly authorized test recipient. Treat HTTP 202 as provider acceptance for processing, not confirmation of delivery to the phone.