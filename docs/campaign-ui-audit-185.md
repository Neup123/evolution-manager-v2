# Campaign UI audit (#185)

Draft only. The starting manager draft was PR #11 at 38c5f24f351916488fa3d35135c7afb0458caa76, exact-head UI run 52892252055, baseline owner evidence artifact 18300272232. All scenarios use HTTP fixture responses and a synthetic local session. No live dispatch or remote provider is needed. The GitHub Actions run on the commit containing this checklist is the source of truth for pass/fail and artifacts; a saved screenshot does not itself establish that an assertion passed.

| Requirement | Baseline gap and correction | Repeatable evidence |
|---|---|---|
| Statistics | Greek totals and empty-selection copy fell back to English; progress accessibility labels exposed an internal metric key and raw date. Totals and metric labels now use the operator language and day formatting; exports have full-size touch targets. | Audit matrix asserts a named sender and successful count label, localized progress names without ISO/camelCase, and export dimensions. Existing statistics fixture asserts 1 successful result in responsive cards/table plus actual synthetic CSV and JSON downloads. Evidence: 185-statistics. |
| Planning | Reasons and categories could be raw API tokens; some labels were English, and a dense recipient table had no keyboard focus. Known reasons and categories are localized, unknown reasons report unavailable, recipient table is keyboard-focusable and contained, and capacity has a scroll cue. | Matrix asserts a localized unknown-reason fallback, no token leak, formatted snapshot time, focusable table with scoped overflow and bounded campaign selector. Existing preview fixtures assert localized retries, capacity, and server-reported eligibility, stickiness and blockers without guessing. Evidence: 185-planning and existing manager-planning-capacity artifacts. |
| Safety dialog | Many form labels were English, the title and close name did not follow Hebrew/Greek, and editing warm-up required ISO syntax. Dialog now follows operator direction and language; safety fields and waits are localized; native UTC date/time edit preserves the API string and limits. | Matrix verifies localized headings, 44 px close/cancel/save, Escape, cancel, and one intercepted save per language with exact UTC time/caps. Existing fixture covers outside click and no master switch or changing defaults. Evidence: 185-safety-form and 185-safety-footer. |
| Message preview | Older mobile screenshot omitted the preview in the nested page scroller. The audit captures the actual preview element, not the top of the editor. | Matrix uses real editor input with a sample in each UI language and verifies one opt-out line plus visible message. Evidence: 185-preview. |
| Variable picker | Older 360 px screenshot omitted the actual picker, and advanced toggles/actions could be shorter than 44 px. Built-in displays consume the API catalog, with full-size localized controls and insertions retaining literal template placeholders. | Matrix expands Advanced, selects a localized example, checks the touch dimensions and inserts a real variable placeholder in the draft. Existing reply, template and management tests cover cursor, fallback and unavailable context. Evidence: 185-variable-picker. |
| Icon navigation | Greek planning label clipped at 360 px. Short visible label retains the full localized accessible name, and buttons wrap rather than ellipsize. | Matrix checks every control is at least 44×44, inside the viewport, readable without horizontal clipping, and yields exactly one active item. Evidence: 185-navigation. |
| RTL and widths | Prior coverage did not cross all six surfaces with all three operator locales. | One matrix journey each for Hebrew RTL, Greek LTR and English LTR. All run at 360, 768 and 1280 CSS pixels; campaign shell and safety portal direction are asserted. |
| Raw machine representations | Operator-facing date/reason/metric labels are distinct from transport values. | UI fixtures assert no raw ISO time, date or synthetic camelCase reason on the audited surfaces. Source scan below catches the prior direct presentation patterns. |

## Source scan

Run these from the manager checkout and classify results before declaring a UI pass:

    git grep -nE '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}|toISOString\(' -- src
    git grep -nE 'aria-label=\{(k\+|.*\.reason|.*\.date)|>\{(block\.category|row\.excluded|entry\.action|entry\.outcome|review\.action)\}' -- src

The first scan found only ISO parsing/validation in campaign limits, campaign date, and settings template form; timestamp creation in chat state; and a wire-format archive filter. The second returned no direct matches. This is a targeted source check, not an assertion about arbitrary imported values, user-authored text, protocol identifiers, machine-readable datetime attributes, or advanced JSON inputs/exports. Those values must remain intact. Dynamic rendering is verified by the browser fixtures, not inferred from grep alone.

## Reviewer checklist

- [ ] Open the latest exact-head campaign-manager-owner-screenshots artifact. Inspect statistics, planning, preview and expanded picker individually at all three widths and locales; the screenshot stem identifies the screen and width.
- [ ] Compare localized safety body and footer independently at all three widths, and icon navigation selected state and word wrapping. At narrow widths, confirm tables scroll inside their own region, not the page.
- [ ] Do not interpret these synthetic fixtures as live provider, production or Motke manual verification. Keep the PR draft.
