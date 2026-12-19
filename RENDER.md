# Rent-A-Cos on Render

Use this guide with the updated project. Replace `https://your-service.onrender.com` everywhere with the **public HTTPS origin you actually open**. Keep the exact host, including `www` if present. An origin has no path, query, fragment or trailing slash.

## 1. Choose which code to install

- **Only fix signup and admin login.** The original server uses `http://localhost:PORT` when `PUBLIC_ORIGIN` is missing. A request from Render fails the same-origin check before the password or setup key is processed. Setting `PUBLIC_ORIGIN` to the real public origin and restarting can fix the original code without editing it. Alternatively, replace only `scripts/server.mjs` with the standalone fix. It uses Render's built-in `RENDER_EXTERNAL_URL` automatically and respects an explicit `PUBLIC_ORIGIN`.
- **Install all changes.** Extract the updates ZIP into the repository root, where `package.json` is. Keep its `app`, `scripts`, `tests` and `worker` folder structure. The included server already has the login fix and a background timer. Do not overwrite it with the standalone version. Compare your changes before committing. The full project ZIP is an alternative if you want a clean local copy.

Run the following locally with Node 24, then commit only source, assets, tests and documentation. Keep the lockfile. Keep `.env`, `.local`, `dist`, setup links, provider secrets and recovery codes out of Git.

```sh
npm ci
npm test
npm start
```

## 2. Protect stored accounts first

**Using Render Free?** Follow [the Supabase setup for Render Free](SUPABASE.md) before deploying this update. Skip the disk instructions below. The Supabase version requires database settings on Render Free. Keep the server file included in this version. For a local classroom test with disposable data only, you can use SQLite. On Render, temporary SQLite requires explicit `RENT_A_COS_STORAGE=sqlite` and no Supabase database variables.

**Paid disk option**

**Before saving settings or triggering a deployment**, back up any existing `.local` directory privately if it matters. A Render service with only ephemeral storage can lose accounts, photos, bookings and MFA data on restart, spin-down or redeployment. Changing an environment variable can trigger a redeployment. The administrator setup value cannot recover a lost database.

