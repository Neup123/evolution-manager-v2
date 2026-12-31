# Evolution settings parity audit

Scope: operator-visible Evolution 5.6.6 Manager campaign creation, draft management, campaign numbers, number settings templates and bindings, and standalone number provisioning. Baselines inspected: API `Neup123/evolution-api@63a787cdb0c38391cd65269cf71d8d488a8b3ff5`, Manager `Neup123/evolution-manager-v2@a5f1d20159f624987c20c11f05e66a399b772b41`. This file describes the proposed draft changes and how to verify them; the baseline SHAs are not claims about post-fix CI.

## Campaign definition: create → edit → read-only

`src/pages/Campaigns/index.tsx` creates the operator's draft. `src/pages/Campaigns/ManageCampaigns.tsx`, `CampaignDefinitionFields.tsx`, `CampaignTemplateEditor.tsx`, `CampaignVariablePicker.tsx` and `InboundTriggerEditor.tsx` cover review/edit. Both `POST /campaigns/create` and `PATCH /campaigns/:id` use the authorized campaign router and server `validDefinition` in API `src/campaigns/router.ts`. On edit, `GET /campaigns/:id` must explicitly confirm that the draft is editable. Changed fields only are submitted; a fresh GET must verify the changed values before the Manager reports success. The server still rejects a changed/started draft atomically and never schedules a send from PATCH. Requests use the existing API authentication and do not add a different editing permission.

| API field (all 21) | New campaign | Later draft edit/readback | Why sealed after start/send history |
| --- | --- | --- | --- |
| `name` | Name | Same name field. Untouched text, including whitespace from API-created campaigns, remains exact. | Name is rendered in actual campaign message variables, not just a list label. |
| `startDate` | Optional date | Same start date; clear or replace. | Changes admission/queued timing. |
| `endDate` | Optional inclusive date | Same end date; clear or replace. | Changes admission/queued timing. |
| `sendingWindow` | Start/end local hours | Edit both hours or inherit 09:00–22:00. Same valid ranges and direction. | Changes recipient-hour gate. |
| `audience` | Imported/contacts + both/either | The same sources and combination, as named controls, not JSON-only. Preserve unrelated stored data. | Changes who can receive messages. |
| `templates` | Locale, text, buttons, link preview | Add/remove language, edit body/buttons/explicit preview per language; compose at the cursor with the same variable picker and sample preview. The fallback stays represented. | Would change what queued recipients receive. |
| `variableDefaults` | Recipient/advanced/custom variable defaults | Add/change/remove defaults; existing server-only fields explain why a default cannot affect them. Same catalog and reserved-name validation. | Would change actual resolved content. |
| `fallbackLanguage` | Pick an existing locale | Pick an existing template locale; fallback cannot be silently removed. | Would change actual message and opt-out language. |
| `participatingInstances` | All eligible by default | All or explicitly selected numbers by name; unavailable saved selections are preserved. | Sender admission and the start enrollment snapshot must not be rewritten. |
| `defaultDailyCap` | Per-number daily cap | Same nonnegative whole count. | Alters number capacity; no edit may relax hard underlying limits. |
| `hourlyCap` | Optional hourly cap | Positive bounded whole cap or inherit. | Alters timing/capacity; the tighter number policy still applies. |
| `warmup` | Optional start + progressive daily caps | Same UTC start and nondecreasing ramp validation, or inherit. | Alters pending sender readiness/capacity. |
| `followUpOfCampaignId` | Optional parent | Change/clear existing campaign reference, excluding self. | Alters inbound-based recipient protections. |
| `optOutPausePercent` | Optional (0,100] | Edit, or blank to inherit; the campaign can only tighten the effective limit. | Alters persistent number-pause safety on replies. |
| `routingRules` | Language and region pairs; prefer/require | Each row has dimension, recipient value, sender value and strength; supports every stored rule and preserves extra data, even multiple same-dimension rules. Codes render LTR. | Alters number targeting and existing send history interpretation. |
| `cooldownDays` | Nonnegative days | Same cooldown data/range. | Alters eligibility after other campaigns. |
| `optOutKeywords` | Optional additional phrases by locale, defaults shown | Edit per locale including locales without a message template; explicitly reset additional keywords. Untouched raw arrays, including one legacy phrase stored with a line break, survive edits in another locale. | Alters whether an inbound reply becomes a suppression or number pause. |
| `optOutLines` | Optional override by locale, default text shown | Edit all configured languages or explicitly inherit the default without resetting additional keywords. Sample preview appends the opt-out line once. | Would change the outgoing opt-out instruction. |
| `outcomeStatuses` | Standard in New; API can set a custom list | Custom IDs, names, colors, success and optional contact-label mapping visible. Used IDs, success meaning and contact labels are locked; display names/colors may still edit on an otherwise untouched draft. If history cannot be checked, outcomes are read-only with a reason. | Preserves recorded outcomes, webhook history, contact labels and reports. |
| `webhook` | Not configured in New; API can set it | Keep/replace/remove. Show the authorized current URL and configured state; the current signing secret is never returned/rendered, and replacement requires fresh secret + HTTPS without URL login details. | Old queued webhook events must not be redirected or signed for another destination. |
| `inboundTrigger` | None in New; API can configure | Enable/disable, eligibility for existing/new recipients, delay, same/different/no message, language variants, bodies, buttons and link preview. | Alters automatic behavior for queued/current recipients. |

