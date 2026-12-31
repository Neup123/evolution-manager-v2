const normalizeOptOutPhrase = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** Match a literal response phrase, without treating a placeholder as an empty word boundary. */
export const containsLiteralOptOutPhrase = (line: string, phrase: string) => {
  const keyword = normalizeOptOutPhrase(phrase);
  if (!keyword) return false;
  const literals = line.split(/\{\{[^}]*\}\}/g);
  return literals.some((literal, index) => {
    const normalized = normalizeOptOutPhrase(literal);
    if (!normalized) return false;
    const raw = literal.normalize('NFKD');
    // A phrase at a placeholder edge must have a literal delimiter. A variable
    // can expand to letters or digits, so deleting it would fabricate a boundary.
    const leftBoundary = index === 0 || /^[^\p{L}\p{N}\p{M}]/u.test(raw);
    const rightBoundary = index === literals.length - 1 || /[^\p{L}\p{N}\p{M}]$/u.test(raw);
    return ((leftBoundary ? ' ' : '|') + normalized + (rightBoundary ? ' ' : '|')).includes(' ' + keyword + ' ');
  });
};
const sentenceEnd = /^[.!?;…׃。！？؛]+/u;
const lineBreak = /[\n\r\u2028\u2029]/u;
const wordSpans = (text: string) =>
  [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((match) => ({
    word: normalizeOptOutPhrase(match[0]),
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  })).filter((token) => !!token.word);

/** Remove only complete known footer copies, never arbitrary opt-out keywords
 * or semantically similar operator prose. Keep word boundaries and exact
 * source offsets so unrelated text and formatting are not normalized.
 */
function stripKnownOptOutCopies(text: string, sentences: readonly string[]): string {
  const known = sentences.map((sentence) => sentence.trim()).filter(Boolean);
  const normalized = new Set(known.map(normalizeOptOutPhrase).filter(Boolean));
  const body = text
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .filter((part) => !normalized.has(normalizeOptOutPhrase(part)))
    .join('\n');
  // A one-word configured footer is removable as a whole line only; a bare
  // occurrence of STOP (or a translated keyword) can be ordinary message text.
  const patterns = known
    .map((literal) => ({ words: wordSpans(literal).map((token) => token.word) }))
    .filter((pattern) => pattern.words.length > 1)
    .sort((a, b) => b.words.length - a.words.length);
  const words = wordSpans(body);
  const ranges: { start: number; end: number }[] = [];
  for (let index = 0; index < words.length; index++) {
    for (const pattern of patterns) {
      if (!pattern.words.every((word, offset) => words[index + offset]?.word === word)) continue;
      const start = words[index].start;
      let end = words[index + pattern.words.length - 1].end;
      const ending = sentenceEnd.exec(body.slice(end))?.[0] ?? '';
      end += ending.length;
      const preceding = body.slice(0, start);
      const next = body.slice(end);
      const lineStart = Math.max(preceding.lastIndexOf('\n'), preceding.lastIndexOf('\r')) + 1;
      const breakAfter = next.search(lineBreak);
      const lineEnd = breakAfter < 0 ? body.length : end + breakAfter;
      const beforeLine = body.slice(lineStart, start);
      const afterLine = body.slice(end, lineEnd);
      // Require sentence boundaries even for an exact match, so a quoted
      // footer inside unrelated prose is left intact.
      const startsSentence = !beforeLine.trim() || /[.!?;…׃。！？؛][\s"'’”»)\]]*$/u.test(beforeLine);
      const endsSentence = !!ending || !afterLine.trim();
      if (!startsSentence || !endsSentence) continue;
      if (!beforeLine.trim() && !afterLine.trim()) {
        // A pasted/line-wrapped footer occupies complete lines. Remove just
        // those lines and their following separator, retaining other paragraphs.
        ranges.push({ start: lineStart, end: lineEnd < body.length ? lineEnd + 1 : lineEnd });
      } else {
        const spacesAfter = /^[ \t]*/.exec(next)?.[0].length ?? 0;
        const spacesBefore = !afterLine.trim() ? /[ \t]*$/.exec(beforeLine)?.[0].length ?? 0 : 0;
        ranges.push({ start: start - spacesBefore, end: end + spacesAfter });
      }
      index += pattern.words.length - 1;
      break;
    }
  }
  const merged: typeof ranges = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && last.end >= range.start) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  let result = body;
  for (const { start, end } of merged.reverse()) {
    // Merging two adjacent copies can move the start back to the first
    // sentence. If the combined deletion reaches the line ending, remove
    // the horizontal padding before that first sentence as well.
    const lineEnding = end === body.length || lineBreak.test(body[end]);
    const padding = lineEnding ? (/[ \t]*$/.exec(body.slice(0, start))?.[0].length ?? 0) : 0;
    result = result.slice(0, start - padding) + result.slice(end);
  }
  return result.trimEnd();
}

function hasNormalizedOptOutPhrase(text: string, phrase: string): boolean {
  const keyword = normalizeOptOutPhrase(phrase);
  return !!keyword && (' ' + normalizeOptOutPhrase(text) + ' ').includes(' ' + keyword + ' ');
}

/** The preview shows the resolved footer separately. Keep its body in step
 * with the API's complete-known-footer rule, not fuzzy removal of prose.
 */
function campaignPreviewBody(text: string, effective: string, standard?: string, previous?: string): string {
  const prior = previous?.trim();
  return stripKnownOptOutCopies(
    text
      .split(/\r\n|[\n\r\u2028\u2029]/)
      .filter((part) => !prior || part.trim() !== prior)
      .join('\n'),
    [effective, standard ?? ''],
  );
}

export function optOutPreview(
  body: string,
  sourceLine: string,
  render: (text: string) => string,
  standard?: string,
  keywords?: readonly string[],
): {body: string; line: string} {
  const resolved = render(sourceLine).replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  const standardLine = standard?.trim();
  const advertised = sourceLine.replace(/\{\{[^}]*\}\}/g, '');
  const fallback = !!standardLine && !!keywords?.length && !keywords.some(keyword =>
    hasNormalizedOptOutPhrase(advertised, keyword) && hasNormalizedOptOutPhrase(resolved, keyword));
  const line = fallback ? (standardLine ?? resolved) : resolved;
  return {body: campaignPreviewBody(render(body), line, standardLine, fallback ? resolved : undefined), line};
}

