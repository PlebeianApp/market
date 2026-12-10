# ADR-0018: Owner Authority and the Server Signing Allowlist

## Status

Proposed

## Date

2026-12-10

## Context

The server holds the app's private key. Browsers send events to the server's WebSocket; the server checks who sent them and, if allowed, re-signs them as the app and publishes them. The app's settings (kind 31990, `d=plebeian-market-handler`) and its admin list (kind 30000, `d=admins`) are both events signed this way.

@maxime-tt reported that any admin can publish the app-settings event and so remove the app's owner. Reading the code confirmed this and found more:

1. **The owner had no meaning on the server.** `EventValidator` accepted app settings from "app or any admin" and the admin list from "any admin". The rule that only the owner adds or removes admins existed only in browser code (`canPromoteToRole`, `canDemoteFromRole`), which a direct client such as `nak` skips.
2. **Two records named the owner.** The server used `ownerPk` in the settings event. The browser used whichever key came first in the admin list. Either could be rewritten by any admin.
3. **A replaced admin list replaced the server's admin set.** `AdminManager.updateFromEvent` cleared and rebuilt the set, so an admin could remove the owner's admin rights outright.
4. **First setup re-opened on every restart.** `index.tsx` always starts the handler with an empty admin list, so bootstrap mode was on at every start. Loading the existing setup from the relay never turned it off. Until someone sent a new setup event, anyone, not just an admin, could publish an admin list or settings, and the server would sign them.
5. **Settings without `"name":` bypassed the settings rule.** Classification used `content.includes('"name":')`, so a kind 31990 event without that text fell through to the general rule.
6. **Validator and handler could disagree.** The validator read the first `d` tag; the handler matched any `d` tag. An event with two `d` tags could be checked as one thing and applied as an admin list.
7. **Admins could get almost any event signed as the app.** The general rule was "sender is an admin", for any kind, including the server-owned vanity and NIP-05 registries.
8. **The settings page relied on hole 4.** `app-miscelleneous.tsx` signed settings with a throwaway key. That only passed because bootstrap mode was wrongly open.

## Decision

### One owner, held by the server

- The owner is `ownerPk` in the app's own settings event, the latest kind 31990 from the app key with `d=plebeian-market-handler`. Hex or npub is accepted and stored as hex.
- `AdminManager` holds the owner (`setOwner`, `getOwner`, `isOwner`). The owner is always in the admin set; no admin list can remove them.
- The browser reads the owner from the same `ownerPk`. The order of the admin list means nothing.

### Owner-only actions, enforced on the server

| Event                                                                                                 | Who may send it (after setup)                    |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| App settings, kind 31990 `d=plebeian-market-handler`                                                  | Owner only. `ownerPk` must be present and valid. |
| Admin list, kind 30000 `d=admins`                                                                     | Owner only. The owner must be on the list.       |
| Editor list, kind 30000 `d=editors`                                                                   | Owner or admin                                   |
| Featured lists: 30405 `d=featured_products`, 30003 `d=featured_collections`, 30000 `d=featured_users` | Owner or admin                                   |
| Blacklist, kind 10000                                                                                 | Owner, admin or editor                           |
| Anything else                                                                                         | Refused                                          |

- The owner can hand ownership over by signing settings with a new `ownerPk`. Nobody else can.
- If the owner is not known (for example the stored settings have no valid `ownerPk`), owner-only actions are refused rather than allowed.
- Events with more than one `d` tag are refused.
- The vanity and NIP-05 registries (`d=vanity-urls`, `d=nip05-names`) are written only by the server after a paid zap; clients can no longer submit them.

### First setup opens only when confirmed

- The handler starts locked.
- Bootstrap mode opens only when the server reached the relay and found no settings event from the app key.
- If the relay is unreachable or the check fails, the server stays locked and logs why. A restart with a reachable relay retries.
- After first setup, bootstrap mode closes and does not reopen.

### One classification

`src/server/EventPolicy.ts` classifies every incoming event once. The validator and the handler both use it.

## Consequences

- An admin can no longer change settings, change the owner, change the admin list or get arbitrary events signed as the app.
- A restart no longer opens a takeover window.
- The settings page now signs with the owner's own signer, so the owner sees one signer prompt per save.
- Any future feature that needs the server to sign a new kind must add it to `EventPolicy.ts` with its rule and a test. This is deliberate.
- An instance whose stored settings lack a valid `ownerPk` locks owner-only actions until the operator republishes settings with the app key (for example with `deploy-simple/scripts/app-settings/publish.ts`).
- Admin lists published before this change that left the owner out still load; the owner is put back in memory. The owner should republish the list to fix the stored copy.

## Not covered

- Who becomes owner at first setup is still "whoever completes `/setup` first" on a fresh install. Installers should finish setup straight after deploy, or set the owner at install time. That is a separate decision.
- Rotating the app key itself.

## Tests

`src/server/__tests__/acl-owner-authority.test.ts` covers each hole above and the owner's remaining powers.