1. On a Render Web Service that supports [persistent disks](https://render.com/docs/disks), add a disk at `/var/data`. Run one service instance. Free web services do not support persistent disks.
2. With the full update, set `RENT_A_COS_DATA_DIR=/var/data/rent-a-cos`. The one-file fix uses the repository's original storage directory. If you only apply that fix, mount a disk at your app's existing absolute `.local` path instead, or use disposable test data.
3. To retain an existing installation, carry over a consistent private backup of the database, its companion files and `server.json` to the new directory before accepting traffic. Keep the original `RENT_A_COS_MFA_KEY` if one was set. Pointing at an empty directory starts a new shop.
4. For a fresh installation on a persistent disk, the app generates and stores its own key. If you prefer managing it in Render, generate **one** 32-byte Base64 value locally and set `RENT_A_COS_MFA_KEY` before enrollment. Keep a secure backup. Changing it later breaks existing authenticator setups and calendar connections.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

## 3. Configure the Render web service

1. Open the [Render dashboard](https://dashboard.render.com/), select your **Web Service** and open **Settings**. Use the directory containing `package.json` as the root. Use a Node runtime. A static site cannot handle signups or the database.
2. Set **Build Command** to `npm ci --include=dev && npm run build` and **Start Command** to `npm start`. Use Node 24 LTS. If needed, set `NODE_VERSION` to `24`. Do not run a front-end preview as the start command.
3. Go to **Environment** and select **Add Environment Variable**. Use individual names and values without extra quote marks. `HOSTNAME` is unused by the app. Render supplies `PORT` and `RENDER_EXTERNAL_URL`. Let Render choose the port.
4. Enter the settings below. Use your existing strong setup secret if already configured. For a custom domain, set the canonical `PUBLIC_ORIGIN` and open that address for every step.

| Variable | Value |
|---|---|
| `PUBLIC_ORIGIN` | `https://your-service.onrender.com` or your custom origin. The updated code can infer the default Render URL when this variable is absent. |
| `HOST` | `0.0.0.0` to listen on Render's network interface |
| `RENT_A_COS_ADMIN_SETUP` | A long, private, URL-safe random value for first-time admin setup |
| `RENT_A_COS_DEMO` | `true` for the classroom demo. Disable it and use separate storage before accepting real customer data. |
| `RENT_A_COS_DATA_DIR` | `/var/data/rent-a-cos` only when using a persistent disk at `/var/data` with the full update |

5. Save and deploy the updated commit. Check **Logs** for a successful start, then open `https://your-service.onrender.com/api/shop?role=Renter`. The guest response should be JSON with `"authenticated":false`. HTML or 404 usually indicates a static deployment, wrong root directory or wrong start command. If a stale explicit `PUBLIC_ORIGIN` exists, it overrides Render's built-in URL.
6. Test **Sign up → Owner** with `store@lotus.test` and a unique password of at least 10 characters. Open **Open test mailbox**, enter the displayed code, scan the QR code with an authenticator app, enter the current six digits and save the recovery codes privately. Use `renter@lotus.test` in a separate browser profile for the renter. If an account already exists, use **Log in**. Test mailboxes do not prove ownership of a real address.

## 4. Activate the administrator

1. Use a private browser window on your own device. For first-time setup, open the address below after replacing the host and `YOUR_SETUP_VALUE`. This is the value of `RENT_A_COS_ADMIN_SETUP`, not its variable name. Use the URL-encoded form if the value includes reserved characters. A random hex string avoids encoding problems.

```text
https://your-service.onrender.com/?admin=1#setup=YOUR_SETUP_VALUE
```

2. Click **Log in**. Under **Create administrator password**, choose a new password at least 10 characters long. The setup secret only authorizes initial creation. Do not type it into the password field.
3. Scan the QR code, enter a current authenticator code and safely save the recovery codes. The app removes the setup fragment after successful initialization. Never share the setup URL, QR, secret or recovery codes.
4. After setup, use `https://your-service.onrender.com/?admin=1` with the password and a fresh authenticator code. The one-time setup URL cannot reset an existing admin. Keep the database and key safe.
5. In **Members**, review the separate renter and owner profiles. Verify identity and eligibility before approving. Public signup has no admin role. Use fictional profiles for class.

## 5. Send real email with Resend

1. Sign in to [Resend](https://resend.com/domains). Add a domain you control and publish the DNS records it provides. Wait for verification. A test sender normally only sends to your own Resend account address.
2. Create a sending API key and set `RESEND_API_KEY` in Render. Set `RENT_A_COS_SENDER` to a verified sender such as `Rent-A-Cos <rentals@your-domain.example>`, replacing the domain.
3. Save and deploy. Sign up with a real address you control. Enter the emailed code within ten minutes. You can request a new code after 45 seconds. The app also uses this sender for password resets and scheduled rental reminders. Google verification alone does not send mail.
4. Confirm that **Calendar → Email me pickup and return reminders** is selected. For a paid booking due today or tomorrow, each eligible participant gets a reminder per event. The service checks once a minute while awake and on shop activity. Sleeping services can delay or miss a reminder. Use an always-on service when timing matters.

## 6. Verify email with Google Identity Services

1. Open [Google Cloud Console](https://console.cloud.google.com/). Create or select a project. Under **Google Auth Platform**, configure **Branding** and **Audience**. Add the Google accounts you will use as test users while the app is in testing.
2. Under **Clients**, create an OAuth client of type **Web application**. In **Authorized JavaScript origins**, add exactly `https://your-service.onrender.com`. For local tests add `http://localhost:3000` separately.
3. In Render set `GOOGLE_CLIENT_ID` to the web client ID. Redeploy. Sign up with the same address as the signed-in Google account. On the verification screen choose Google. The API verifies the token, audience, nonce and matching email. MFA and the profile review remain required.

## 7. Sync Google Calendar automatically

1. In that Google project, enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com). In **Data Access**, add `https://www.googleapis.com/auth/calendar.events.owned`.
2. In the same web client, add `https://your-service.onrender.com/` under **Authorized redirect URIs**. Include the final slash. Do not append `/calendar`, a query string or an admin route. Use `http://localhost:3000/` for local development.
3. Add `GOOGLE_CLIENT_SECRET` to Render with the existing `GOOGLE_CLIENT_ID`. Save and deploy. The secret stays on the server.
4. As renter, choose **Calendar → Connect calendar** and consent to Google access in the same tab. Repeat separately as the owner. Each person can disconnect independently. The app encrypts refresh tokens using the persistent MFA key.
5. Pay for a test booking. Confirm that both connected primary calendars receive one pickup or handoff event and one return event, at 10 AM and 5 PM Manila time. The app retries failed inserts using stable event IDs. Disconnecting stops additions and leaves existing events intact. It is one-way sync of upcoming paid bookings. Avoid also importing the same events by hand.
6. A testing-mode OAuth project can issue short-lived refresh credentials. Reconnect when needed. Complete Google's required consent and verification steps before opening access beyond test users.

## 8. Display a pickup map

1. Enable [Maps Embed API](https://console.cloud.google.com/apis/library/maps-embed-backend.googleapis.com) for your Google Cloud project and configure billing if Google requires it.
2. Create a separate browser API key. Set **Application restrictions → Websites** to `https://your-service.onrender.com/*` and **API restrictions** to **Maps Embed API** only. The restricted browser key is visible to visitors.
3. Set `GOOGLE_MAPS_BROWSER_KEY` in Render. Redeploy, open a costume and click **Show map**. **Directions to pickup** also works with no key. Use a public meeting point instead of a private home address.

## 9. Store public costume photos in Cloudinary

1. In the [Cloudinary console](https://console.cloudinary.com/) find your cloud name and API credentials. Use a dedicated product environment for tests.
2. Add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` to Render. Keep the API secret server-side. The server signs uploads, so an unsigned preset is unnecessary.
3. Redeploy and create a listing with three to five different images. Confirm that new images appear under `rent-a-cos` in the Media Library. Transformed URLs request automatic quality and format. Existing photos stay where they were stored.
4. Listing photos are public. Condition and dispute photos stay in the app database with access checks. Inspect and delete unused public images in Cloudinary separately when removing listings.

## 10. Test PayMongo payments

1. In the [PayMongo dashboard](https://dashboard.paymongo.com/), select **Test mode**. Obtain your secret test key starting with `sk_test_`. Enable the payment types supported by your merchant account, including cards, GCash or Maya, and direct online banking.
2. Add only the **test** value to Render as `PAYMONGO_SECRET_KEY`. Save and deploy. Check that **Admin → Overview → Integrations** shows test checkout. With no key, the classroom checkout is simulated.
3. Use a verified owner to approve a request. As the renter, open **My Rentals → Pay** and choose a method. Use PayMongo's published test inputs on its hosted page. Never enter real payment credentials for a classroom demonstration.
4. The app checks the provider's paid status, booking reference, PHP currency and total including the deposit. The return URL itself cannot confirm a payment. If necessary use **Check payment**. The service periodically checks active hosted checkouts and attempts to expire unpaid ones after 24 hours. It keeps dates reserved during a provider outage until the status is known.
5. Confirm both internal calendars. Record condition photos before and after the rental. Return the set, resolve any dispute, settle any refund or outstanding fee, and press **Complete rental**. Both parties can submit a review.
6. The bank option uses PayMongo direct online banking. Availability depends on merchant approval. Refunds, excess fees and owner payouts are recorded or settled manually. Add production-grade webhooks, reconciliation and payout controls before considering live payments.

## 11. Troubleshooting

- **403 on both signup and admin** — Check the exact browser origin and remove a stale `PUBLIC_ORIGIN`. Ensure the browser uses the same host as the configured origin. Verify that a reverse proxy preserves the Origin header. Keep the origin check enabled.
- **Administrator credentials required** — Check the setup fragment locally. If already initialized, sign in without it. Never share the value.
- **Email delivery is not configured** — Use a fictional `@lotus.test` address for the demo or enable Google verification or Resend.
- **Google redirect mismatch** — Check the full redirect URI, especially the trailing slash, domain, port and scheme.
- **Login works until the service restarts** — Check the disk mount, data directory, and original encryption key. An empty directory creates a fresh database.
- **Unexpected checkout methods** — Confirm test mode and merchant payment method approvals. Remove the test key to return to the simulated demo.

Keep secrets in Render's Environment panel. Never include credentials in screenshots, GitHub or support messages. See [Render environment settings](https://render.com/docs/configure-environment-variables), [Render free service limits](https://render.com/docs/free) and [Render web services](https://render.com/docs/web-services).
