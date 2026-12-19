// Quality checks on the built site. Run after a build:  npm run check
// Checks every page for: one <h1>, no skipped heading levels, unique titles and
// descriptions of sensible length, canonical URLs, valid JSON-LD, working
// internal links and #anchors, image alt text and dimensions, and a sitemap
// that lists every indexable page. Also exercises the inquiry handler.

import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "../src/content.mjs";
import { handleInquiry } from "../api/_inquiry.js";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const problems = [];
const warn = [];
const fail = (page, msg) => problems.push(`${page}: ${msg}`);

const walk = async (dir) =>
  (await readdir(dir, { withFileTypes: true })).flatMap((e) => (e.isDirectory() ? [] : [join(dir, e.name)])).concat(
    ...(await Promise.all((await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => walk(join(dir, e.name)))))
  );

const files = (await walk(dist)).map((f) => "/" + relative(dist, f).replace(/\\/g, "/"));
const fileSet = new Set(files);
const htmlFiles = files.filter((f) => f.endsWith(".html"));
const urlOf = (f) => (f.endsWith("/index.html") ? f.slice(0, -10) : f);
const resolves = (path) => fileSet.has(path) || fileSet.has(path.replace(/\/?$/, "/index.html"));

const titles = new Map();
const descs = new Map();
const indexable = [];
const pages = {};

for (const f of htmlFiles) {
  const html = await readFile(join(dist, f), "utf8");
  const url = urlOf(f);
  pages[url] = html;
  const noindex = /<meta name="robots" content="noindex/.test(html);
  if (!noindex) indexable.push(url);

  const h1 = html.match(/<h1[\s>]/g) || [];
  if (h1.length !== 1) fail(url, `${h1.length} <h1> elements`);
  let last = 0;
  for (const [, lvl] of html.matchAll(/<h([1-6])[\s>]/g)) {
    if (+lvl > last + 1 && last) fail(url, `heading jumps from h${last} to h${lvl}`);
    last = +lvl;
  }

  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  if (!noindex) {
    if (title.length < 25 || title.length > 65) warn.push(`${url}: title is ${title.length} characters`);
    if (desc.length < 110 || desc.length > 165) warn.push(`${url}: description is ${desc.length} characters`);
    if (titles.has(title)) fail(url, `same title as ${titles.get(title)}`);
    if (descs.has(desc)) fail(url, `same description as ${descs.get(desc)}`);
    titles.set(title, url);
    descs.set(desc, url);
    const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
    if (canon !== site.domain + url) fail(url, `canonical is ${canon}`);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (!ld) fail(url, "no JSON-LD");
    else
      try {
        const data = JSON.parse(ld[1]);
        const types = data["@graph"].map((n) => [].concat(n["@type"]).join("+"));
        if (!types.some((t) => t.includes("LocalBusiness"))) fail(url, "JSON-LD has no LocalBusiness");
        if (!["/", "/fr/"].includes(url) && !types.includes("BreadcrumbList")) fail(url, "JSON-LD has no BreadcrumbList");
        // FAQPage structured data must match the visible questions exactly.
        // Typesetting adds no-break spaces to the visible text only, so compare with plain spaces.
        const spaces = (x) => x.replace(/[  ]/g, " ");
        const textOf = (h) => spaces(h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')).trim();
        const visible = [...html.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<div class="faq__a"><p>([\s\S]*?)<\/p>/g)].map((m) => [textOf(m[1]), textOf(m[2])]);
        const faqNode = data["@graph"].find((n) => n["@type"] === "FAQPage");
        const marked = (faqNode?.mainEntity || []).map((q) => [spaces(q.name), spaces(q.acceptedAnswer.text)]);
        if (JSON.stringify(visible) !== JSON.stringify(marked)) fail(url, `FAQPage structured data (${marked.length}) doesn't match the ${visible.length} visible FAQs`);
      } catch (e) {
        fail(url, `JSON-LD doesn't parse: ${e.message}`);
      }
  }

  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, href] of html.matchAll(/\shref="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:)/.test(href)) continue;
    const [path, hash] = href.split("#");
    if (path && !resolves(path)) fail(url, `broken link ${href}`);
    if (hash && !path && !ids.has(hash)) fail(url, `missing anchor #${hash}`);
    if (hash && path && path !== url) {
      const target = await readFile(join(dist, path.endsWith("/") ? path + "index.html" : path), "utf8").catch(() => "");
      if (!target.includes(`id="${hash}"`)) fail(url, `missing anchor ${href}`);
    }
  }
  for (const [, src] of html.matchAll(/\ssrc="(\/[^"]+)"/g)) if (!resolves(src)) fail(url, `missing file ${src}`);
  for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/g))
    for (const part of set.split(",")) {
      const src = part.trim().split(" ")[0];
      if (!resolves(src)) fail(url, `missing file ${src}`);
    }
  for (const [img] of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="/.test(img)) fail(url, `image without alt: ${img.slice(0, 80)}`);
    if (!/\swidth="\d+"/.test(img) || !/\sheight="\d+"/.test(img)) fail(url, `image without width/height: ${img.slice(0, 80)}`);
  }
}

