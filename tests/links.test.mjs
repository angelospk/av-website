// Έλεγχος εσωτερικών links, #anchors και assets πάνω στο έτοιμο dist/.
// Δεν κάνει δίκτυο: εξωτερικά links (https://unpkg.com, κ.ά.) παραλείπονται.
import assert from "node:assert/strict";
import { test } from "node:test";
import { anchorsOf, distExists, htmlFiles, readDist, refsOf } from "./helpers.mjs";

const SITE_ORIGIN = new URL(process.env.SITE_URL || "http://localhost:4321").origin;
// Το base path ("/" τοπικά, "/όνομα-repo/" στο Pages) βγαίνει από τα links.
const BASE = (process.env.BASE_PATH || "/").replace(/\/?$/, "/");
const SKIP_SCHEMES = /^(mailto:|tel:|data:|javascript:|blob:)/i;

// Γνωστά προβλήματα του site (δεν διορθώνονται εδώ: το task δεν αλλάζει production κώδικα).
// Κάθε γραμμή: "σελίδα|link" όπως εμφανίζεται στο HTML. Σβήσε τη γραμμή όταν διορθωθεί.
const KNOWN_BROKEN = new Set([
  // Η 404.html δηλώνει hreflang alternate σε /404/ που δεν υπάρχει.
  "404.html|http://localhost:4321/404/",
]);

/** Επιστρέφει διαδρομή μέσα στο dist, ή null αν το link είναι εξωτερικό/παραλείπεται. */
function toDistPath(url, fromPage) {
  if (SKIP_SCHEMES.test(url)) return null;
  const base = new URL(fromPage, `${SITE_ORIGIN}${BASE}`);
  let u;
  try {
    u = new URL(url, base);
  } catch {
    return { error: `μη έγκυρο URL: ${url}` };
  }
  if (u.origin !== SITE_ORIGIN) return null;
  let path = decodeURIComponent(u.pathname);
  if (BASE !== "/" && path.startsWith(BASE)) path = "/" + path.slice(BASE.length);
  else if (BASE !== "/") return { error: `εκτός base path (${BASE}): ${url}` };
  const rel = path.replace(/^\//, "");
  const candidates = rel === "" || rel.endsWith("/")
    ? [`${rel}index.html`]
    : [rel, `${rel}.html`, `${rel}/index.html`];
  const found = candidates.find(distExists);
  return { found, rel, hash: u.hash.slice(1) };
}

test("κανένα σπασμένο εσωτερικό link, anchor ή asset", () => {
  const pages = htmlFiles();
  assert.ok(pages.length >= 10, `λίγες σελίδες στο dist: ${pages.length}`);

  const anchorCache = new Map();
  const anchors = (file) => {
    if (!anchorCache.has(file)) anchorCache.set(file, anchorsOf(readDist(file)));
    return anchorCache.get(file);
  };

  const problems = [];
  let checked = 0;
  for (const page of pages) {
    for (const { attr, url } of refsOf(readDist(page))) {
      if (KNOWN_BROKEN.has(`${page}|${url}`)) continue;
      const r = toDistPath(url, page);
      if (r === null) continue;
      checked++;
      if (r.error) {
        problems.push(`${page}: ${r.error}`);
      } else if (!r.found) {
        problems.push(`${page}: λείπει το ${attr}="${url}"`);
      } else if (r.hash && r.found.endsWith(".html") && !anchors(r.found).has(r.hash)) {
        problems.push(`${page}: λείπει το anchor #${r.hash} στο ${r.found} (${attr}="${url}")`);
      }
    }
  }
  assert.ok(checked > 50, `ελέγχθηκαν μόνο ${checked} links, κάτι δεν πάει καλά με τον parser`);
  assert.deepEqual(problems, [], `\n${problems.join("\n")}`);
});
