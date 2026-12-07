# Access Desk

Access Desk is a Google Apps Script dashboard for Workspace offboarding. An approved administrator enters a user's email address, scans automatically discovered or selected Drive folders and configured Shared Drives, reviews direct permissions and Google Group memberships, and removes only the access items they explicitly approve.

It does not delete files. It also does not automatically change access provided through domain sharing, public links, or a Group unless the administrator selects the relevant supported action.

## What it can do

- Discover company-owned My Drive folders visible to the deployment account from an email-only scan.
- Scan configured folders alongside discovery, or open **Scan specific folders instead** to enter folder URLs or IDs.
- Optionally scan Shared Drives that the administrator can manage.
- Find Google Groups containing the target user.
- Show direct versus inherited permissions.
- Remove selected direct Drive permissions or Group memberships.
- Write removal results to an audit spreadsheet.

Personal Gmail addresses can be scanned when they have direct access to a resource. The administrator must have permission to inspect that folder or Shared Drive.

## Repository structure

- `apps-script/Code.gs` — Apps Script backend.
- `apps-script/Index.html` — deployable dashboard UI.
- `preview/dashboard.html` — local preview of the dashboard.
- `docs/DEPLOYMENT.md` — detailed deployment and troubleshooting guide.
- `docs/OFFBOARDING_RUNBOOK.md` — operational offboarding checklist.
- `docs/PRODUCT.md` — product scope and design notes.
- `docs/Offboarding_Runbook.pdf` — PDF version of the runbook.
- `scripts/remove_drive_user_access.py` — legacy local Python utility for targeted Drive permission removal.

## Configure it for testing

### 1. Create an Apps Script project

1. Go to [script.google.com](https://script.google.com/).
2. Create a standalone project, for example `Access Desk`.
3. Replace the default script with the contents of `apps-script/Code.gs`.
4. Add an HTML file named `Index` and paste the contents of `apps-script/Index.html`.

### 2. Add required services

In Apps Script, open **Services** and add:

- Google Drive API
- Admin Directory API

If Apps Script asks you to enable the related Google Cloud APIs, enable them in the linked Cloud project.

### 3. Update the administrator allow-list

In `apps-script/Code.gs`, replace the example address with the Workspace administrator who will test the app:

```javascript
ALLOWED_ADMIN_EMAILS: [
  "admin@yourcompany.com",
],
```

Only these addresses can open the dashboard and run scans.

### 4. Choose a scan scope

Email-only scans discover regular My Drive folders visible to the deployment account whose owner's email domain matches that account's domain. Configured folders in `FOLDERS` are checked as well. Use **Scan specific folders instead** for an individual folder outside automatic discovery.

For a Shared Drive resource, set `sharedDrive: true`. Only enable this after a controlled test:

```javascript
SCAN_ALL_SHARED_DRIVES: true,
```

### 5. Deploy the web app

1. Select **Deploy → New deployment**.
2. Choose **Web app**.
3. Set **Execute as** to the administrator/deployment owner.
4. Set access to the intended Workspace users or domain.
5. Deploy and open the web-app URL while signed in with an allowed administrator account.

Do not make the app public. Do not put passwords, API keys, OAuth tokens, or service-account keys in the project.

## Safe test procedure

Use a test user and a test folder first.

1. Create a regular My Drive test folder under the deployment account and share it directly with the test email.
2. Open the deployed Access Desk URL as the allowed administrator.
3. Enter the test email address.
4. Keep **Scan specific folders instead** closed.
5. Click **Scan access**.
6. Confirm the test folder appears with the **My Drive** label and the expected permission.
7. Select only the test permission.
8. Confirm the removal.
9. Verify the test user can no longer access that direct share.
10. Review the `Access Desk Audit Log` spreadsheet.

The dashboard starts in a review-first workflow. Always verify ownership and business data before removing a departing user's access.

## Important limitations

The Drive API cannot provide one universal list of every item a user can access through every possible source. Access may also come from:

- Google Groups
- Domain-wide sharing
- Anyone-with-the-link sharing
- Inherited permissions from a parent folder
- Shared Drive membership

The dashboard reports supported access sources and warnings, but public-link and domain-wide access must be reviewed separately because changing them can affect many users. A full organization-wide inventory may require additional administrator privileges, broader file enumeration, and careful rate-limit handling.

For detailed configuration, deployment, and troubleshooting instructions, see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
