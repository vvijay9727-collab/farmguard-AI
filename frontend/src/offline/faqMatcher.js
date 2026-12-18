/**
 * Pure offline FAQ normalization, tokenization, and fuzzy token-overlap matching.
 * Shared across frontend IndexedDB search and automated unit tests.
 */

export function normalizeFaqText(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeFaqText(input) {
  const norm = normalizeFaqText(input);
  if (!norm) return [];
  return norm.split(" ").filter((t) => t.length >= 2);
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dp[i][0] = i;
  for (let j = 0; j < cols; j += 1) dp[0][j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export function rankOfflineFaqEntries(entries, query, limit = 3) {
  const queryNorm = normalizeFaqText(query);
  const queryTokens = tokenizeFaqText(query);
  if (!queryNorm || queryTokens.length === 0) {
    return [];
  }

  const scored = [];

  for (const entry of entries) {
    const qNorm = normalizeFaqText(entry.question);
    const kwNormList = (entry.keywords || []).map(normalizeFaqText);
    const allEntryTokens = new Set([
      ...tokenizeFaqText(entry.question),
      ...kwNormList.flatMap((k) => tokenizeFaqText(k)),
    ]);

    let score = 0;

    if (qNorm.includes(queryNorm)) {
      score += 5;
    }

    for (const qt of queryTokens) {
      if (allEntryTokens.has(qt)) {
        score += 3;
        continue;
      }
      let matched = false;
      for (const et of allEntryTokens) {
        if (
          qt.length >= 4 &&
          et.length >= 4 &&
          (et.includes(qt) || qt.includes(et))
        ) {
          score += 2;
          matched = true;
          break;
        }
        if (qt.length >= 4 && et.length >= 4 && editDistance(qt, et) <= 1) {
          score += 1.5;
          matched = true;
          break;
        }
      }
      if (!matched && qt.length >= 4 && normalizeFaqText(entry.answer).includes(qt)) {
        score += 0.5;
      }
    }

    if (score >= 2) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}