A non-draft or legacy draft with any send record retains the full settings view, with a reason rather than silently hiding fields. Unknown lifecycle denies editing. For an already-started campaign, number approval remains a separate explicit audited action via the existing `GET /campaigns/:id/senders` / `POST /campaigns/:id/senders/:instanceId/enroll` workflow. Pause/resume, recipient imports or location updates, opt-out and outcome history, retained send records and duplicate/new campaign operations are separate actions, not editable definition fields. Generated campaign ID, lifecycle, evidence rows, sender assignments/start snapshots and schema metadata are not user-provided mutable New settings. It is intentional that some advanced fields above are editable in a saved draft even though New uses safe defaults; this audit does not add wizard steps.

## Number settings templates, bindings, and instance settings

The shared `SettingsTemplateForm` is used for both New and Edit in `src/pages/SettingsTemplates/index.tsx`. API `src/api/routes/settingsTemplate.router.ts` routes `POST /settings-template/create`, `POST /settings-template/edit`, `GET /settings-template/list`, and the duplicate/delete/assign/unassign/bindings paths through existing auth. Both New and Edit use the same nested schema in `src/validate/settingsTemplate.schema.ts`. Settings objects replace at the API boundary, so an edit must retain any untouched supported data. A settings template is live/shared with all bindings; don't test this on a production number.

| Settings/template fields audited | Create → edit / read-only verdict |
| --- | --- |
| Template name; server-generated ID; created/updated metadata | Name editable in both. A rename-only request does not replace nested settings or explicit inheritance. IDs/timestamps are readback metadata, not create inputs. |
| Default local-read TTL and per-method TTL overrides | Same editor and validation in New and Edit; blank default TTL preserves instance inheritance. The explicit `Use instance cache overrides` control stores null (inherit); a configured empty object intentionally has no per-method overrides. |
| Typing minimum, maximum, characters per second, random variation, visible presence, photo/video caption behavior | Same editor, validation, and readback. Typing enabled is derived from min/max, not an independent switch; the legacy safety master switch remains retired. |
| Per-number minute/hour/day; per-recipient minute/day; minimum spacing | Same New/Edit rate controls. Runtime hard concurrency stays one and is not an operator-tunable bypass. |
| Campaign policy enabled/allow, routing region, routing languages, number daily cap, opt-out threshold, warm-up start and daily caps | Same New/Edit form, no dropped region/languages or unintentional normalization of untouched advanced settings. A campaign-enabled number still needs valid warm-up and outreach tracking. |
| Outreach enabled, daily new/dormant contact cap, days until inactive | Same editor and effective inheritance. |
| Quiet hours enabled, start, end, zone | Same editor; a newly selected zone must be valid IANA, while an untouched legacy value is preserved. |
| Blocked/allowed recipient lists and allowlist switch | Same lookup and advanced IDs on New/Edit. |
| Duplicate check enabled, look-back seconds, similarity threshold | Same editor. |
| Failure pause enabled, consecutive failures and duration | Same editor. |
| Audit retention days | Same editor. |
| Mistakes generator inheritance, kind/mode, chars per mistake, enabled, minimum/maximum letters, probability | Same controls wherever the feature applies. API-defined cumulative mode/interval are displayed but locked for an existing stream; rewriting the interval would break continuity. Unrelated draft edits do not replace them. |
| Number/group/contact binding, exact target and selected template | Create/replace with the existing localized Assign at the same exact scoped key, or explicitly remove that binding. Existing number limits are not rewritten. Updating a shared template updates its existing bindings rather than cloning it. |
| Standalone instance settings call rejection + reply, ignore groups, always online, read messages, full-history sync, read status | Instance Settings loads current data and writes through existing `GET /settings/find/:instance` and `POST /settings/set/:instance`. Distinct from provisioning identity. |
| Standalone mistakes generator, archive and local read settings | Existing per-instance Settings/Archive and number-template surfaces; no coupling to campaign draft state. Standalone general save preserves untouched lower-level safety/cache/mistakes fields, which are not newly relaxed; failed or incomplete readback disables the form and requires retry. |

