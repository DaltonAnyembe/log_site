# Data-driven product catalogue (static, dependency-free)

A small storefront built with plain HTML, CSS and ES modules. There is no build step, no framework,
no database and no server-side code — every page reads its content from a single `data.ts` file.

Checkout is a client-side hand-off to a crypto wallet: `product.html` has a **Buy now** button that
opens a dialog with a Bitcoin (BIP21) and/or USDT (EIP-681) payment request, the receiving address,
a copy button and an order reference. Payments are confirmed manually — see
[Crypto checkout](#crypto-checkout).

## Run it

Because the site loads its content with `fetch` from `data.ts` and uses ES modules, it has to be
served over HTTP — opening `index.html` straight from disk (`file://`) leaves every page stuck on
"Loading…" because browsers block both in that mode.

On Windows, double-click `serve.cmd` in this folder. It starts the server, opens the browser and can
be re-run safely (it reuses a server that is already listening). To use a different port:
`serve.cmd 8080`.

From a terminal instead:

```powershell
cd path\to\logs
python -m http.server 8000
```

Then open <http://localhost:8000/>.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Hero, featured products (`site.featuredLimit`), quick links |
| `products.html` | Full catalogue, search (`?q=`) and pagination (`?page=`) |
| `product.html` | Single product from `?id=`, with specs, availability and the crypto **Buy now** checkout |
| `faq.html` | FAQs grouped by category from `data.ts` |
| `reviews.html` | Review summary, star ratings and sample-review notice |
| `contact.html` | Client-side validated contact form and store details |
| `tests/selftest.html` | In-browser test suite for search, pagination, validation, data and the payment helpers |

The header is one slim row: the brand mark (which links home) plus Products, FAQ, Reviews and
Contact. A Home link is added automatically on every page except the homepage, where it would
just point at the page you are on. Product search sits in the homepage hero and on the
catalogue page, so the header keeps its full width for navigation.

## Content

All editable content lives in a single drop-in file, `data.ts`. Put it next to `index.html` (or in
`data/`); it is fetched on every page load, parsed once and cached. It can be plain JSON, a
JavaScript module (`export default { … }` or named exports such as `export const products = […]`),
or **real TypeScript** — annotations, `export type` / `interface`, generics, enums. TypeScript is
compiled in the browser by the bundled compiler (`assets/vendor/typescript.js`, loaded on demand
and cached by the browser), then executed, so the file never has to be renamed or converted.

```json
{
  "site": { … },        // optional: branding, hero, contact and "payments" (see below)
  "products": [ … ],    // catalogue and prices; "id" is what product.html?id= matches
  "faqs": [ … ],
  "reviews": [ … ]      // plus an optional "notice" string for sample reviews
}
```

- product — `id` (unique), `name`, `category`, `sku`, `price`, `availability.status` (one of
  `in_stock`, `low_stock`, `out_of_stock`, `preorder`), `image`, `imageAlt`, `shortDescription`,
  `description`, `keywords`, `specs`; `featured: true` also puts it on the homepage, up to
  `featuredLimit` items.
- faq — `question`, `answer` and an optional `category` (used for grouping).
- review — `author`, `rating` (1–5), `title`, `body`, `date` (`YYYY-MM-DD`) and optional
  `location` and `product`. The headline score is the mean of every `rating`; entries with
  `"sample": true` are labelled as placeholders and switch on `notice`.

Missing keys are simply empty, so every page renders its "nothing here yet" notice until the file
is there. `data/site.json` is kept as the fallback for branding, contact details and the
`payments` block: it is used whenever `data.ts` has no `"site"` block, so the crypto checkout
keeps working either way.

Product pictures go in `assets/img/` and each product points at one:
`"image": "assets/img/my-product.webp"` (root-relative, so no `../`). A bare slug such as
`"image": "chase"` is also fine: the renderer tries `assets/img/chase.webp`, `.png`, `.jpg`,
`.jpeg`, `.svg` in turn, and if none exists it draws a generated placeholder with the product's
initials instead of a broken image. `favicon.svg` and `cash-app.svg` are still used by the pages
and the payment footer.

Named exports are folded into the same four sections: `products`, `faqs`, `reviews` and `site` are
read by name, and if there is no `products` export the first exported array of objects becomes the
catalogue. That is how `export const bankLogs: BankLog[] = […]` is picked up, and each entry is
mapped onto the product fields — `bankName` → name, `country` → category, `price` → price,
`balance`/`includes` → description, specs and keywords — so nothing from the file is lost.
Only `.ts` syntax is compiled, not type-checked (the compiler's standard library is not bundled),
and relative `import` statements inside `data.ts` cannot be resolved from the compiled module —
keep the file self-contained or use full URLs.

## Crypto checkout

`product.html` renders a **Buy now** button whenever the product is in stock and at least one
payment method in `site.payments` is payable. The button opens a native `<dialog>` with:

- one radio option per payable method (the first one is preselected);
- the amount due in that currency, the receiving address with a copy button, and an
  "Open in wallet" deep link;
- a short network note (send only BTC on the Bitcoin network / only USDT ERC-20 on Ethereum);
- an order reference such as `SSC-261126-8F3K` (`SSC` + UTC date + four random base-32 characters);
- an **I've sent the payment** button that swaps in a confirmation panel with a `mailto:` link
  pre-filled with the product, method, amount, address and an empty `Transaction hash:` slot.

Wallets are addressed with standard URIs, so a phone or extension wallet can pre-fill the transfer:

```
bitcoin:bc1qv8epx678qzs5e7nr4ftjtypm9vg3zhtwrckjpf?amount=0.00068421
ethereum:0xdAC17F958D2ee523a2206206994597C13D831ec7@1/transfer?address=0x7E2474834091A0Aa7aCc02a92468BE41A0c5722b&uint256=65000000
```

### Configure it in the `site.payments` block

`data.ts` can carry the whole `"site"` object; `data/site.json` is the fallback that ships with the
site, so editing either place works (the `site` block in `data.ts` wins when it is present).

```json
"payments": {
  "referencePrefix": "SSC",
  "methods": {
    "btc": {
      "kind": "btc",
      "label": "Bitcoin",
      "ticker": "BTC",
      "network": "Bitcoin network",
      "address": "bc1qv8epx678qzs5e7nr4ftjtypm9vg3zhtwrckjpf",
      "rateUsd": 95000,
      "decimals": 8,
      "explorer": "https://mempool.space/address/"
    },
    "usdt": {
      "kind": "erc20",
      "label": "Tether USDT",
      "ticker": "USDT",
      "network": "Ethereum (ERC-20)",
      "address": "0x7E2474834091A0Aa7aCc02a92468BE41A0c5722b",
      "contract": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
      "chainId": 1,
      "rateUsd": 1,
      "decimals": 6,
      "explorer": "https://etherscan.io/address/"
    }
  }
}
```

- `rateUsd` is **the only price source** — there is no rate API. It is how many USD one whole
  coin is worth, so a $65 order at `rateUsd: 95000` asks for `0.00068421 BTC`. Update it whenever
  you want a new quote; a stale rate means the customer over- or underpays. The shipped `95000` is a
  placeholder, not a live ticker.
- `kind` is `btc` or `erc20`. `btc` needs a valid mainnet bech32 address (checksum included);
  `erc20` needs a checksummed-looking `0x…` address, the token `contract` and the EVM `chainId`.
  A method with a missing/invalid address is skipped silently, so remove the key or fix the value.
- `decimals` is the currency's minor-unit precision (8 for BTC, 6 for USDT) and controls both the
  displayed amount and the `uint256` value in the EIP-681 link.
- `explorer` is the base URL used by the "Check address" link; point it at the testnet explorer
  (and swap the addresses) if you want to rehearse with test funds. Bitcoin validation only accepts
  mainnet `bc1…` addresses.
- Orders are quoted in USD from `product.price` and rounded to the method's precision (never below
  one minor unit). Card payments, Lightning and other tokens are not implemented.

### Matching payments (no server)

Nothing is verified on-chain and no database is written. Each checkout shows a fresh reference, and
the confirmation `mailto:` is the hand-off: the customer sends it from the contact address with the
transaction hash pasted in. To fulfil an order:

1. Watch the receiving address in the explorer (or a wallet notification); mempool.space and
   Etherscan both show incoming transfers.
2. Compare the amount and the time with the reference the customer quoted, and confirm the payment
   is confirmed/final (one or more blocks; more for large BTC amounts).
3. Only then release the product. If a transaction hash is supplied, look it up directly — it is
   unambiguous, the reference alone is not, because on-chain transfers carry no memo.

## Structure

```
assets/css/styles.css     single stylesheet, CSS custom properties, mobile-first
assets/js/core.js         normalize/search/filter/paginate/clampPage/pageNumbers
assets/js/validate.js     email + contact-form validation rules
assets/js/data.js         loader + cache for data.ts (and the data/site.json fallback)
assets/js/ts-loader.js    runtime TypeScript compilation (loads the vendored compiler once)
assets/vendor/typescript.js  TypeScript 5.7.3 compiler (Apache-2.0, see the LICENSE file next to it)
assets/js/payments.js     payment config, address checks, quotes, BIP21/EIP-681 links, references
assets/js/checkout.js     checkout dialog markup, copying, method switching, mailto hand-off
assets/js/ui.js           shared card/notice/price/availability renderers
assets/js/nav.js          header nav toggle, active link, site details, current year
assets/js/{home,products,product,faq,reviews,contact}.js   one module per page
assets/js/serve-notice.js file:// guard that explains how to start the local server
serve.cmd                 Windows launcher for `python -m http.server`
data.ts                   all editable content: site, products + prices, faqs, reviews
data/site.json            fallback site block (branding, contact, payments)
tests/selftest.html|.js   in-browser tests
```

## Self-test

Serve the site and open <http://localhost:8000/tests/selftest.html>. The page prints one row per
check, writes `data-test-status="pass"` (or `"fail"`) on `<body>` and a summary such as
"59 passed, 0 failed." It also HEAD-checks product images that name an explicit file. The payment
checks cover address validation (including the bech32 checksum), quoting, both wallet URI builders,
the order reference and the generated checkout markup.

## Notes and limitations

- The contact form validates in the browser only; nothing is emailed or stored. Wire the submit
  handler in `assets/js/contact.js` to your own endpoint to make it live.
- Search is client-side over name, category, SKU, descriptions and keywords: every whitespace-separated
  token must appear, accents and case are ignored.
- Pagination sizes come from the `site` block; out-of-range `?page=` values clamp to the last page.
- `data.ts` is compiled on the fly: the compiler is fetched the first time it is needed (~9 MB, cached
  by the browser afterwards), so the first page load is slower than the rest. Compile errors are shown
  in place with file, line and the TypeScript error code. When no product is flagged `featured: true`,
  the homepage shows the first `featuredLimit` entries instead of an empty section.
- Prices are formatted with `Intl.NumberFormat` using `site.currency`.
- Crypto checkout is a static hand-off, not a payment processor: the browser quotes the price from
  `payments.methods.*.rateUsd` (no live feed), builds a wallet URI and shows a reference. Nothing is
  stored, no order is created, and payments are matched by hand — see
  [Matching payments](#matching-payments-no-server). Shipping, fees, taxes and refunds are out of
  scope, and an outgoing transaction can never be reversed, so confirm every payment before
  delivering.
