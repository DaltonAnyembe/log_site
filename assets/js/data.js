/**
 * Content layer. All editable content lives in one drop-in file: `data.ts`.
 *
 * Drop it next to index.html (or in the `data/` folder). It can be plain JSON,
 * plain JavaScript module source (`export default { … }`, `export const products
 * = […]`) or real TypeScript — annotated, with interfaces, enums or generics.
 * The file is fetched as text and, when it is not JSON, compiled in the browser
 * by the bundled TypeScript compiler (see ts-loader.js) and then executed, so
 * `export type`, `: BankLog[]` and friends keep working untouched.
 *
 * It holds products, prices, FAQs, reviews and, optionally, the `site` block
 * (branding, hero, contact, payments). Any exported array that is not `faqs` or
 * `reviews` becomes the catalogue, which is how `export const bankLogs: BankLog[]
 * = […]` is picked up; every entry is mapped onto the product fields the pages
 * render (name, price, image, description, specs, keywords).
 *
 * `data/site.json` is still read when `data.ts` has no `site` block, so the
 * branding, contact details and payment settings keep working either way.
 *
 * The parsed document is cached per page load so several modules can request it
 * without duplicate network calls.
 */

import { transpileTypeScript } from './ts-loader.js';

const cache = new Map();

/**
 * Site root resolved from this module's own URL (/assets/js/data.js), so the
 * data paths work from the root pages and from /tests/selftest.html alike.
 */
const SITE_ROOT = new URL('../../', import.meta.url);

/** Where `data.ts` is looked for, in order. */
const DATA_FILES = ['data.ts', 'data/data.ts'];

