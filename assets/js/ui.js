/** Shared rendering helpers: escaping, prices, availability labels, cards. */

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export function productUrl(product) {
  return `product.html?id=${encodeURIComponent(String(product?.id ?? ''))}`;
}

const IMAGE_FOLDER = 'assets/img/';
const IMAGE_EXTENSIONS = ['webp', 'png', 'jpg', 'jpeg', 'svg'];
const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const HAS_EXTENSION = /\.(?:svg|png|jpe?g|webp|avif|gif|bmp)$/i;

/**
 * Turn a product image value into the list of URLs worth trying. Entries may
 * carry a full path (`assets/img/card.webp`), an absolute URL, or just a slug
 * (`"chase"`), which becomes `assets/img/chase.webp`, `.png`, … in turn.
 */
export function imageCandidates(image) {
  const value = String(image ?? '').trim();
  if (!value) return [];
  if (ABSOLUTE_URL.test(value)) return [value];
  if (HAS_EXTENSION.test(value)) return [value.includes('/') ? value : `${IMAGE_FOLDER}${value}`];
  const base = value.includes('/') ? value : `${IMAGE_FOLDER}${value}`;
  return IMAGE_EXTENSIONS.map((extension) => `${base}.${extension}`);
}

/** Inline SVG stand-in (initials on a tinted block) for missing artwork. */
export function placeholderImage(label) {
  const text = String(label ?? '').trim() || 'Image';
  const initials = text
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
  const hue = [...text].reduce((total, character) => (total * 31 + character.codePointAt(0)) % 360, 7);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">` +
    `<rect width="600" height="450" fill="hsl(${hue} 26% 20%)"/>` +
    `<text x="300" y="285" text-anchor="middle" font-family="system-ui,sans-serif" font-size="170" font-weight="600" fill="hsl(${hue} 30% 78%)">${escapeHtml(initials)}</text>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** `<img>` markup shared by the cards and the product page. */
export function productImage(product, options = {}) {
  const label = String(product?.imageAlt || product?.name || '').trim();
  const [source, ...fallbacks] = imageCandidates(product?.image);
  const attributes = [
    `src="${escapeHtml(source || placeholderImage(label))}"`,
    `alt="${escapeHtml(label)}"`,
    `width="${Number(options.width) || 600}"`,
    `height="${Number(options.height) || 450}"`,
    options.lazy === false ? 'decoding="async"' : 'loading="lazy" decoding="async"',
    `data-label="${escapeHtml(label)}"`,
    fallbacks.length ? `data-fallback="${escapeHtml(fallbacks.join('|'))}"` : '',
    options.className ? `class="${escapeHtml(options.className)}"` : ''
  ].filter(Boolean);
  return `<img ${attributes.join(' ')}>`;
}

/** Missing files fall back to the next extension, then to the placeholder. */
function handleImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || image.src.startsWith('data:')) return;
  const queue = String(image.dataset.fallback ?? '')
    .split('|')
    .filter(Boolean);
  if (queue.length) {
    image.dataset.fallback = queue.slice(1).join('|');
    image.src = queue[0];
    return;
  }
  image.src = placeholderImage(image.dataset.label || image.alt);
}

if (typeof window !== 'undefined') {
  // `error` does not bubble, so listen during the capture phase.
  window.addEventListener('error', handleImageError, true);
}

const AVAILABILITY_STYLES = {
  in_stock: { label: 'In stock', modifier: 'in' },
  low_stock: { label: 'Low stock', modifier: 'low' },
  out_of_stock: { label: 'Out of stock', modifier: 'out' },
  preorder: { label: 'Pre-order', modifier: 'pre' }
};

export function availabilityFor(product) {
  const raw = product?.availability;
  const source = typeof raw === 'string' ? { status: raw } : raw && typeof raw === 'object' ? raw : {};
  const status = String(source.status ?? '').trim().toLowerCase();
  const style = AVAILABILITY_STYLES[status] ?? { label: 'Availability on request', modifier: 'unknown' };
  return { label: String(source.label ?? '').trim() || style.label, modifier: style.modifier };
}

export function availabilityBadge(product) {
  const { label, modifier } = availabilityFor(product);
  return `<span class="availability availability--${modifier}">${escapeHtml(label)}</span>`;
}

export function formatPrice(price, site) {
  const amount = Number(price);
  if (!Number.isFinite(amount)) return 'Price on request';
  const locale = site?.locale || 'en-US';
  const currency = site?.currency || 'USD';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch (error) {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(value, locale = 'en-US') {
  const text = String(value ?? '').trim();
  // Treat plain YYYY-MM-DD values as local dates so they never shift a day.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00` : text);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  } catch (error) {
    return date.toISOString().slice(0, 10);
  }
}

export function productCard(product, site, options = {}) {
  const url = escapeHtml(productUrl(product));
  const name = escapeHtml(product.name || 'Untitled product');
  const category = product.category ? escapeHtml(product.category) : '';
  const description = escapeHtml(product.shortDescription || product.description || '');
  const showFeatured = options.showFeatured ?? product.featured === true;

  return `
    <article class="product-card">
      <a class="product-card__media" href="${url}" tabindex="-1" aria-hidden="true">
        ${productImage(product)}
      </a>
      <div class="product-card__body">
        ${showFeatured ? '<p class="product-card__flag"><span class="badge badge--featured">Featured</span></p>' : ''}
        ${category ? `<p class="product-card__category">${category}</p>` : ''}
        <h3 class="product-card__title"><a href="${url}">${name}</a></h3>
        <p class="product-card__description">${description}</p>
        <p class="product-card__meta">
          <span class="price">${escapeHtml(formatPrice(product.price, site))}</span>
          ${availabilityBadge(product)}
        </p>
        <a class="button button--block" href="${url}">View details</a>
      </div>
    </article>`;
}

export function renderProductGrid(container, products, site, options = {}) {
  if (!container) return;
  container.innerHTML = products.map((product) => productCard(product, site, options)).join('');
}

export function renderNotice(container, { title, message, actionHtml = '', variant = 'info' }) {
  if (!container) return;
  const role = variant === 'error' ? 'alert' : 'status';
  container.innerHTML = `
    <div class="notice notice--${variant}" role="${role}">
      ${title ? `<h2 class="notice__title">${escapeHtml(title)}</h2>` : ''}
      <p>${escapeHtml(message)}</p>
      ${actionHtml}
    </div>`;
}

export function renderLoadError(container, error) {
  const message = error instanceof Error ? error.message : String(error ?? 'Unknown error.');
  if (!container) return;
  container.innerHTML = `
    <div class="notice notice--error" role="alert">
      <h2 class="notice__title">Content could not be loaded</h2>
      <p>${escapeHtml(message)}</p>
      <p>This site reads all content from <code>data.ts</code> over HTTP, so it must be served from a local web server. Double-click <code>serve.cmd</code> in the project folder (or run <code>python -m http.server 8000</code> there) and open <code>http://localhost:8000/</code>.</p>
    </div>`;
}
