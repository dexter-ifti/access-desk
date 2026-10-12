# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: static HTML/CSS/JavaScript prototype; eventual deployment target is a Google Apps Script web app.

## Users

Workspace administrators and trusted operations staff who need to remove a departing employee's access without editing code.

## Product Purpose

Provide a safe browser dashboard for scanning and removing a user's direct Google Drive permissions, Shared Drive access, and Google Group membership. Success means an authorized operator can complete offboarding with a reviewable dry run and an audit trail.

## Positioning

A review-first offboarding console that makes risky access removal understandable before it becomes irreversible.

## Operating Context

Used inside a company Workspace environment during employee offboarding. The operator enters an email address, scans access, reviews direct and inherited access, confirms selected removals, and records the result.

## Capabilities and Constraints

- Direct Drive permissions, Shared Drive membership, and Google Group membership are separate access types.
- Direct permissions can be removed; Group, domain-wide, public-link, and external access must be identified clearly and handled according to policy.
- The interface must default to dry-run mode.
- The tool must never delete files as part of access removal.
- The Apps Script deployment must restrict usage to approved Workspace administrators.
- The prototype uses illustrative data and must not imply live Google API results.

## Product Principles

- Review before removal.
- Explain access in plain language.
- Keep destructive actions explicit and narrow.
- Preserve an audit trail.
- Prefer organization-level access patterns over individual sharing.

## Accessibility & Inclusion

Use keyboard-accessible controls, visible focus states, readable contrast, clear status text, and non-color-only status indicators.