export async function loadJson(path) {
  const url = new URL(path, SITE_ROOT);
  const key = url.href;
  if (cache.has(key)) return cache.get(key);

  const request = (async () => {
    // no-store: always revalidate against the server so edits show up on reload
    // instead of a stale cached copy.
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
    }
    try {
      return await response.json();
    } catch (error) {
      throw new Error(`${path} is not valid JSON: ${error.message}`);
    }
  })();

  cache.set(key, request);
  try {
    return await request;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

/**
 * `data.ts` is fetched as text — the browser never executes a `.ts` file — so it
 * is parsed as JSON when it looks like JSON, and otherwise compiled from
 * TypeScript (or plain JavaScript) module source and imported as an ES module.
 */
async function parseContent(text, path) {
  const source = String(text).replace(/^\uFEFF/, '');
  if (!source.trim()) throw new Error(`${path} is empty.`);

  if (/^\s*[[{]/.test(source)) {
    try {
      return JSON.parse(source);
    } catch (error) {
      throw new Error(`${path} is not valid JSON: ${error.message}`);
    }
  }

  const compiled = await transpileTypeScript(source, path);
  const url = URL.createObjectURL(new Blob([compiled], { type: 'text/javascript' }));
  try {
    return await import(url);
  } catch (error) {
    throw new Error(`${path} compiled but failed while running: ${error.message}`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/* Field aliases: any entry shape is mapped onto the product fields pages render. */
const NAME_FIELDS = ['name', 'title', 'bankName', 'product', 'label'];
const ID_FIELDS = ['id', 'slug', 'reference'];
const CATEGORY_FIELDS = ['category', 'country', 'group', 'type', 'region'];
const PRICE_FIELDS = ['price', 'amount', 'cost', 'usd'];
const IMAGE_FIELDS = ['image', 'imageUrl', 'photo', 'picture', 'thumbnail', 'img'];
const SUMMARY_FIELDS = ['shortDescription', 'summary', 'tagline', 'subtitle'];
const DESCRIPTION_FIELDS = ['description', 'details', 'notes', 'body'];
const KEYWORD_FIELDS = ['keywords', 'tags', 'includes'];
const SPEC_FIELDS = ['specs', 'specifications', 'attributes'];

function firstValue(source, fields) {
  for (const field of fields) {
    const value = source[field];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function toText(value) {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(', ');
  if (isRecord(value)) return Object.values(value).map(toText).filter(Boolean).join(' · ');
  return String(value ?? '').trim();
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const amount = Number.parseFloat(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) ? amount : undefined;
}

function toMoney(value) {
  const amount = toNumber(value);
  if (amount === undefined) return toText(value);
  return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toList(value) {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split(/[,;]\s*/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function toSpecs(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (isRecord(entry)) {
          const label = toText(entry.label ?? entry.name ?? entry.key);
          return label ? { label, value: toText(entry.value ?? entry.text ?? '') } : null;
        }
        if (Array.isArray(entry) && entry.length === 2) {
          return { label: toText(entry[0]), value: toText(entry[1]) };
        }
        return null;
      })
      .filter(Boolean);
  }
  if (isRecord(value)) {
    return Object.entries(value).map(([label, entry]) => ({ label, value: toText(entry) }));
  }
  return [];
}

/**
 * Map one catalogue entry (a `BankLog`, a product, anything else) onto the fields
 * the cards and the product page read. Source fields are never dropped.
 */
function toProduct(entry, index) {
  if (!isRecord(entry)) return null;

  const name = toText(firstValue(entry, NAME_FIELDS)) || `Item ${index + 1}`;
  const id = toText(firstValue(entry, ID_FIELDS)) || String(index + 1);
  const country = toText(entry.country);
  const balance = entry.balance;
  const includes = toList(entry.includes);
  const keywords = toList(firstValue(entry, KEYWORD_FIELDS));
  const specs = toSpecs(firstValue(entry, SPEC_FIELDS));
  const price = toNumber(firstValue(entry, PRICE_FIELDS));

  const facts = [];
  if (balance !== undefined && balance !== '') facts.push(`Balance ${toMoney(balance)}`);
  if (includes.length) {
    const shown = includes.slice(0, 3).join(', ');
    const rest = includes.length > 3 ? ` +${includes.length - 3} more` : '';
    facts.push(`Includes ${shown}${rest}`);
  }

  const generatedSpecs = [];
  if (entry.bankName) generatedSpecs.push({ label: 'Bank', value: toText(entry.bankName) });
  if (country) generatedSpecs.push({ label: 'Country', value: country });
  if (balance !== undefined && balance !== '') generatedSpecs.push({ label: 'Balance', value: toMoney(balance) });
  if (includes.length) generatedSpecs.push({ label: 'Includes', value: includes.join(', ') });

  const product = {
    ...entry,
    id,
    name,
    category: toText(firstValue(entry, CATEGORY_FIELDS)) || 'Catalogue',
    sku: toText(entry.sku) || `REF-${id}`,
    image: toText(firstValue(entry, IMAGE_FIELDS)),
    imageAlt: toText(entry.imageAlt) || name,
    shortDescription: toText(firstValue(entry, SUMMARY_FIELDS)) || facts.join(' · ') || name,
    description:
      toText(firstValue(entry, DESCRIPTION_FIELDS)) ||
      [`${name}${country ? ` (${country})` : ''}.`, facts.length ? `${facts.join('. ')}.` : ''].filter(Boolean).join(' '),
    keywords: keywords.length ? keywords : includes,
    specs: specs.length ? specs : generatedSpecs,
    availability: entry.availability ?? { status: 'in_stock' }
  };

  if (price !== undefined) product.price = price;
  return product;
}

/**
 * Fold a JSON document or a module namespace into the four sections the pages
 * consume: `site`, `products`, `faqs`, `reviews` (plus the reviews notice).
 */
function normalizeContent(value) {
  const named = isRecord(value) ? value : {};
  const defaultExport = isRecord(named.default) ? named.default : null;
  const document = { ...named, ...(defaultExport ?? {}) };
  delete document.default;

  let products = Array.isArray(document.products) ? document.products : null;
  if (!products && Array.isArray(value)) products = value;
  if (!products && Array.isArray(named.default)) products = named.default;
  if (!products) {
    // e.g. `export const bankLogs: BankLog[] = […]` — the first exported array of
    // objects that is not the FAQ or review list becomes the catalogue.
    const reserved = ['faqs', 'reviews', 'site', 'notice'];
    const candidate = Object.entries(document).find(
      ([key, entry]) => !reserved.includes(key) && Array.isArray(entry) && entry.some(isRecord)
    );
    if (candidate) products = candidate[1];
  }

  return {
    site: isRecord(document.site) ? document.site : null,
    products: (products ?? []).map(toProduct).filter(Boolean),
    faqs: Array.isArray(document.faqs) ? document.faqs : [],
    reviews: Array.isArray(document.reviews) ? document.reviews : [],
    notice: typeof document.notice === 'string' ? document.notice : ''
  };
}

let contentPromise = null;

/**
 * The parsed `data.ts` document, or null while the file is not there yet — the
 * pages then render their "nothing here yet" notices instead of failing.
 */
async function loadContent() {
  if (!contentPromise) {
    contentPromise = (async () => {
      for (const path of DATA_FILES) {
        const response = await fetch(new URL(path, SITE_ROOT), { cache: 'no-store' });
        if (response.ok) return normalizeContent(await parseContent(await response.text(), path));
        if (response.status !== 404) {
          throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
        }
      }
      return null;
    })();
    // Forget the cached promise after a failure so a corrected file loads on reload.
    contentPromise.catch(() => {
      contentPromise = null;
    });
  }
  return contentPromise;
}

export async function loadSite() {
  const content = await loadContent();
  const site = content ? content.site : null;
  if (site && typeof site === 'object') return { ...FALLBACK_SITE, ...site };

  const fallback = await loadJson('data/site.json');
  if (!fallback || typeof fallback.site !== 'object' || fallback.site === null) {
    throw new Error('data.ts needs a "site" object (or keep data/site.json).');
  }
  return { ...FALLBACK_SITE, ...fallback.site };
}

export async function loadProducts() {
  const content = await loadContent();
  return content ? content.products : [];
}

export async function loadFaqs() {
  const content = await loadContent();
  return content ? content.faqs : [];
}

export async function loadReviews() {
  const content = await loadContent();
  return {
    reviews: content ? content.reviews : [],
    notice: content ? content.notice : ''
  };
}

export const FALLBACK_SITE = {
  name: 'Sample Supply Co.',
  currency: 'USD',
  locale: 'en-US',
  // Keep in sync with `productsPerPage` in data/site.json (15 products per page).
  productsPerPage: 15,
  featuredLimit: 6
};
