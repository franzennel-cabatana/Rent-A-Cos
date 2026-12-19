# Keep your accounts on Render Free

Render runs Rent-A-Cos. A free Supabase PostgreSQL project stores the shop, accounts, bookings, rental history, MFA records and database photos. The app creates its own tables. You can skip the paid Render disk and the SQL Editor.

**Before any deploy**, decide whether you need to keep existing data. Saving Render settings or updating GitHub can restart your app and erase its temporary files.

- **Starting fresh or using disposable test accounts?** Start with step 1. You will create your administrator and test users again.
- **Have a saved SQLite database?** Follow steps 1–3. Then use the backup instructions in step 7 before connecting Render.
- **Important accounts exist only on the running Render service?** Pause before deploying. This update cannot reach files from a previous deployment. A GitHub or VS Code copy of the code does not include the running service's database. Render Free normally has no shell access. The old app has no full database export. Save any records you can access and decide whether you can recreate the accounts before going further.

## 1. Create the free database

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and sign in. You can use GitHub.
2. Choose a **Free** organization or create one. Select **New project**. Use a separate project for this app.
3. Enter `rent-a-cos` for the project name. Generate a strong **database password** and save it in your password manager. This is separate from your Supabase login and your app administrator password.
4. Choose a region close to your Render service. For example, if your service is in Singapore, choose Singapore when available. Create the project and wait for it to become active.

## 2. Find the three connection values

Open **Connect** near the top of the Supabase project. Select **Connection String** and choose **Session pooler**. Look for port **5432** and a host ending in `.pooler.supabase.com`. Expand **View parameters** if available.

| Render variable | Copy this value |
|---|---|
| `SUPABASE_DB_HOST` | The **Host** only. It may look like `aws-0-ap-southeast-1.pooler.supabase.com`. Use the exact value shown for your project. Leave off the port. |
| `SUPABASE_DB_USER` | The complete **User**, usually `postgres.` followed by your project reference. Include both parts. |
| `SUPABASE_DB_PASSWORD` | The original database password saved in step 1. Paste it exactly as created, with no quotes or URL encoding. |

The code already supplies database `postgres`, port `5432` and verified TLS. Skip the direct connection, transaction pooler, Project URL and API keys. Never paste the full connection string into the host field or share credentials in chat.

## 3. Prepare the app and MFA key

1. Download the Supabase update and extract it. In VS Code, open the existing Rent-A-Cos folder that contains `package.json`. Check that Git shows no unfinished local changes, then pull your latest GitHub updates.
2. Copy the **contents** of the extracted update into that folder. Merge `scripts` and `tests` with the existing folders. Replace only files with matching names. Keep all other files. This update already includes the Render login fix. Installing an older update on top can undo the database changes.
3. In **Terminal → New Terminal** run the following commands with Node 24. Tests use isolated data. Wait until step 5 to push.

```sh
npm ci
npm test
```

4. **Fresh shop only.** If you already have a private `RENT_A_COS_MFA_KEY` that works, keep it. Otherwise run the command below **once** in VS Code. Copy the entire output, including the final equals sign. Save it privately. This key protects the authenticator entries and Google Calendar connections. Changing it later blocks startup.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

5. **Restoring an existing shop?** Use the original key and go to step 7 now. A new key cannot unlock existing MFA records.

## 4. Configure Render before pushing

