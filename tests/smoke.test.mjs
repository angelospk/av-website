// Smoke tests: μικρός static server πάνω στο dist/ (μόνο 127.0.0.1, χωρίς δίκτυο)
// και έλεγχος status + βασικού στοιχείου ανά διαδρομή.
// Δεν χρησιμοποιεί `astro preview`: στο Astro 7 μένει ζωντανός σε background.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { after, before, describe, test } from "node:test";
import { DIST, ROOT } from "./helpers.mjs";

const HOST = "127.0.0.1";
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
let server;
let origin;

/** Σερβίρει αρχεία από το dist/ όπως το GitHub Pages: /x/ → /x/index.html, αλλιώς 404.html με status 404. */
function handler(req, res) {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const rel = normalize(path).replace(/^([/\\])+/, "");
  const candidates = path.endsWith("/") ? [join(rel, "index.html")] : [rel, `${rel}.html`, join(rel, "index.html")];
  for (const c of candidates) {
    if (c.startsWith("..")) break;
    try {
      const body = readFileSync(join(DIST, c));
      res.writeHead(200, { "content-type": TYPES[extname(c)] ?? "application/octet-stream" });
      return res.end(body);
    } catch {
      /* δοκίμασε την επόμενη */
    }
  }
  res.writeHead(404, { "content-type": TYPES[".html"] });
  res.end(readFileSync(join(DIST, "404.html")));
}

async function get(path) {
  const res = await fetch(origin + path);
  return { status: res.status, body: await res.text() };
}

/** Slugs από τα src/content/projects/<slug>.el.md που δεν είναι draft. */
function publishedSlugs() {
  const dir = join(ROOT, "src/content/projects");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".el.md"))
    .filter((f) => !/^draft:\s*true\s*$/m.test(readFileSync(join(dir, f), "utf8")))
    .map((f) => f.replace(/\.el\.md$/, ""));
}

before(async () => {
  server = createServer(handler);
  await new Promise((resolve) => server.listen(0, HOST, resolve));
  origin = `http://${HOST}:${server.address().port}`;
});

after(() => {
  server?.close();
});

describe("βασικές διαδρομές", () => {
  test("/ : ελληνική αρχική με h1, μενού, έργα και φόρμα", async () => {
    const { status, body } = await get("/");
    assert.equal(status, 200);
    assert.match(body, /<html lang="el"/);
    assert.match(body, /<title>[^<]+<\/title>/);
    assert.match(body, /<h1[^>]*>\s*\S/);
    for (const id of ["projects", "services", "contact", "contactForm", "projectGrid"]) {
      assert.match(body, new RegExp(`id="${id}"`), `λείπει το #${id}`);
    }
  });

  test("/en/ : αγγλική αρχική με h1 και φόρμα", async () => {
    const { status, body } = await get("/en/");
    assert.equal(status, 200);
    assert.match(body, /<html lang="en"/);
    assert.match(body, /<h1[^>]*>\s*\S/);
    assert.match(body, /id="contactForm"/);
  });

  test("κάθε έργο έχει σελίδα στα ελληνικά και στα αγγλικά με h1", async () => {
    const slugs = publishedSlugs();
    assert.ok(slugs.length >= 1, "δεν βρέθηκε κανένα έργο στο src/content/projects");
    const bad = [];
    for (const slug of slugs) {
      for (const [path, lang] of [[`/erga/${slug}/`, "el"], [`/en/projects/${slug}/`, "en"]]) {
        const { status, body } = await get(path);
        if (status !== 200 || !body.includes(`<html lang="${lang}"`) || !/<h1[^>]*>\s*\S/.test(body)) {
          bad.push(`${path} (status ${status})`);
        }
      }
    }
    assert.deepEqual(bad, [], "σελίδες έργων που λείπουν ή είναι χωρίς h1");
  });

  test("άγνωστη διαδρομή: 404 με τη σελίδα «δεν βρέθηκε»", async () => {
    const { status, body } = await get("/δεν-υπάρχει-αυτή-η-σελίδα/");
    assert.equal(status, 404);
    assert.match(body, /<h1[^>]*>\s*\S/);
  });

  test("κεντρικά assets υπάρχουν στο dist", async () => {
    for (const path of ["/styles.css", "/app.js", "/logo.svg"]) {
      const { status } = await get(path);
      assert.equal(status, 200, path);
    }
  });
});
