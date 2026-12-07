/**
 * Access Desk — Google Apps Script backend
 *
 * Before deploying:
 * 1. Add Google Drive API and Admin Directory API under Services.
 * 2. Replace ALLOWED_ADMIN_EMAILS with approved Workspace admins.
 * 3. Optionally configure additional folders or Shared Drives to scan.
 * 4. Deploy as a web app restricted to your Workspace domain.
 */

const CONFIG = {
  ALLOWED_ADMIN_EMAILS: [
    "admin@yourcompany.com",
  ],

  // Directly shared folders to scan. Add only approved business locations.
  FOLDERS: [
    {
      id: "1js2YbIdBZ-4BQiXD8k4uLRYpj3aWaSj7",
      name: "Example folder",
      sharedDrive: false,
    },
  ],

  // Set true to include every Shared Drive the administrator can manage.
  SCAN_ALL_SHARED_DRIVES: false,
  AUDIT_SHEET_ID: "",
};

function doGet() {
  requireAdmin_();
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Access Desk — Workspace Offboarding")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getSessionInfo() {
  return {
    operator: getOperatorEmail_(),
    mode: "dry-run-first",
    configuredFolders: CONFIG.FOLDERS.length,
    scansAllSharedDrives: CONFIG.SCAN_ALL_SHARED_DRIVES,
  };
}

function scanAccess(targetEmail, folderRefs) {
  const discoveryDeadline = Date.now() + 4 * 60 * 1000;
  requireAdmin_();
  targetEmail = normalizeEmail_(targetEmail);

  const result = {
    targetEmail: targetEmail,
    scannedAt: new Date().toISOString(),
    direct: [],
    groups: [],
    warnings: [],
  };

  const requestedRefs = Array.isArray(folderRefs)
    ? folderRefs.map(ref => String(ref || "").trim()).filter(Boolean)
    : [];

  if (requestedRefs.length) {
    requestedRefs.forEach(ref => scanFolderReference_(ref, targetEmail, result));
  } else {
    CONFIG.FOLDERS.forEach(folder => {
      scanDriveResource_(folder.id, folder.name, folder.sharedDrive, targetEmail, result);
    });
  }

  if (CONFIG.SCAN_ALL_SHARED_DRIVES) {
    try {
      listSharedDrives_().forEach(drive => {
        scanDriveResource_(drive.id, drive.name, true, targetEmail, result);
      });
    } catch (error) {
      result.warnings.push(`Could not list Shared Drives: ${error.message || error}`);
    }
  }

  scanGroups_(targetEmail, result);

  if (!requestedRefs.length) {
    discoverMyDriveFolders_(targetEmail, result, discoveryDeadline);
  }

  return result;
}

function discoverMyDriveFolders_(targetEmail, result, deadline) {
  try {
    const companyDomain = normalizeEmail_(Session.getEffectiveUser().getEmail()).split("@")[1];
    const scanned = new Set(CONFIG.FOLDERS.map(folder => folder.id));
    let pageToken;
    do {
      if (Date.now() >= deadline) {
        result.warnings.push("My Drive discovery reached its time limit. Results are partial.");
        return;
      }
      const options = {
        corpora: "user",
        spaces: "drive",
        includeItemsFromAllDrives: false,
        q: "trashed = false and mimeType = 'application/vnd.google-apps.folder'",
        fields: "nextPageToken,incompleteSearch,files(id,name,driveId,owners(emailAddress))",
        pageSize: 100,
      };
      if (pageToken) options.pageToken = pageToken;
      const response = Drive.Files.list(options);
      if (response.incompleteSearch) {
        const warning = "Google Drive returned an incomplete folder list. Results are partial.";
        if (!result.warnings.includes(warning)) result.warnings.push(warning);
      }
      for (const folder of response.files || []) {
        if (folder.driveId || scanned.has(folder.id)) continue;
        const companyOwned = (folder.owners || []).some(owner =>
          String(owner.emailAddress || "").toLowerCase().endsWith("@" + companyDomain)
        );
        if (!companyOwned) continue;
        scanned.add(folder.id);
        if (!scanDriveResource_(folder.id, folder.name, false, targetEmail, result, {
          location: "My Drive",
          deadline: deadline,
        })) {
          result.warnings.push("My Drive discovery reached its time limit. Results are partial.");
          return;
        }
      }
      pageToken = response.nextPageToken;
    } while (pageToken);
  } catch (error) {
    result.warnings.push(`My Drive discovery did not finish: ${error.message || error}`);
  }
}

