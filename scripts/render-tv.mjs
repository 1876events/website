// Renders the TV slides (/tv/) into images:  npm run tv
// Run it after changing any copy or photo the slides use, then commit
// public/tv/slides/ and src/tv-slides.json. `npm run check` reminds you.
//
// Draws tvSource() from src/template.mjs in a headless browser and saves every
// slide twice: 1920×1080 and 3840×2160 JPEGs. File names carry a content hash,
// so TVs and caches never show a stale image under a new name.
// Needs Playwright (npm i --no-save playwright) and Chromium, Chrome or Edge.

import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as content from "../src/content.mjs";
import { landingPages } from "../src/pages.mjs";
import { renderTvSource } from "../src/template.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const publicDir = join(root, "public");
const outDir = join(publicDir, "tv", "slides");
const hash = (data) => createHash("sha256").update(data).digest("hex");

const photos = JSON.parse(await readFile(join(root, "src", "photos.json"), "utf8").catch(() => "{}"));
const html = renderTvSource({ ...content, landingPages }, photos);

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i --no-save playwright");
  process.exit(1);
}
const launch = async () => {
  for (const channel of [undefined, "msedge", "chrome"]) {
    try {
      return await chromium.launch({ channel });
    } catch {}
  }
  console.error("No browser found. Run: npx playwright install chromium");
  process.exit(1);
};

const types = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const browser = await launch();
const sizes = [
  { key: "hd", scale: 1 },
  { key: "uhd", scale: 2 },
];
const shots = {};

for (const { key, scale } of sizes) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  const page = await context.newPage();
  // Serve the artwork and the site's own fonts and photos, nothing else.
  await page.route("**/*", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
    const file = join(publicDir, normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, ""));
    const body = await readFile(file).catch(() => null);
    if (!body) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: types[file.slice(file.lastIndexOf("."))] || "application/octet-stream", body });
  });
  await page.goto("http://tv.local/", { waitUntil: "load" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r)))));
  });
  const slides = await page.$$eval(".tv-slide", (els) => els.map((el) => el.querySelector("h2").textContent.trim()));
  shots[key] = [];
  for (let i = 0; i < slides.length; i++) {
    await page.evaluate((i) => {
      document.querySelectorAll(".tv-slide").forEach((s, k) => s.classList.toggle("is-on", k === i));
    }, i);
    // Wait until this slide's photos are decoded, or they can come out blank.
    await page.evaluate((i) => Promise.all([...document.querySelectorAll(".tv-slide")[i].querySelectorAll("img")].map((img) => img.decode().catch(() => {}))), i);
    await page.waitForTimeout(300);
    shots[key].push({ alt: slides[i], jpg: await page.screenshot({ type: "jpeg", quality: 90 }) });
  }
  await context.close();
}
await browser.close();

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const save = async (i, key) => {
  const { alt, jpg } = shots[key][i];
  const name = `${String(i + 1).padStart(2, "0")}-${slug(alt)}-${key === "hd" ? "1080" : "2160"}.${hash(jpg).slice(0, 8)}.jpg`;
  await writeFile(join(outDir, name), jpg);
  return `/tv/slides/${name}`;
};
const slides = [];
for (let i = 0; i < shots.hd.length; i++) slides.push({ alt: shots.hd[i].alt, hd: await save(i, "hd"), uhd: await save(i, "uhd") });

const manifest = { version: hash(JSON.stringify(slides)).slice(0, 12), source: hash(html).slice(0, 16), slides };
await writeFile(join(root, "src", "tv-slides.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Rendered ${slides.length} TV slides into public/tv/slides/ (version ${manifest.version}).`);
