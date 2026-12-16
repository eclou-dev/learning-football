#!/usr/bin/env node
// Holt aktuelle Schlagzeilen (Google-News-RSS) und schreibt news.json neben die App.
// Läuft täglich per GitHub Action (.github/workflows/news.yml); keine Abhängigkeiten nötig.
// Aufruf: node tools/fetch-news.mjs [--from-file feed.xml]   (--from-file nur zum Testen des Parsers)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'news.json');
const MAX = 30;

const FEEDS = {
  koeln: ['"1. FC Köln"'],
  bvb: ['"Borussia Dortmund"'],
  allgemein: ['Bundesliga', 'DFB Nationalmannschaft'],
};
const feedUrl = q =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:7d')}&hl=de&gl=DE&ceid=DE:de`;

const decode = s => s
  .replace(/^<!\[CDATA\[|\]\]>$/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')
  .trim();
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
};

export function parseRss(xml) {
  const items = [];
  for (const [, it] of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    let title = tag(it, 'title');
    const source = tag(it, 'source');
    // Google News hängt „ - Quelle“ an den Titel an
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = tag(it, 'link');
    const pub = tag(it, 'pubDate');
    const date = pub ? new Date(pub).toISOString() : null;
    if (title && /^https?:\/\//.test(link)) items.push({ title, link, source, date });
  }
  return items;
}

// Frauenfußball ist bewusst nicht Teil der App – solche Meldungen werden ausgefiltert
const EXCLUDE = /frauen|\bdfb-frauen\b|women|juniorinnen|spielerinnen/i;

const relevant = items => items.filter(n => !EXCLUDE.test(n.title));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAUSE_MS = 4000; // Abstand zwischen Abfragen, sonst antwortet Google News mit HTTP 429

// Bei HTTP 429 oder 5xx bis zu 3-mal mit wachsender Wartezeit (15 s, 30 s, 60 s) erneut versuchen
async function fetchFeed(q) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(feedUrl(q), { headers: { 'User-Agent': 'Mozilla/5.0 (news-fetch)' } });
    if (res.ok) return relevant(parseRss(await res.text()));
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 3) throw new Error(`HTTP ${res.status}`);
    const wait = 15000 * 2 ** attempt;
    console.warn(`… ${q}: HTTP ${res.status}, neuer Versuch in ${wait / 1000} s`);
    await sleep(wait);
  }
}

function merge(lists) {
  const seen = new Set();
  return lists.flat()
    .filter(n => { const k = n.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, MAX);
}

async function main() {
  const fromFile = process.argv.indexOf('--from-file');
  if (fromFile > 0) {
    console.log(JSON.stringify(relevant(parseRss(readFileSync(process.argv[fromFile + 1], 'utf8'))).slice(0, 5), null, 2));
    return;
  }
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { items: {} };
  const items = {};
  let ok = 0, first = true;
  for (const [area, queries] of Object.entries(FEEDS)) {
    const lists = [];
    for (const q of queries) {
      if (!first) await sleep(PAUSE_MS);
      first = false;
      try { lists.push(await fetchFeed(q)); ok++; }
      catch (e) { console.warn(`⚠ ${area} (${q}): ${e.message}`); }
    }
    const merged = merge(lists);
    // Wenn ein Feed ausfällt, die alten Schlagzeilen behalten statt den Bereich zu leeren
    items[area] = merged.length ? merged : (prev.items?.[area] || []);
    console.log(`${area}: ${items[area].length} Schlagzeilen`);
  }
  if (!ok) { console.error('Kein Feed erreichbar – news.json bleibt unverändert.'); process.exit(1); }
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items }, null, 1) + '\n');
}

main();