## Standalone number provisioning

`src/pages/Dashboard/NewInstance.tsx` submits five fields to `POST /instance/create`; `instance.controller.ts` sets them, `services/monitor.service.ts::saveInstance` persists them, and `GET /instance/fetchInstances` returns the authorized row. `src/pages/instance/DashboardInstance/InstanceProvisioning.tsx` presents the route's actual readback: it never guesses that an unprovided value is the current session’s phone, and does not receive/render a raw credential as a prop.

| Manager create field | Later operator surface / reason |
| --- | --- |
| Name | Read-only original name in Number setup. API paths, session and integration routing use this name. |
| Channel/provider | Read-only, friendly name. A different provider needs a distinct connection and credentials. |
| Optional provisioned number | Read-only original stored number or “Not provided.” Separate from the number reported by the currently linked provider session; pairing is not a settings edit. |
| WhatsApp Business ID | Read-only when applicable. It identifies the account linked by the provider. |
| Instance API token | Show configured/not provided status only in the new panel; current access/copy controls remain separate and unchanged. Not an ordinary settings edit; otherwise existing API clients can immediately break. |
| Go: name, token | Same read-only setup identity. Provider is Go; linked phone is not a Go New form input. |
| Go: proxy host, port, user, password | Editable in existing Proxy page (linked from Number setup), using the existing proxy query/mutation; its password entry remains masked. |

API-only `qrcode` is a one-time request, not persisted settings; no proxy test, QR, pair, restart or live provider action is called by the draft UI or tests. Other native `instance/create` API knobs (general Settings, proxy, Webhook/RabbitMQ/NATS/SQS, Chatwoot) already have their own APIs and are not inputs on Manager's New number form. Authorized API changes to a VoIP token use native instance settings rather than the campaign UI and can reconnect the provider, so this draft does not surface or invoke that credential change. Meta WhatsApp Business message-template endpoints are separate provider integrations, not Campaign message bodies or Number Settings Templates.

## Synthetic evidence and release boundary

- Manager `tests/campaigns.settings-parity.ts`: one changed-only synthetic edit/reopen journey exercises the source scope, multi-rule routing, stored missing number selection, status immutability and display-name edit, real variable chooser/preview, old-name/keyword preservation, per-language reset to inherited opt-out text, unchanged inbound settings and webhook redaction. Attempted prior-send edit remains unavailable even for a draft.
- Same browser spec: nine cells, en/he/el × 360/768/1280, with actual scrolled viewport captures of schedule, audience, senders, routing, outcome controls, template preview/picker, inbound and webhook settings; then sealed reason/preview and the original Number setup. Twelve `campaign-settings-*.png` per cell if every assertion executes (108 expected); +30 technical codes remain LTR. Capture excludes real credentials and recipients.
- Manager `tests/campaigns.number-template.ts`: grouped New/Edit number policy, rename-only/null inheritance and override-clear readback, preserved untouched instance settings, existing cumulative mode/interval read-only evidence. Includes 18 number-routing matrix images, 9 focused instance settings images, 9 assignment images, one failed-readback/retry image and two cache-inheritance images (39 planned) in the same CI evidence path; these are planned captures until CI produces the exact-head artifact.
- API suite: synthetic authenticated draft create/edit/get, all 21 business fields, redacted webhook signing secret, history-preserving outcome edits, then sealed writes rejected even when records exist on a legacy draft.
- Tests and screenshots are evidence only once the grouped draft CI on the exact candidate heads completes. This audit does not itself claim any runs, production acceptance, releases, integrations or provider behavior changed. No deployment, GHCR update, main merge, dispatch setting change, WhatsApp send or live settings mutation authorized by this audit.
