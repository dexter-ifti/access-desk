# Access Desk — Real Apps Script Deployment

The real implementation consists of:

- [Code.gs](../apps-script/Code.gs): server-side Drive, Shared Drive, Group, authorization, and audit logic.
- [Index.html](../apps-script/Index.html): browser dashboard.

## 1. Create the Apps Script project

1. Open https://script.google.com/.
2. Create a new standalone project named `Access Desk`.
3. Replace the default script with the contents of `apps-script/Code.gs`.
4. Add a new HTML file named `Index` and paste the contents of `apps-script/Index.html`.

## 2. Enable Apps Script services

In the Apps Script editor, open **Services** and add:

- Google Drive API
- Admin Directory API

If Google asks you to enable the corresponding Cloud APIs, enable them in the linked Google Cloud project.

## 3. Configure `apps-script/Code.gs`

Update these values before deployment:

```javascript
ALLOWED_ADMIN_EMAILS: [
  "admin@yourcompany.com",
],
```

Add approved fallback folders:

```javascript
FOLDERS: [
  {
    id: "FOLDER_ID",
    name: "Operations folder",
    sharedDrive: false,
  },
],
```

For Shared Drive roots or Shared Drive resources, use `sharedDrive: true`.

To scan every Shared Drive the administrator can manage:

```javascript
SCAN_ALL_SHARED_DRIVES: true,
```

Keep this `false` until the first controlled test is complete.

## 4. Deploy securely

1. Click **Deploy → New deployment**.
2. Select **Web app**.
3. Set **Execute as** to the deployment owner/admin account.
4. Set **Who has access** to users in your Workspace domain.
5. Deploy and copy the web-app URL.
6. Open the URL using an email listed in `ALLOWED_ADMIN_EMAILS`.

Do not choose public access. Do not place service-account keys or passwords in the project.

## 5. Test safely

Use a test account and a test folder first.

1. Enter the test user's email.
2. Click **Scan access**.
3. Confirm that the expected folders, Shared Drives, and Groups appear.
4. Select one test permission.
5. Click **Remove selected access**.
6. Confirm the removal.
7. Verify that the test account no longer has the selected direct access.
8. Check the automatically created `Access Desk Audit Log` spreadsheet.

The script never deletes Drive files. It removes only selected direct permissions or Group membership.

## 6. Production workflow

1. Suspend the departing account and sign out sessions.
2. Transfer required ownership and business data.
3. Scan the departing user's email.
4. Review direct access and Group membership.
5. Remove only approved items.
6. Review warnings for domain-wide and public-link access.
7. Retain the audit spreadsheet according to company policy.

## 7. Current scope

The tool scans:

- Company-owned My Drive folders that the deployment account can find and inspect, plus folders configured in `CONFIG.FOLDERS`, during an email-only scan
- All Shared Drives when `SCAN_ALL_SHARED_DRIVES` is enabled
- Google Groups containing the target user

It does not automatically remove `Anyone with the link`, domain-wide permissions, or access inherited from an unconfigured parent folder. Those cases are shown as warnings or require configuration of the parent resource.

## Troubleshooting: `drives.list failed: Invalid Value`

Copy the latest `apps-script/Code.gs` into Apps Script and deploy a **new version**. The backend now avoids sending an empty page token and reports Shared Drive discovery problems as warnings instead of stopping the entire scan.

If you are scanning only configured folders, keep:

```javascript
SCAN_ALL_SHARED_DRIVES: false,
```

If a configured resource is a Shared Drive, set its individual entry to:

```javascript
sharedDrive: true,
```

Set `SCAN_ALL_SHARED_DRIVES: true` only when the executing administrator has the Workspace Drive and Docs administrator privilege required for domain-wide Shared Drive discovery.

## 8. Scan folders from the dashboard

Enter an email and select **Scan access** to discover My Drive folders automatically. The deployment account supplies the Drive visibility, and discovery checks folders owned by accounts in its email domain. Folders hidden from that account are outside the scan. If Drive returns incomplete data or the discovery time limit is reached, the dashboard shows a warning with the results collected so far.

For a targeted scan, open **Scan specific folders instead** and paste one folder URL or ID per line.

```text
https://drive.google.com/drive/u/0/folders/1js2YbIdBZ-4BQiXD8k4uLRYpj3aWaSj7
1Ixls1p8Rm58GjWvd-Cpg6VGcL2fDv8k9
```

When folder references are entered, they are used for that scan and no `apps-script/Code.gs` change is needed. The backend reads each folder's metadata and automatically detects whether it belongs to a Shared Drive. Close the optional control or clear its contents to return to automatic discovery.