function scanFolderReference_(reference, targetEmail, result) {
  try {
    const folderId = extractFolderId_(reference);
    const metadata = Drive.Files.get(folderId, {
      supportsAllDrives: true,
      fields: "id,name,mimeType,driveId",
    });

    if (metadata.mimeType !== "application/vnd.google-apps.folder") {
      throw new Error("The provided resource is not a Google Drive folder.");
    }

    scanDriveResource_(
      metadata.id,
      metadata.name || "Unnamed folder",
      Boolean(metadata.driveId),
      targetEmail,
      result
    );
  } catch (error) {
    result.warnings.push(`Could not scan ${reference}: ${error.message || error}`);
  }
}

function extractFolderId_(reference) {
  const value = String(reference || "").trim();
  const urlMatch = value.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  const id = urlMatch ? urlMatch[1] : value;
  if (!/^[a-zA-Z0-9_-]{10,}$/.test(id)) {
    throw new Error("Enter a Drive folder URL or folder ID.");
  }
  return id;
}

function removeAccess(payload) {
  requireAdmin_();
  if (!payload || !payload.targetEmail || !Array.isArray(payload.items)) {
    throw new Error("The removal request is incomplete.");
  }

  const targetEmail = normalizeEmail_(payload.targetEmail);
  if (!payload.items.length) {
    throw new Error("Select at least one access item to remove.");
  }

  const outcomes = [];
  payload.items.forEach(item => {
    try {
      if (item.resourceType === "group") {
        AdminDirectory.Members.remove(item.resourceId, targetEmail);
      } else if (item.resourceType === "drive" || item.resourceType === "folder") {
        const options = { supportsAllDrives: true };
        if (item.sharedDrive) options.useDomainAdminAccess = true;
        Drive.Permissions.remove(item.resourceId, item.permissionId, options);
      } else {
        throw new Error("Unsupported access type.");
      }

      const outcome = {
        status: "removed",
        resourceType: item.resourceType,
        resourceId: item.resourceId,
        permissionId: item.permissionId || "",
        name: item.name || item.resourceId,
      };
      outcomes.push(outcome);
      writeAudit_(targetEmail, outcome, "removed");
    } catch (error) {
      const outcome = {
        status: "error",
        resourceType: item.resourceType,
        resourceId: item.resourceId,
        permissionId: item.permissionId || "",
        name: item.name || item.resourceId,
        error: String(error.message || error),
      };
      outcomes.push(outcome);
      writeAudit_(targetEmail, outcome, "error");
    }
  });

  return { targetEmail: targetEmail, outcomes: outcomes };
}

