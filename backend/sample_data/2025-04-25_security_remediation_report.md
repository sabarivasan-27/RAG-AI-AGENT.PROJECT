# Security remediation report: Pulse
Owner: Kavya Iyer
Date: 25 April 2025

All 3 high-severity findings from the SecureAxis audit are fixed and verified by a SecureAxis retest on 24 April 2025.

| Finding | Fix |
|---|---|
| Cross-clinic booking access | Every booking query is now scoped to the signed-in clinic; added tests. |
| Unverified payment webhooks | Razorpay webhook signatures are verified; unsigned calls are rejected. |
| No login rate limiting | 5 failed logins lock the account for 15 minutes. |

Decision: Pulse is cleared for the 6 May 2025 launch. Approved by Rahul Verma.
