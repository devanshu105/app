# Shaadi Stories — PRD

## Vision
A calm, premium mobile planner for Indian weddings that lets the bride/groom and their family collaborate on ceremonies, budget and to-dos from any device.

## Users & Roles
- **Admin** (`devanshusharma105@gmail.com`): can create new weddings, can view/manage all weddings.
- **User**: can only access weddings they own or have been invited to.

## Authentication
- Emergent-managed Google OAuth (one-tap on mobile via `WebBrowser.openAuthSessionAsync` and on web via redirect).
- 7-day server session via `session_token` stored in `expo-secure-store` on mobile and `localStorage` on web.

## Core Screens
1. **Login** — Editorial hero with "Continue with Google".
2. **Weddings Selector** — Lists weddings user has access to. Admin can tap FAB to create a new wedding.
3. **Wedding Detail** (bottom-tab navigator):
   - **Events** — Add/edit ceremonies (Haldi, Mehendi, Sangeet, Ceremony, Reception, etc.) with date, time, venue, notes and a pastel color.
   - **Budget (Expenses)** — Add expenses linked optionally to an event, with category, amount (INR ₹), paid toggle. Header shows Total / Paid / Due metrics. Filter by event.
   - **Checklist** — Add to-do items grouped by event with progress bar. Tap to toggle done.
   - **Members** — Invite collaborators by email. Owner/admin can remove members or delete the wedding.

## Multi-device Sync
All data is stored server-side keyed by wedding. Any user (signed in via Google) who is in the wedding's `member_emails` list automatically sees the wedding on any device the moment they sign in.

## Design
- Modern minimal pastel palette: cream `#FDFCF8`, sage `#95A595`, blush `#F3E3E2`, muted gold `#D4AF37`, ink `#2C302E`.
- Generous spacing, soft rounded cards, custom illustrations for empty states.

## Out of Scope (v1)
- Push notifications
- Vendor directory
- Guest list / RSVP