function scanDriveResource_(resourceId, resourceName, sharedDrive, targetEmail, result, discovery) {
  try {
    let pageToken;
    do {
      if (discovery && Date.now() >= discovery.deadline) return false;
      const options = {
        supportsAllDrives: true,
        fields: "permissions(id,type,emailAddress,displayName,role,permissionDetails),nextPageToken",
        pageSize: 100,
      };
      if (sharedDrive) options.useDomainAdminAccess = true;
      if (pageToken) options.pageToken = pageToken;

      const response = Drive.Permissions.list(resourceId, options);
      (response.permissions || []).forEach(permission => {
        if (permission.type !== "user" ||
            String(permission.emailAddress || "").trim().toLowerCase() !== targetEmail) return;
        if (discovery && permission.role === "owner") return;

        const inherited = (permission.permissionDetails || []).some(detail => detail.inherited);
        result.direct.push({
          id: `${sharedDrive ? "drive" : "folder"}:${resourceId}:${permission.id}`,
          resourceType: sharedDrive ? "drive" : "folder",
          resourceId: resourceId,
          permissionId: permission.id,
          name: resourceName,
          location: discovery ? discovery.location : sharedDrive ? "Shared Drive" : "Configured folder",
          role: permission.role,
          email: permission.emailAddress,
          sharedDrive: sharedDrive,
          actionable: !inherited,
          reason: inherited ? "Inherited permission; remove it from the parent source." : "",
        });
      });
      pageToken = response.nextPageToken;
    } while (pageToken);
  } catch (error) {
    result.warnings.push(`Could not scan ${resourceName}: ${error.message || error}`);
  }
  return true;
}

function scanGroups_(targetEmail, result) {
  try {
    let pageToken;
    do {
      const options = {
        userKey: targetEmail,
        maxResults: 200,
      };
      if (pageToken) options.pageToken = pageToken;
      const response = AdminDirectory.Groups.list(options);

      (response.groups || []).forEach(group => {
        result.groups.push({
          id: `group:${group.email}`,
          resourceType: "group",
          resourceId: group.email,
          permissionId: "",
          name: group.name || group.email,
          location: "Google Group",
          role: "Member",
          email: targetEmail,
          actionable: true,
          reason: "Removing the user from this Group may change access to other services.",
        });
      });
      pageToken = response.nextPageToken;
    } while (pageToken);
  } catch (error) {
    result.warnings.push(`Could not scan Google Groups: ${error.message || error}`);
  }
}

function listSharedDrives_() {
  const drives = [];
  let pageToken;
  do {
    const options = {
      pageSize: 100,
      useDomainAdminAccess: true,
      fields: "drives(id,name),nextPageToken",
    };
    if (pageToken) options.pageToken = pageToken;
    const response = Drive.Drives.list(options);
    drives.push(...(response.drives || []));
    pageToken = response.nextPageToken;
  } while (pageToken);
  return drives;
}

function normalizeEmail_(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
    throw new Error("Enter a valid email address.");
  }
  return normalized;
}

function getOperatorEmail_() {
  return String(Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || "").toLowerCase();
}

function requireAdmin_() {
  const operator = getOperatorEmail_();
  const allowed = CONFIG.ALLOWED_ADMIN_EMAILS.map(email => email.toLowerCase());
  if (!operator || allowed.indexOf(operator) === -1) {
    throw new Error("This dashboard is limited to approved Workspace administrators.");
  }
  return operator;
}

function writeAudit_(targetEmail, outcome, action) {
  let sheet;
  if (CONFIG.AUDIT_SHEET_ID) {
    sheet = SpreadsheetApp.openById(CONFIG.AUDIT_SHEET_ID).getSheets()[0];
  } else {
    const properties = PropertiesService.getScriptProperties();
    let sheetId = properties.getProperty("ACCESS_DESK_AUDIT_SHEET_ID");
    if (sheetId) {
      sheet = SpreadsheetApp.openById(sheetId).getSheets()[0];
    } else {
      const spreadsheet = SpreadsheetApp.create("Access Desk Audit Log");
      sheet = spreadsheet.getSheets()[0];
      sheet.appendRow(["Timestamp", "Operator", "Target email", "Action", "Resource type", "Resource", "Status", "Error"]);
      properties.setProperty("ACCESS_DESK_AUDIT_SHEET_ID", spreadsheet.getId());
    }
  }
  sheet.appendRow([
    new Date(),
    getOperatorEmail_(),
    targetEmail,
    action,
    outcome.resourceType,
    outcome.name || outcome.resourceId,
    outcome.status,
    outcome.error || "",
  ]);
}
