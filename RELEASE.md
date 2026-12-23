# Emotion 0.9 release checklist

Use fictional accounts until security, safety and privacy reviews are complete. These steps prepare a staging build. No hosted service or store listing is included.

## API

1. Provision PostgreSQL with pgvector. Use encrypted connections with verified certificates. Test a restore on a separate database before changing an existing schema.
2. From the repository root run `docker build -t emotion-api:0.9 backend`. Inject a migration role's DATABASE_URL from a secret manager. Run `docker run --rm -e DATABASE_URL emotion-api:0.9 python accounts.py` once against the target database. Review backend/schema.sql before upgrading.
3. Switch DATABASE_URL to a restricted application role with table and sequence permissions. Set WEB_ORIGINS to comma-separated HTTPS origins without trailing slashes. Empty blocks cross-origin web clients. Keep OPENAI_API_KEY on the server only. Omit it for local search. Test the cl100k_base tokenizer cache with the runtime user's permissions before enabling AI.
4. Start behind a TLS reverse proxy on the same host with `docker run -d -p 127.0.0.1:8000:8000 -e DATABASE_URL -e WEB_ORIGINS -e OPENAI_API_KEY emotion-api:0.9`. Check /health for process availability and sign in to verify database connectivity. Confirm /docs returns 404. Keep the developer playground private.
5. Set request and time limits at the gateway. The API caps write bodies at 16 KiB. Each process allows 20 authentication, 30 compute and 240 general requests per minute per client IP in separate groups. The default ignores forwarded headers, so clients behind a proxy can share a quota. Configure shared gateway limits across replicas and trust forwarded addresses only from the exact proxy IPs if overriding the server command. Exclude tokens, notes and request bodies from logs.

## Android and web

- Confirm the provisional application ID com.rachitjain1343.emotion before signing. From frontend run `npm ci` and `npm run check`. Link the intended Expo project with EAS CLI. Set EXPO_PUBLIC_API_URL to the deployed HTTPS API origin in both preview and production environments. This value is public.
- Use `eas build --platform android --profile preview` for an internal APK. On a physical device test denied and granted notifications, snooze, reboot, time zone changes, sign-out, account switching and deletion. Check for stale notifications. Verify that lock-screen messages reveal no private journal data.
- For web, set EXPO_PUBLIC_API_URL before `npx expo export --platform web`. Serve dist over HTTPS from an allowed origin. Test registration, immediate history refresh, consent withdrawal and deletion on two clients.
- After review, use `eas build --platform android --profile production` for a signed AAB. Protect signing credentials. Start with Play internal testing and review the pre-launch report.

## Before public use

- Publish an accurate privacy notice and an accessible web account deletion request path. Document the operator, support channel, retention periods, backup expiry and provider processing. Implement account recovery and verify deletion across storage systems.
- In the app, open Privacy, choose Delete account, enter the current password, type DELETE and confirm. Active database records are deleted. This cannot remove copies already sent to a provider or guarantee immediate backup erasure.
- Review journal encryption, access controls, cost limits, age suitability and mental health safety. Evaluate unsupported claims and source accuracy on fictional journals. Add a way to report harmful AI responses before public release.
- Check current Play Console requirements for target SDK, testing, Data safety, health features, AI content, account deletion, app access and content rating. Complete applicable declarations based on the final app and actual providers.