// Every indexable page links to itself and to its other-language version, and
// the other version links back.
for (const u of indexable) {
  const alts = [...pages[u].matchAll(/<link rel="alternate" hreflang="(en-CA|fr-CA)" href="([^"]+)"/g)].map((m) => [m[1], m[2].replace(site.domain, "")]);
  if (alts.length !== 2) fail(u, `expected 2 hreflang links, found ${alts.length}`);
  if (!alts.some(([, p]) => p === u)) fail(u, "hreflang doesn't include the page itself");
  for (const [, p] of alts) {
    if (!pages[p]) fail(u, `hreflang points to missing page ${p}`);
    else if (!pages[p].includes(`href="${site.domain}${u}"`)) fail(u, `${p} doesn't link back with hreflang`);
  }
  const lang = (pages[u].match(/<html lang="([^"]+)"/) || [])[1];
  if (u.startsWith("/fr/") !== (lang === "fr-CA")) fail(u, `html lang is ${lang}`);
}

const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
const inMap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(site.domain, ""));
for (const u of indexable) if (!inMap.includes(u)) fail("sitemap.xml", `missing ${u}`);
for (const u of inMap) if (!indexable.includes(u)) fail("sitemap.xml", `lists non-indexable ${u}`);
// TV display: hidden from search, every slide image present, and the images
// rendered from the copy and photos the site has now (otherwise: npm run tv).
const tvSlides = JSON.parse(await readFile(new URL("../src/tv-slides.json", import.meta.url), "utf8").catch(() => "null"));
if (!tvSlides) fail("/tv/", "src/tv-slides.json is missing: run npm run tv");
else {
  if (!/<meta name="robots" content="noindex/.test(pages["/tv/"] || "")) fail("/tv/", "missing or indexable");
  if (inMap.includes("/tv/")) fail("sitemap.xml", "lists /tv/");
  for (const s of tvSlides.slides) for (const f of [s.hd, s.uhd]) if (!fileSet.has(f)) fail("/tv/", `missing slide image ${f}`);
  const content = await import("../src/content.mjs");
  const { landingPages } = await import("../src/pages.mjs");
  const { renderTvSource } = await import("../src/template.mjs");
  const photos = JSON.parse(await readFile(new URL("../src/photos.json", import.meta.url), "utf8").catch(() => "{}"));
  const source = createHash("sha256").update(renderTvSource({ ...content, landingPages }, photos)).digest("hex").slice(0, 16);
  if (source !== tvSlides.source) fail("/tv/", "slide images are out of date with the site copy: run npm run tv and commit the result");
}

const robots = await readFile(join(dist, "robots.txt"), "utf8");
if (/Disallow:\s*\/\s*$/m.test(robots)) fail("robots.txt", "blocks the whole site");

// Inquiry handler
const env = { INQUIRY_DRY_RUN: "1" };
const log = console.log;
console.log = () => {};
const send = (body, extra = {}) => handleInquiry({ method: "POST", body, ip: extra.ip || "198.51.100.1", json: true, env, ...extra });
const ok = await send({ name: "Test", email: "test@example.com", message: "Hello", elapsed: 5000 });
const dup = await send({ name: "Test", email: "test@example.com", message: "Hello", elapsed: 5000 });
const bad = await send({ name: "", email: "nope", elapsed: 5000 }, { ip: "198.51.100.2" });
const bot = await send({ name: "x", email: "x@example.com", website: "spam" }, { ip: "198.51.100.3" });
const get = await handleInquiry({ method: "GET", body: {}, env });
const noJs = await handleInquiry({ method: "POST", body: { name: "A", email: "a@example.com", message: "no js" }, ip: "198.51.100.4", json: false, env });
const noJsFr = await handleInquiry({ method: "POST", body: { name: "B", email: "b2@example.com", message: "sans js", lang: "fr" }, ip: "198.51.100.6", json: false, env });
let limited;
for (let i = 0; i < 7; i++) limited = await send({ name: "R", email: `r${i}@example.com`, elapsed: 5000 }, { ip: "198.51.100.9" });
const unconfigured = await handleInquiry({ method: "POST", body: { name: "A", email: "b@example.com", elapsed: 5000 }, ip: "198.51.100.5", env: {} });
const unconfiguredRetry = await handleInquiry({ method: "POST", body: { name: "A", email: "b@example.com", elapsed: 5000 }, ip: "198.51.100.5", env: {} });
// Google Sheet (Apps Script) path, with a stand-in for the script.
const sheetEnv = { SHEETS_WEBHOOK_URL: "https://script.example/exec", SHEETS_SECRET: "s3cret" };
const sent = [];
const fakeScript = (answer) => async (url, opts) => {
  sent.push({ url, body: JSON.parse(opts.body) });
  return new Response(JSON.stringify(answer), { status: 200, headers: { "Content-Type": "application/json" } });
};
const sheetBody = { name: "S", email: "s@example.com", space: "Fitzroy Room", dateUndecided: "yes", message: "Sheet", source: "Referral", referredBy: "Pat Client", elapsed: 5000 };
const sheetOk = await handleInquiry({ method: "POST", body: sheetBody, ip: "198.51.100.10", env: sheetEnv, fetchImpl: fakeScript({ ok: true }) });
const sheetNo = await handleInquiry({ method: "POST", body: { ...sheetBody, email: "s2@example.com" }, ip: "198.51.100.11", env: sheetEnv, fetchImpl: fakeScript({ ok: false }) });
const sheetRetry = await handleInquiry({ method: "POST", body: { ...sheetBody, email: "s2@example.com" }, ip: "198.51.100.11", env: sheetEnv, fetchImpl: fakeScript({ ok: true }) });
const crmEnv = { ...sheetEnv, CRM_WEBHOOK_URL: "https://crm.example/webhooks/website-inquiries", CRM_WEBHOOK_SECRET: "test-secret" };
const crmRequests = [];
const crmFailure = await send({ ...sheetBody, email: "crm@example.com", guests: "25", lang: "fr", utm_source: "newsletter" }, {
  ip: "198.51.100.12",
  env: crmEnv,
  fetchImpl: async (url, opts) => {
    crmRequests.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    return Response.json({ ok: url === sheetEnv.SHEETS_WEBHOOK_URL }, { status: url === sheetEnv.SHEETS_WEBHOOK_URL ? 200 : 503 });
  },
});
const invalidEvent = await send({ ...sheetBody, email: "event@example.com", eventDate: "2027-02-29", guests: "10001" }, { ip: "198.51.100.13" });
console.log = log;
const row = sent[0]?.body || {};
const webhook = crmRequests[1];
const expect = (name, cond) => { if (!cond) fail("api/inquiry", name); };
expect("sheet: accepted when script answers ok", sheetOk.status === 200 && sheetOk.json.ok);
expect("sheet: payload matches the script's fields", row.room === "Fitzroy Room" && row.dateFlexible === true && row.eventDate === "" && row.secret === "s3cret" && !("website" in row));
expect("sheet: referral source and referrer are sent", row.source === "Referral" && row.referredBy === "Pat Client");
expect("sheet: script answering ok:false fails the inquiry", sheetNo.status === 502 && !sheetNo.json.ok);
expect("sheet: visitor can retry after a failure", sheetRetry.status === 200 && sheetRetry.json.ok && sent.length === 3);
expect("CRM outage preserves accepted inquiry", crmFailure.status === 200 && crmFailure.json.ok);
expect("CRM sent after Sheets with its own bearer secret", crmRequests[0]?.url === sheetEnv.SHEETS_WEBHOOK_URL && webhook?.url === crmEnv.CRM_WEBHOOK_URL && webhook.headers.Authorization === "Bearer test-secret");
expect("CRM payload uses normalized fields", webhook?.body.language === "fr" && webhook.body.eventDate === null && webhook.body.dateUndecided === true && webhook.body.guestCount === 25 && webhook.body.utmSource === "newsletter" && typeof webhook.body.submissionId === "string" && !("secret" in webhook.body));
expect("invalid calendar date and guest count are rejected", invalidEvent.status === 422 && invalidEvent.json.fields.eventDate && invalidEvent.json.fields.guests);
expect("sheet: unknown sources are dropped", (await handleInquiry({ method: "POST", body: { ...sheetBody, email: "s3@example.com", source: "Billboard" }, ip: "198.51.100.12", env: sheetEnv, fetchImpl: fakeScript({ ok: true }) })).status === 200 && sent.at(-1).body.source === "" && sent.at(-1).body.referredBy === "");
expect("sheet: referrer ignored unless source is Referral", (await handleInquiry({ method: "POST", body: { ...sheetBody, email: "s4@example.com", source: "Google" }, ip: "198.51.100.13", env: sheetEnv, fetchImpl: fakeScript({ ok: true }) })).status === 200 && sent.at(-1).body.source === "Google" && sent.at(-1).body.referredBy === "");
expect("valid inquiry accepted", ok.status === 200 && ok.json.ok);
expect("duplicate accepted once", dup.status === 200 && dup.json.ok);
expect("invalid fields rejected with 422", bad.status === 422 && bad.json.fields.name && bad.json.fields.email);
expect("honeypot silently accepted", bot.status === 200);
expect("GET rejected", get.status === 405);
expect("no-JS post redirects to /inquiry-received/", noJs.status === 303 && noJs.headers.Location === "/inquiry-received/");
expect("rate limit after 5 in 10 minutes", limited.status === 429);
expect("French no-JS post redirects to /fr/demande-recue/", noJsFr.status === 303 && noJsFr.headers.Location === "/fr/demande-recue/");
expect("missing email settings fail safely", unconfigured.status === 500 && !unconfigured.json.ok);
expect("retry after a settings failure is not treated as a duplicate", unconfiguredRetry.status === 500 && !unconfiguredRetry.json.ok);

for (const w of warn) console.log("warn  " + w);
for (const p of problems) console.log("FAIL  " + p);
console.log(`\nChecked ${htmlFiles.length} pages (${indexable.length} indexable), sitemap, robots.txt and the inquiry handler: ${problems.length ? problems.length + " problem(s)" : "all good"}.`);
process.exit(problems.length ? 1 : 0);
