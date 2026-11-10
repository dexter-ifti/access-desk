import argparse
import csv
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build


SCOPES = ["https://www.googleapis.com/auth/drive"]
CREDENTIALS_FILE = Path("credentials.json")
TOKEN_FILE = Path("token.json")


def get_drive_service():
    credentials = None

    if TOKEN_FILE.exists():
        credentials = Credentials.from_authorized_user_file(
            str(TOKEN_FILE), SCOPES
        )

    if not credentials or not credentials.valid:
        if credentials and credentials.expired and credentials.refresh_token:
            credentials.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(
                str(CREDENTIALS_FILE), SCOPES
            )
            credentials = flow.run_local_server(port=0)

        TOKEN_FILE.write_text(credentials.to_json(), encoding="utf-8")

    return build("drive", "v3", credentials=credentials)


def load_folder_ids(args):
    folder_ids = list(args.folder_id or [])

    if args.folders_csv:
        with Path(args.folders_csv).open(newline="", encoding="utf-8") as file:
            for row in csv.DictReader(file):
                folder_id = row.get("folder_id", "").strip()
                if folder_id:
                    folder_ids.append(folder_id)

    # Preserve order while removing duplicate IDs.
    return list(dict.fromkeys(folder_ids))


def list_permissions(service, folder_id, shared_drive):
    kwargs = {
        "fileId": folder_id,
        "fields": (
            "permissions(id,type,emailAddress,displayName,role,domain),"
            "nextPageToken"
        ),
        "pageSize": 100,
        "supportsAllDrives": True,
    }
    if shared_drive:
        kwargs["useDomainAdminAccess"] = True

    permissions = []
    page_token = None

    while True:
        if page_token:
            kwargs["pageToken"] = page_token
        response = service.permissions().list(**kwargs).execute()
        permissions.extend(response.get("permissions", []))
        page_token = response.get("nextPageToken")
        if not page_token:
            return permissions


def main():
    parser = argparse.ArgumentParser(
        description="Remove one user's direct permission from multiple folders."
    )
    parser.add_argument("--email", required=True)
    parser.add_argument(
        "--folder-id",
        action="append",
        help="Folder ID; repeat this option for multiple folders.",
    )
    parser.add_argument(
        "--folders-csv",
        help="CSV file containing a folder_id column.",
    )
    parser.add_argument("--shared-drive", action="store_true")
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_args()

    folder_ids = load_folder_ids(args)
    if not folder_ids:
        parser.error("Provide --folder-id or --folders-csv.")

    service = get_drive_service()
    target_email = args.email.lower()
    found = 0
    errors = 0

    for folder_id in folder_ids:
        try:
            permissions = list_permissions(
                service, folder_id, args.shared_drive
            )
            matches = [
                permission
                for permission in permissions
                if permission.get("type") == "user"
                and permission.get("emailAddress", "").lower() == target_email
            ]

            if not matches:
                print(f"NO DIRECT MATCH: folder={folder_id}")
                continue

            for permission in matches:
                found += 1
                print(
                    f"FOUND: folder={folder_id} | "
                    f"email={permission.get('emailAddress')} | "
                    f"role={permission.get('role')} | "
                    f"permission={permission.get('id')}"
                )

                if not args.execute:
                    continue

                delete_kwargs = {
                    "fileId": folder_id,
                    "permissionId": permission["id"],
                    "supportsAllDrives": True,
                }
                if args.shared_drive:
                    delete_kwargs["useDomainAdminAccess"] = True

                service.permissions().delete(**delete_kwargs).execute()
                print(f"REMOVED: folder={folder_id}")

        except Exception as error:
            errors += 1
            print(f"ERROR: folder={folder_id} | {error}")

    if errors:
        print(
            "The folder could not be inspected. Verify that the signed-in "
            "account can open the folder and that --shared-drive is correct."
        )
    elif found == 0:
        print(
            "No direct permissions found. Access may come from a Group, "
            "domain sharing, or a link."
        )
    elif not args.execute:
        print("DRY RUN: nothing was removed. Add --execute after review.")


if __name__ == "__main__":
    main()
