# Edge Function secrets

Configure these values in the Supabase project's secret manager before deploying the OTP functions:

- `OTP_HASH_SECRET`: a randomly generated secret with at least 32 bytes. Keep the same value for `signup-otp-start`, `signup-otp-complete`, `send-otp`, and `reset-password-via-otp`. Rotating it invalidates OTPs that are currently outstanding.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`: required by `signup-otp-start` and `send-otp`.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: the Edge Functions use these server-side credentials; never expose the service-role key to the frontend.

Use the Supabase CLI or dashboard secret manager to configure values. Do not commit real secrets or deploy these changes until the migration and functions have been reviewed and tested.
