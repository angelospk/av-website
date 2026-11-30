import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const DIST = join(ROOT, "dist");

/** Όλα τα .html μέσα στο dist, ως σχετικές διαδρομές με "/". */
export function htmlFiles(dir = DIST) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...htmlFiles(full));
    else if (name.endsWith(".html")) out.push(relative(DIST, full).split(sep).join("/"));
  }
  return out.sort();
}

export function readDist(rel) {
  return readFileSync(join(DIST, rel), "utf8");
}

export function distExists(rel) {
  return existsSync(join(DIST, rel));
}

/** Βγάζει σχόλια και inline scripts, ώστε να μη διαβάζονται strings της JS ως links. */
export function stripNoise(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, "");
}

/** Όλα τα id και name μιας σελίδας (στόχοι για #anchors). */
export function anchorsOf(html) {
  const set = new Set();
  for (const m of stripNoise(html).matchAll(/\b(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    set.add(m[1] ?? m[2]);
  }
  return set;
}

/** Όλες οι τιμές href/src/poster/srcset μιας σελίδας. */
export function refsOf(html) {
  const refs = [];
  for (const m of stripNoise(html).matchAll(
    /\b(href|src|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  )) {
    const attr = m[1].toLowerCase();
    const value = (m[2] ?? m[3]).trim();
    if (attr === "srcset") {
      for (const part of value.split(",")) {
        const url = part.trim().split(/\s+/)[0];
        if (url) refs.push({ attr, url });
      }
    } else if (value) {
      refs.push({ attr, url: value });
    }
  }
  return refs;
}