Open [Render](https://dashboard.render.com/) → your existing **Rent-A-Cos Web Service** → **Environment**. Choose **Edit** or **Add Environment Variable**. Add the three values from step 2 and `RENT_A_COS_MFA_KEY` from step 3. Enter each key and value separately.

Check these settings too.

| Variable | Value |
|---|---|
| `RENT_A_COS_ADMIN_SETUP` | Keep the private setup value you already created. It must be present. |
| `PUBLIC_ORIGIN` | Your actual browser address, for example `https://your-service.onrender.com`. Leave off the trailing slash and any page path. |
| `HOST` | `0.0.0.0` |
| `NODE_VERSION` | `24` |
| `RENT_A_COS_DEMO` | `true` for fictional classroom accounts using `@lotus.test`. Use separate storage for real accounts. |

Leave `RENT_A_COS_DATA_DIR` and `RENT_A_COS_STORAGE` unset for this setup. `HOSTNAME` is unused. Render supplies `PORT`. No environment variable needs a `VITE_` prefix.

Select **Save only** if available, then deploy the code in step 5. If saving also redeploys your older version, make sure your backup is safe first. The old code cannot use Supabase until the updated code is deployed.

## 5. Upload the update and deploy

**Using VS Code.** Open Source Control, review the changed files and stage only the files supplied in this update. Commit as `Use Supabase storage on Render Free`. Push to the branch your Render service deploys. If you use a separate branch, merge its pull request into the deployment branch.

**Using the GitHub website instead.** Open the repository root, select **Add file → Upload files** and drag in the extracted contents. Keep `package.json` and `package-lock.json` at the top level. Include the `scripts` and `tests` folders. Review and commit the changes. Pull them into VS Code afterward.

**Never upload** `.env`, `.local`, database backups, passwords, MFA keys, private setup links or recovery codes. The update contains no credentials.

In Render → **Settings**, confirm the following commands.

| Setting | Command |
|---|---|
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |

If the new commit does not deploy automatically, use **Manual Deploy → Deploy latest commit**. Under **Logs**, look for this line before creating accounts.

```text
Storage ready: Supabase PostgreSQL
```

## 6. Check that accounts survive a restart

1. Open your public Render URL. For a fresh shop, sign up as **Owner** with `store@lotus.test`. Use **Open test mailbox**, verify the email, scan the authenticator QR and store recovery codes privately. For a restored shop, sign in with an existing account.
2. Save a recognizable fictional profile name, then sign out.
3. For a fresh administrator, privately replace the placeholders in the address below. Use a URL-encoded setup value if it contains special characters. Open it, choose **Log in**, create a separate administrator password and finish MFA.

```text
https://YOUR-SERVICE.onrender.com/?admin=1#setup=YOUR_SETUP_VALUE
```

4. After setup or after importing an existing administrator, use `/?admin=1` without the setup fragment. You can continue with [the API guide](RENDER.md) after the storage check.
5. Once the **Supabase PostgreSQL** log line is confirmed, restart the Render service or redeploy the same commit. Log in again using the saved password and a fresh authenticator code. The profile name should still be there.

Supabase **Authentication → Users** can be empty. Rent-A-Cos handles its own logins and stores its data in the private `rent_a_cos` schema. The `shops` table holds the shop state in one record, `photos` holds binary images and `settings` holds a key fingerprint. Never publish table contents. To check counts without viewing personal data, you can run this optional query in the Supabase SQL Editor after the app has loaded.

```sql
select jsonb_array_length(content::jsonb -> 'members') as accounts,
       jsonb_array_length(content::jsonb -> 'rentals') as rentals
from rent_a_cos.shops
where id = 'main';
```

## 7. Optional import from a saved SQLite backup

Skip this section for a fresh start. Import **before** starting the app against the new Supabase project. Even a guest visit can create a shop. The importer refuses to replace an existing shop.

1. Keep your original backup untouched. Stop any local server and use a consistent copy of the old `.local` folder with `lotus.sqlite`, its companion files if present and `server.json`. Place the copy at the project root under `.local`. A local development database contains only the accounts that were created there.
2. In a private local `.env` file set the three variables from step 2, `RENT_A_COS_ADMIN_SETUP` and **the original** `RENT_A_COS_MFA_KEY`. If the original server generated the key automatically, use the value of `key` inside that installation's `.local/server.json`. An explicitly configured original MFA key takes precedence. Quote values containing `#` in the local file. Keep this file out of Git.
3. Run the following from the project root after `npm ci`.

```sh
node scripts/import-sqlite.mjs --import-into-empty-project
```

4. Confirm the reported account and rental counts. Existing login sessions expire during import. The original database remains unchanged. The importer validates encrypted seeds, copies the shop and photos together, and rolls back a failed transfer. It cannot recover files that Render already deleted.
5. Remove the Supabase settings from local development if you intend to use SQLite locally. Return to step 4 with the same original key and connection settings.

## 8. Troubleshooting

- **Storage ready says local SQLite.** Check the deployed commit and the spelling of the three database variables. Confirm the process uses `npm start`.
- **Missing variable or temporary storage warning.** Set all three database variables, the MFA key and the admin setup value. The app stops on an incomplete connection to protect your accounts.
- **Tenant or user not found, login failure or 28P01.** Copy the full Session pooler user, including the project reference. Confirm the database password and host belong to the same project.
- **Connection or certificate error.** Confirm that the project is running and the hostname is the Session pooler host. Use Node 24. Keep TLS verification enabled.
- **The MFA key has changed.** Restore the original key. Keep a backup of both the key and your data. Losing one can make the other unusable.
- **The app starts slowly.** Render Free can sleep while idle. Scheduled reminders run only while the app is awake. A free Supabase project can also pause after inactivity. Check the project dashboard and restore it if needed.
- **Storage fills up.** Photos use space. Consider Cloudinary for public listings and keep private evidence protected. Check free-tier usage before a class demonstration. Download independent backups for important records.

Official references include [Supabase connection methods](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase plan limits](https://supabase.com/pricing) and [Render Free service limits](https://render.com/docs/free).
