# Campaign post-landing verification: #180 and #182

Draft-only work for manager PR #11 and API PR #177. Baseline heads:
manager `887b56878d6482f7d5f667df2eff1f6ab8a000c5`, API
`2085b2c2c0989ee10fe7f115644489f3133a48a0`. The previous manager browser
run 52897029008 passed 50 tests; API campaigns run 52894572481 passed
110 unit and 27 PostgreSQL integration tests. Those are baseline results,
not proof of the new changes. The workflow run associated with the commit
containing this document is the authoritative manager result.

## #180 — remove global safety switch, preserve independent protections

| Requirement | Manager evidence and acceptance |
|---|---|
| No global on/off control | Existing settings-template form presents independent outreach, rate, duplicate, failure, quiet-hour, and other controls rather than a master toggle. Browser regression opens a legacy record with `automationSafety.enabled: false`, verifies no master control, and asserts that the obsolete property is omitted from the save payload. |
| Preserve scoped values safely | Legacy false must not turn off independent protections. The existing form reads the explicit limits; the regression checks 7 sends/hour, 900 ms minimum recipient gap, and duplicate protection. A legacy positive typing duration remains in use regardless of the old typing flag. A partial typing range is read with max at least min. |
| Truthful configured-wait preview | Blank numeric durations mean zero, as on save, rather than a missing bound. Invalid or reversed bounds prompt correction instead of displaying a fabricated wait. The preview clearly states that number-level limits and per-message delay can be stricter, and that it is not a live dispatch check. |
| Regression and stale fixtures | The grouped Playwright test `legacy master false cannot hide configured waits and empty bounds save zero without disabling protections` checks configured values, save and re-open, then blank bounds and another save. The standalone settings-template browser fixture/script now expects the legacy master to be absent on save with independent settings preserved; that standalone script is not part of the grouped manager CI. |

The API draft's stored-setting normalization, schema, sender admission, and hard-limit enforcement must be evaluated using its own exact-head grouped campaign tests. The manager does not override those limits.

## #182 — explicit plain URL preview policy

| Requirement | Evidence and acceptance |
|---|---|
| Per-template language control | `LinkPreviewOption` renders a localized choice for each language in creation, draft management and distinct inbound templates. Button templates disable the preview toggle and explain its plain-text scope. |
| Persist enabled and disabled separately | Existing browser test `saving a campaign persists authored buttons and preserves text-only templates` now enters a synthetic URL in two languages, turns preview off/on independently, changes language and verifies both controls retain their values, then confirms the POST and GET read-back. Button template remains unaffected. |
| Edit and read back | Existing browser test `draft management saves and deletes only after confirmation` asserts PATCH contains both boolean settings and exact URLs, refetches the saved draft and reopens it to check the actual checkbox/text state; delete confirmation remains in the same journey. |
| Explicit provider behavior | The API path retains the selected language/template's boolean through rendering and sends `template.linkPreview ?? true` explicitly. Protected campaign text uses explicit metadata resolution (WAUrlInfo or false) before handing content to Baileys. The API draft's single grouped PostgreSQL preview test exercises save/patch/read-back, actual campaign queue admission/delivery, and Baileys content generation with synthetic metadata. |
| URL and card | Manager preview preserves the literal URL; the API fixture verifies exact plain URL + protected opt-out suffix, no interactive button, metadata with matched URL/title/description when enabled, and no card with unchanged URL when disabled. This is a synthetic message-content test, not a real recipient-app visual or link-click test. |

Motke's human verification is required before merge/deploy. In particular,
on an authorized human test, verify a supported plain URL renders a preview
card when enabled, remains clickable with preview off, and does not render an
interactive button. No live WhatsApp, upstream merge, GHCR push, license,
heartbeat, production setting or dispatch modification is permitted by these
draft checks.
