# Rent-A-Cos

Rent-A-Cos is a cosplay rental marketplace with a React frontend, a JavaScript API, and a SQLite database. It runs locally on Node.js 24 LTS. The project includes a sample catalog, an owner storefront, a rental calendar, and a separate administrator console.

The header switch changes between a pastel daytime garden and a moonlit dark theme. The choice is saved on this device and applies to guest, renter, owner and administrator screens.

## Run the project

Install Node.js 24 LTS. From the folder containing package.json, run the following commands.

```sh
npm ci
npm test
npm start
```

Open [http://localhost:3000](http://localhost:3000). Keep the server running. The supplied ZIP also contains a prebuilt copy, so you can run `npm start` immediately after extraction. A fresh Git clone needs `npm ci` first. To rebuild after editing the source, run `npm run build` and restart the server.

The backend needs Node.js. GitHub hosts the repository. GitHub Pages alone cannot run the database or authentication API.

## First-time administrator setup

In a second terminal at the project root, run the command below.

```sh
npm run admin:setup
```

Open the private setup link it prints, click **Log in**, create a unique administrator password of at least 10 characters and scan the QR code with a TOTP authenticator app. Enter its six-digit code. The setup link stops working after the administrator password is created. Future logins use [the admin route](http://localhost:3000/?admin=1), the password and a fresh authenticator code.

Only the operator with access to the server terminal, hosting environment variables or the local secrets can initialize the administrator. On hosts without shell access, set `RENT_A_COS_ADMIN_SETUP` to a long random secret and open `/?admin=1#setup=<secret>` on the deployed site. Never publish that link or secret. Public signup only offers Renter and Owner. Each account has its own authenticator entry.

## Change the homepage banner

Open **Overview → Homepage banner → Edit slideshow** from the administrator account. Use **Add picture** or the edit button beside an existing image. Upload a landscape JPG, PNG or WebP, add a short description and optionally link a costume. Choose **Preview dark mode** or **Preview light mode** to see the color fade. Save the slide to publish it.

For best results use a 3:1 image, such as 1800 × 600 pixels. Position the main subject about two thirds of the way across. The banner crops to fill each screen. The app applies the color gradient separately, so you can replace the photo without editing it. Built-in slides have day and night versions. Your uploaded photos use the same file in both modes, with the matching theme overlay.

Use the up and down buttons to change the order. The delay starts at five seconds per slide. The time selector changes it for all visitors, who can also pause or step through the pictures. Reduced-motion preferences start the carousel paused. **Restore original slideshow** removes custom pictures and resets the delay.

## Add photos and set costume sizes

In **My Store → Add costume** or **Edit**, add 3–5 different photos per listing. Pick several at once or use **Add photos** again. Each JPG, PNG or WebP can be up to 20 MB. Select a thumbnail to set it as the cover. Use its × to remove it. The app compresses photos before upload, rejects identical uploads and saves the gallery with the listing. Renters can use the arrows, thumbnails or a swipe to view all the photos.

The 12 demo listings include three sample views each. Older owner listings with just one picture keep their cover. Add the missing photos to make them visible in the catalog again. Existing bookings keep their original cover.

Owners set sizes separately for each costume in **My Store**. Choose any suggested sizes or type a custom label and press **Add size**. A costume can have one size, several options or a measurement range. **Fit and measurements** can include additional dimensions or adjustment notes. The size filter uses labels on the actual listings. The server checks the chosen size again when the owner approves a request.

## Marketplace features

The homepage highlights featured costumes and trending categories, remembers recently viewed listings in this browser, and rotates the banner every five seconds by default. Visitors can see verified-owner badges, a four-week availability calendar, costume condition, fit notes, pickup directions, and listing inclusions before requesting a rental. Owners can configure a refundable deposit, a per-day late fee, and zero to three cleaning-buffer days for each costume. A cleaning buffer blocks the following dates in both the calendar and server-side overlap checks.

An approved reservation expires after 24 hours if payment is not confirmed. Rental progress records timestamps for the request, approval, payment, pickup and return. In-app reminders appear around pickup and return dates while the application is being used. Renters and owners can message one another within a rental, then leave one rating and written review each after return. Either participant can report a rental or account; renters can also report a costume and attach before/after evidence photos. Administrators review reports and can record a deposit adjustment.

The deposit is included in the checkout total. At return, the app calculates the refund due after any configured late fee and administrator-recorded damage adjustment. **The app records these amounts but does not issue PayMongo refunds or collect excess late fees automatically**; settle those amounts with the renter through the payment provider and retain the transaction record. Use test-mode payments for demonstrations.

Account recovery uses the verified email address when Resend is configured, or the test mailbox in demo mode. Each authenticator setup displays one-time MFA recovery codes; signed-in members can replace them from their profile. Recent sign-in times and browser identifiers are available in the profile. A new-browser sign-in creates an in-app alert. Administrators can suspend or reinstate accounts, and profile, suspension and report-resolution actions appear in the administrator activity log.

The owner dashboard summarizes rental earnings, pending requests, overdue returns and most-rented costumes. The administrator overview shows revenue, pending verification, overdue rentals, open reports, most-rented costumes and a six-month revenue chart. Earnings and revenue are calculated from rental charges, not refundable deposits.

## Demonstrate a full rental

Use separate browser tabs opened independently for each role. Keep the same server running. For the classroom demonstration, use fictional details only. The built-in test mailbox only accepts addresses ending in `@lotus.test`. No email is sent externally and no money moves in the default demo.

1. Browse the homepage as a guest. Click **Rent** on a costume. The app asks you to log in or sign up.
2. Choose **Sign up**, then **Owner**. Use `store@lotus.test` to manage the twelve sample costumes, or another test address for an empty store. Choose a password, open the test mailbox, enter the code and set up an authenticator. Fill in the store profile and submit it for review.
3. Repeat signup as **Renter** with a different address such as `mika@lotus.test`. Complete the renter profile and submit it.
4. Open **Members** as admin. In a real review, compare each reference, name and face with the original ID during an in-person or live video check. Confirm the renter's contact details or the owner's costume ownership. Use fictional scenarios for the demonstration. Approve or decline each submission. No ID scan is collected.
5. As owner, open **My Store**. Add a costume with 3–5 photos, rate, sizes, pickup location and rental rules. Edit it, set its status to **Unavailable** or **Rented**, then switch back to **Open to Rent**. Delete a spare listing to demonstrate removal.
6. As renter, select a costume. Read and agree to its rules before choosing a size and dates. Submit the request. Rates are in Philippine pesos per rental day. A pickup on Friday and return on Sunday costs two days. Both dates are reserved to prevent a same-day handoff conflict.
7. Open **Requests** or the notification bell as owner and approve the request. A competing request for the same costume on overlapping dates is declined. The renter can now pay.
8. In **My Rentals**, open the approved rental, choose Card, E-wallet or Bank transfer and confirm the demo payment. Both calendars now show pickup or handoff at 10 AM and return at 5 PM, in Manila time. Open a calendar event to export to Google Calendar or download both dates as an iCalendar file.
9. The owner confirms handoff, then confirms return. The listing changes to **Rented** and then **Open to Rent**. Owners can leave a costume unavailable for cleaning or repairs.
10. Under **Display currency** in the footer, choose USD, EUR, JPY or SGD to demonstrate a live HTTP request. The application retains PHP pricing if the exchange service is unavailable.

Use the profile menu to edit account details or log out. Changes to a legal name or phone number require another review. A new login for the same account replaces its previous session. If a code was just used, wait for the authenticator to show the next code.

## Optional integrations

Copy `.env.example` to `.env` and restart the server to configure providers. Do not commit secrets. Each deployment should have its own fresh database and private key. Set `RENT_A_COS_DEMO=false` and use a separate database for non-demo use. Never reuse demonstration accounts for real transactions.

| Service                       | Setup and behavior                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frankfurter                   | The server requests PHP exchange rates from [Frankfurter](https://frankfurter.dev/). No account is required. Only the currency codes are sent. Conversion is for display only.                                                                                                                                                                                                                         |
| Google Identity Services      | Register the exact site origin as an authorized JavaScript origin and set `GOOGLE_CLIENT_ID`. Users can confirm the same email entered at registration. The server checks the signature, issuer, audience, expiration, nonce, verified email and address.                                                                                                                                              |
| Resend                        | Set `RESEND_API_KEY` and `RENT_A_COS_SENDER` using a verified sender domain. Codes expire after ten minutes. Test mailbox addresses stay local during demo mode.                                                                                                                                                                                                                                       |
| PayMongo                      | Set `PAYMONGO_SECRET_KEY` to a merchant test key. Enable the appropriate card, GCash, Maya and direct online banking payment methods in the merchant account. Use an HTTPS origin accepted by the provider. The server creates the Checkout Session. Only a matching paid payment, reference, amount and currency update the rental. A user returning from checkout can also choose **Check payment**. |
| Google Maps                   | Pickup locations open as Google Maps search/directions links. No API key or location tracking is used.                                                                                                                                                                                                                                                                                                 |
| Google Calendar and iCalendar | The app schedules events in both internal calendars upon payment. Google Calendar opens a prefilled event for the user to save. An ICS file contains both dates. This is not background calendar synchronization and needs no access to a personal calendar.                                                                                                                                           |
| Costume photo storage         | Listing and report photos are stored by the app in SQLite. Cloudinary upload/optimization is not enabled; configure a storage provider before using the app for production-scale media.                                                                                                                                                                                                                |

## Implementation and testing

- `app/main.jsx` renders the role-specific views. `app/shared.js` contains the catalog, calendar projection and date calculations. `app/calendar.js` converts Manila time to UTC and formats Google Calendar links and RFC 5545 events.
- `worker/api.js` exposes the shop, uploaded photos and rate API. `worker/auth.js` handles password hashing, verification challenges and encrypted authenticator secrets. `worker/payment.js` handles hosted checkout.
- `scripts/server.mjs` serves the application and API from one origin. The local SQLite adapter applies the ordered SQL migrations in `drizzle/` on startup. The small classroom database uses a version check for atomic updates to shop records and stores uploaded photos separately.
- `npm test` rebuilds the site, runs the API tests on isolated in-memory SQLite databases and exercises signup, theme switching, gallery navigation, slideshow playback, sizing and the owner’s listing editor with a simulated DOM. PayMongo responses are mocked. The suite never initiates a real charge.
- For an API walkthrough, use the browser Network panel to inspect `GET /api/shop?role=Renter`, the JSON actions sent to `POST /api/shop?role=Renter`, and `GET /api/rates`. Keep authorization headers, setup codes and personal information out of screenshots. The server checks the session role and resource ownership on every mutation.
- `npm run dev` starts the development server. For the documented admin setup link, use the standard `npm start` server on port 3000.

## Repository hygiene and scope

Upload the source files, lockfile, migrations, tests, assets and documentation. Keep `.local/`, `.env`, generated `dist/` and `node_modules/` out of Git. The local database and private encryption key are stored together under `.local/`. Protect both and keep them private. Back up the directory before moving the app.

The demo uses manual identity reviews and a simulated mailbox and checkout. Resend and PayMongo require provider credentials; Google Identity Services requires an authorized client ID. Personal calendars require a user-initiated save. Before using real customer data, configure secure backups, request throttling at the hosting boundary, payment webhooks and reconciliation, actual refund and merchant payout handling, and retention rules for profile data. The single-shop versioned state is intended for classroom traffic.

The sample costume images are generated illustrations of cosplay photography. Character and franchise names identify the sample costumes. Replace them with owner-approved photos and listing details for a real store. Font and library notices are in `licenses/`.
