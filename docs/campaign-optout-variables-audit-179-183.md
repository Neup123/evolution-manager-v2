# Campaign opt-out lines and variable allowlist audit (#179 / #183)

Draft manager PR #11 baseline `94f1e461537490e03bf09f023f46857d40043a28`,
API PR #177 baseline `e52c78ffa78e69200cf0cc231d7e2c7e34dbcf9e`.
The baseline manager browser run 52901638347 passed 51 tests. New results must
be read from CI on the commit containing this checklist, not inferred from that
baseline.

## #179 — per-language final opt-out line

- The create and edit forms share an interactive opt-out line and a one-word-or-
  phrase-per-line keyword field. The explanation states why the line is appended
  (recipients can stop future campaigns), how to use a template variable, and
  why the response word must be separate. Language-default wording and keyword
  come from the existing API defaults endpoint, including fallback handling.
  Draft management retains existing keyword configurations for other languages
  and removes the conflicting raw JSON editing copy; distinct inbound-only
  template languages also have an editable setting.
- Create readback checks both explicit lines and explicit keyword lists. The
  existing `draft management saves and deletes only after confirmation` journey
  edits a Greek line and two response phrases, verifies PATCH, retains inactive
  language words, then reopens and checks the actual values.
- The existing `invalid opt-out wording can be corrected after a confirmed rejection`
  journey simulates rejection of a response word attached to a variable, corrects
  the literal delimiter, resolves a custom default, verifies the same rendered
  line appears once even when the authored body duplicates it across Unicode line
  separators, and confirms the authored line, keyword and template on save.
- The companion API validation requires a literal detectable response with a
  separator that survives expansion. Legacy previously accepted dynamic settings
  retain eligibility; safe resolved wording stays intact, and if an expansion
  destroys its advertised word the emitted line uses the established language
  default. Stored definitions are not silently rewritten. The server rendering
  used by planning and delivery normalizes equivalent line endings and appends the
  protected suffix once. Previously invalid static templates still fail closed.
- The API's existing `advertised opt-out lines remain detectable in every supported
  language even after global edits` and `opt-out configuration rejects lines with no
  detectable response and supports variables` scenarios verify multilingual
  response handling, actual dynamic rendering, fallback and duplicate removal.
  Existing synthetic queue/transport fixtures cover the protected opt-out suffix.

## #183 — one authoritative variable allowlist

- Creation, management and replies consume the API's published field catalog and
  additive custom-name policy. The manager does not invent a separate business
  allowlist or fabricate catalog-backed fields when the API is unavailable.
- The catalog supplies field groups, human labels, examples and default eligibility.
  Context-only recipient phone, last inbound date, language, region, sender name
  and campaign name cannot acquire fabricated user defaults in create or edit.
  Existing unused legacy defaults may be retained but are clearly not active for
  authoritative values and may be removed.
- The creation sample preview renders allowed custom/default values when the
  catalog is available, otherwise shows an honest placeholder. Actual contextual
  values and dates are resolved by the server, not from stale custom defaults;
  button labels use the same sample renderer. Reply insertion uses the server
  value and does not offer a forged manual stand-in for an unavailable protected field.
- Existing picker, localized preview, and reply fixtures are retained. The grouped
  `authoritative catalog values cannot be given fake defaults in draft creation or editing`
  browser scenario checks creation, protected existing defaults in editing,
  reserved custom names and honest local previews. The companion API tests verify
  the single configured-policy response and authoritative variable rendering.

All evidence is synthetic. The draft must remain open and unmerged pending Motke's
human review, including the actual Hebrew/Greek/English opt-out translations and
recipient-app message rendering. No production change, live WhatsApp, upstream
merge, license activation/heartbeat, dispatch change, GHCR push or deployment.
