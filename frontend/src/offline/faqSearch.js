import faqData from "../data/offlineFaq.json";
import { openUserOfflineDb } from "./offlineDb";
import {
  normalizeFaqText,
  rankOfflineFaqEntries,
  tokenizeFaqText,
} from "./faqMatcher";

export { normalizeFaqText, tokenizeFaqText };

/**
 * Ensures the bundled FAQ entries are seeded into the active user's IndexedDB store.
 * Falls back cleanly to bundled JSON if guest / unauthenticated or IDB unavailable.
 */
export async function seedAndLoadFaqEntries(language = "en") {
  const lang = ["en", "te", "hi"].includes(language) ? language : "en";
  try {
    const db = await openUserOfflineDb();
    if (db) {
      const count = await db.count("faqEntries");
      if (count < faqData.length) {
        const tx = db.transaction("faqEntries", "readwrite");
        for (const entry of faqData) {
          await tx.store.put(entry);
        }
        await tx.done;
      }
      const stored = await db.getAll("faqEntries");
      if (Array.isArray(stored) && stored.length > 0) {
        return stored.filter((e) => e.language === lang);
      }
    }
  } catch {
    // Fall back safely to bundled offline JSON
  }
  return faqData.filter((e) => e.language === lang);
}

/**
 * Searches offline FAQ entries in the selected language using token overlap + light fuzzy matching.
 * Returns up to `limit` top matches sorted by relevance score.
 */
export async function searchOfflineFaq(query, language = "en", limit = 3) {
  const entries = await seedAndLoadFaqEntries(language);
  return rankOfflineFaqEntries(entries, query, limit);
}
