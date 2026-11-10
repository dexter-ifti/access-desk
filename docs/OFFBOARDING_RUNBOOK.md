# Google Workspace Drive Offboarding with Apps Script

> For the deployable dashboard implementation, use [DEPLOYMENT.md](./DEPLOYMENT.md), [Code.gs](../apps-script/Code.gs), and [Index.html](../apps-script/Index.html).

This runbook removes a departing user from Google Groups and direct Google Drive folder permissions using Google Apps Script. No local Python setup is required.

## Important limitation

This script removes direct user permissions only. It does not remove access provided through:

- Google Groups
- Domain-wide sharing
- `Anyone with the link`
- External groups

If the user has access through a Google Group, remove them from that Group separately using the Admin Directory API.

## 1. Before testing

Use a test user first. Do not test initially with your own active account or a real departing employee.

The Google account running the script must have permission to manage the target folder. For Shared Drives, it must have the appropriate Shared Drive or Workspace administrator privileges.

## 2. Create the Apps Script

1. Open [Google Apps Script](https://script.google.com/).
2. Click **New project**.
3. Rename the project, for example `Drive Offboarding Tool`.
4. Click **Services** on the left.
5. Click **+ Add a service**.
6. Add **Google Drive API**.
7. If you also want to automate Google Group removal, add **Admin Directory API**.

The Advanced Drive Service is used because it supports more Drive features, including Shared Drives. See the [official documentation](https://developers.google.com/apps-script/advanced/drive).

## 3. Apps Script for Drive folder permissions

Replace the values in the configuration section before running.

```javascript
// ===== Configuration =====
const TARGET_EMAIL = "iftimmb@gmail.com";

// Add one or more Google Drive folder IDs here.
const FOLDER_IDS = [
  "1js2YbIdBZ-4BQiXD8k4uLRYpj3aWaSj7",
  // "ANOTHER_FOLDER_ID",
  // "THIRD_FOLDER_ID",
];

// Set true only when the folders are inside a Shared Drive.
const IS_SHARED_DRIVE = false;

// Always start with true. Change to false only after reviewing the log.
const DRY_RUN = true;


function removeUserFromFolders() {
  if (!TARGET_EMAIL || FOLDER_IDS.length === 0) {
    throw new Error("Set TARGET_EMAIL and at least one FOLDER_ID.");
  }

  FOLDER_IDS.forEach(folderId => {
    inspectAndRemovePermission_(folderId);
  });

  if (DRY_RUN) {
    console.log("DRY RUN: no permissions were removed.");
  }
}


function inspectAndRemovePermission_(folderId) {
  let pageToken;
  let found = false;

  do {
    const options = {
      supportsAllDrives: true,
      fields: "permissions(id,type,emailAddress,role),nextPageToken",
    };

    if (IS_SHARED_DRIVE) {
      options.useDomainAdminAccess = true;
    }

    if (pageToken) {
      options.pageToken = pageToken;
    }

    const response = Drive.Permissions.list(folderId, options);
    const permissions = response.permissions || [];

    permissions.forEach(permission => {
      const email = (permission.emailAddress || "").toLowerCase();

      if (permission.type !== "user" || email !== TARGET_EMAIL.toLowerCase()) {
        return;
      }

      found = true;
      console.log(
        `FOUND: folder=${folderId}, email=${permission.emailAddress}, ` +
        `role=${permission.role}, permission=${permission.id}`
      );

      if (!DRY_RUN) {
        const deleteOptions = {
          supportsAllDrives: true,
        };

        if (IS_SHARED_DRIVE) {
          deleteOptions.useDomainAdminAccess = true;
        }

        Drive.Permissions.remove(folderId, permission.id, deleteOptions);
        console.log(`REMOVED: ${TARGET_EMAIL} from ${folderId}`);
      }
    });

    pageToken = response.nextPageToken;
  } while (pageToken);

  if (!found) {
    console.log(
      `NO DIRECT MATCH: ${TARGET_EMAIL} on folder ${folderId}. ` +
      "Access may come from a Group, domain sharing, or a link."
    );
  }
}
```

## 4. Run a dry run

1. Leave this setting as:

   ```javascript
   const DRY_RUN = true;
   ```

2. Select `removeUserFromFolders` in the function dropdown.
3. Click **Run**.
4. Approve the requested Google Drive permissions.
5. Open **Execution log**.
6. Confirm that the target email and folders are correct.

The script will only display the permissions it found. It will not remove anything.

## 5. Execute the removal

After reviewing the dry-run log, change:

```javascript
const DRY_RUN = false;
```

Run `removeUserFromFolders()` again.

The log should show:

```text
REMOVED: iftimmb@gmail.com from FOLDER_ID
```

Afterward, run the script once more with `DRY_RUN = true`. It should report:

```text
NO DIRECT MATCH
```

## 6. Shared Drive folders

If the folder is inside a Shared Drive:

```javascript
const IS_SHARED_DRIVE = true;
```

If the user is a member of the entire Shared Drive, remove their permission from the Shared Drive root instead of processing every child folder. This is usually the cleanest approach.

If the user was directly added to individual folders, include each folder ID in `FOLDER_IDS`.

## 7. Google Group removal

Drive folder permissions and Google Group membership are separate. If the dry run reports `NO DIRECT MATCH`, the user may have access through a Group.

Add the **Admin Directory API** service to the Apps Script project and use this function:

```javascript
function removeUserFromGroups() {
  const userEmail = "iftimmb@gmail.com";
  const dryRun = true;
  let pageToken;

  do {
    const response = AdminDirectory.Groups.list({
      userKey: userEmail,
      maxResults: 200,
      pageToken: pageToken,
    });

    (response.groups || []).forEach(group => {
      console.log(`${dryRun ? "WOULD REMOVE" : "REMOVE"}: ${userEmail} from ${group.email}`);

      if (!dryRun) {
        AdminDirectory.Members.remove(group.email, userEmail);
      }
    });

    pageToken = response.nextPageToken;
  } while (pageToken);
}
```

Run it first with `dryRun = true`, review the log, then change it to `false` and run it again.

## 8. Recommended offboarding workflow

1. Suspend the departing user and sign out active sessions.
2. Transfer required files and business data.
3. Run the Drive script in dry-run mode.
4. Review the execution log.
5. Run the Drive script with `DRY_RUN = false`.
6. Run the Group-removal function if necessary.
7. Review domain, public-link, and external access.
8. Save the execution log for audit purposes.

Google’s file-transfer guidance is available [here](https://support.google.com/a/users/answer/11559716).