const responseCues = [
  'reply', 'respond', 'send', 'text',
  'השיבו', 'השב', 'השיבי', 'שלחו', 'שילחו', 'שלח', 'שלחי', 'ענו', 'ענה', 'עני',
  'απαντήστε', 'στείλτε', 'αποστείλετε', 'γράψτε',
];

/** Suggest an explicit final-line move; never remove a paraphrase automatically. */
export function likelyManualOptOutFooter(
  text: string,
  effective: string,
  standard: string | undefined,
  keywords: readonly string[],
): {line: string; body: string} | null {
  const lines = text.trimEnd().split(/\r\n|[\n\r\u2028\u2029]/);
  const line = lines.pop()?.trim() ?? '';
  const normalized = normalizeOptOutPhrase(line);
  if (!normalized || [effective, standard].some(known => !!known && normalizeOptOutPhrase(known) === normalized) ||
    !keywords.some(keyword => containsLiteralOptOutPhrase(line, keyword)) ||
    !responseCues.some(cue => containsLiteralOptOutPhrase(line, cue))) return null;
  // Preserve all original body bytes up through the separator before the selected final line.
  const finalLine = text.trimEnd().match(/[\n\r\u2028\u2029]([^\n\r\u2028\u2029]*)$/u);
  const body = finalLine?.index === undefined ? '' : text.slice(0, finalLine.index).trimEnd();
  return {line, body};
}
