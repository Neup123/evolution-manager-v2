# Campaign reply board audit (#184)

Draft PR #11, starting manager head `a12cbf4185e7c4ed663402fa0c676c3883d80870`,
API PR #177 baseline head `e7121d7dbca08e26f12e6647b504107d70d6039d`.
The baseline manager browser run 52899857819 passed 51 tests. The CI on the
commit containing this checklist is the source of truth for the new assertions.

| Requirement | Implementation and grouped verification |
|---|---|
| Default replied-only ON, even if an operator has answered | `replyFilterStorage.ts` defaults to true, respecting explicit saved user preferences. The filter uses the server's replied evidence or actual inbound reply, not the latest-message direction. Existing `replies default to anyone who replied and phone search filters live` verifies an inbound-only conversation, answered conversation, a server-replied conversation without loaded reply messages, and an unreplied conversation excluded by default. |
| Automatic Needs follow-up for unmarked eligible conversations | Manager explicitly invokes the guarded initialization POST before the ordinary pure GET. The API owns the durable system outcome, label claim, and duplicate protection. The row badge and status filter use only persisted status IDs; a replied conversation whose label is still pending and whose outcome is null is not falsely marked Needs follow-up. Existing outcome-flow browser fixture tests initialized status, and the default board fixture verifies the unmarked replied row is excluded from Needs follow-up. |
| Status filtering and status names | The companion API supplies configured outcome status names. Labels use operator-localized canonical built-ins and preserve authored custom names; if one ID has different names across campaigns, the combined label makes that visible, while the campaign filter scopes its rows and labels. `configured outcome and results controls render and download in the manager` now changes a real selected outcome, refreshes that campaign's rows by pure GET, immediately removes it from the old status filter and selects the new named status. The selected empty old status stays visible rather than silently switching. |
| One live phone/name search | Normalizes names case/accents and matches across separate name aliases (including separately imported first and last names); normalized phone punctuation supports human-entered numbers. Local filtering does not trigger extra initialization or GET writes per keystroke. The campaign-filter fixture checks split names and accentless Greek search, the default board fixture checks formatted phone and name, and outcome-flow fixture confirms hiding a selected recipient clears its composer without deleting its unsent draft. |
| Campaign view | Manage → View campaign replies clears stale search/status/selection, scopes to the exact campaign and reinstates replied-only ON. Existing `campaign filter isolates conversations and persists` now verifies an actually replied conversation in that campaign, an unreplied one excluded until the toggle is cleared, other campaign rows always excluded, and an activity-only row marked as not necessarily attributable to one campaign. |
| No status read mutation or pending-label misrepresentation | `readCampaignReplies` is GET-only and is used after a confirmed mark to refresh just the affected campaign. The explicit guarded initializer before initial/recovery board loads is deliberate, idempotent and API-owned; view/search/status filter changes do not perform it again. The fixture tracks POST and GET counts through selection, live filter, and mark, and verifies the mark refresh is a GET rather than another initializer. Backend inbound and pure-GET behavior are covered by the companion API draft tests. |

All checks use synthetic local/API fixtures; they are not live recipient,
provider or Motke acceptance. No production 5.6.5 change, live WhatsApp,
dispatch modification, upstream merge, license/heartbeat, deployment, merge,
or GHCR push is permitted by this draft audit.
