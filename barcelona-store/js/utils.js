/**
 * BARCELONA STORE — Modular UI & Formatting Utilities
 * Reusable DOM, security (XSS escaping), currency, toast, and nav helpers.
 */

/**
 * Safely escapes HTML special characters to prevent XSS attacks.
 * @param {string|number} value
 * @returns {string}
 */
function escapeHTML(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Formats a numeric price as Egyptian Pounds (e.g., EGP 3,899).
 * @param {number|string} amount
 * @returns {string}
 */
function formatEGP(amount) {
    const num = Number(amount) || 0;
    return 'EGP ' + num.toLocaleString('en-EG', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    });
}

/**
 * Converts a rating number (1-5) into star glyphs.
 * @param {number} rating
 * @returns {string}
 */
function renderStars(rating) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★'.repeat(filled) + '☆'.repeat(5 - filled);
}

/**
 * Returns the badge CSS modifier class for a product badge label.
 * @param {string} badge
 * @returns {string}
 */
function getBadgeClass(badge) {
    if (!badge) return '';
    return 'badge-' + badge.toLowerCase().replace(/\s+/g, '-');
}

/**
 * Displays a floating notification toast.
 * @param {string} message
 * @param {'info'|'success'|'error'} type
 */
function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(24px)';
        toast.style.transition = 'all 0.25s ease';
        setTimeout(() => toast.remove(), 260);
    }, 3400);
}

/**
 * Shows or hides a contextual alert box inside a page or form.
 * @param {HTMLElement|null} el
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function setAlert(el, message, type = 'info') {
    if (!el) return;
    if (!message) {
        el.className = 'alert';
        el.textContent = '';
        return;
    }
    el.className = `alert alert-${type} show`;
    el.textContent = message;
}

/**
 * Marks a form field valid/invalid and displays inline feedback text.
 * @param {string} inputId
 * @param {string} errorId
 * @param {string} message
 */
function setFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(errorId);
    if (input) {
        input.classList.toggle('is-invalid', Boolean(message));
        input.classList.toggle('is-valid', !message && input.value.trim() !== '');
    }
    if (err) {
        err.textContent = message || '';
    }
}

/**
 * Debounces rapid user events (such as live search input).
 * @param {Function} fn
 * @param {number} delay
 * @returns {Function}
 */
function debounce(fn, delay = 250) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

/**
 * Reads a URL query parameter safely.
 * @param {string} name
 * @returns {string}
 */
function getQueryParam(name) {
    return new URLSearchParams(window.location.search).get(name) || '';
}

/**
 * Shows a transparent banner when running in static preview mode (no PHP/MySQL).
 * @param {string} message
 */
function showPreviewModeBanner(message) {
    let banner = document.getElementById('modeBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'modeBanner';
        banner.className = 'mode-banner';
        const header = document.querySelector('.store-header');
        if (header && header.nextSibling) {
            header.parentNode.insertBefore(banner, header.nextSibling);
        } else {
            document.body.prepend(banner);
        }
    }
    banner.textContent = message;
    banner.classList.add('visible');
}

/**
 * Generates HTML markup for a reusable product card.
 * @param {Object} product
 * @returns {string}
 */
function buildProductCardHTML(product) {
    const detailUrl = `product.html?id=${encodeURIComponent(product.id)}`;
    const badgeHTML = product.badge
        ? `<span class="badge ${escapeHTML(getBadgeClass(product.badge))}">${escapeHTML(product.badge)}</span>`
        : '';
    const hoverImgHTML = product.hover_image
        ? `<img src="${escapeHTML(product.hover_image)}" alt="${escapeHTML(product.name)} alternate view" class="hover-img" loading="lazy">`
        : '';
    const oldPriceHTML = product.original_price && Number(product.original_price) > Number(product.price)
        ? `<span class="price-old">${formatEGP(product.original_price)}</span>`
        : '';
    const ratingText = product.avg_rating > 0 ? `★ ${Number(product.avg_rating).toFixed(1)}` : '★ New';

    return `
        <article class="product-card" data-product-id="${escapeHTML(product.id)}">
            <div class="product-media">
                <a href="${detailUrl}" aria-label="View ${escapeHTML(product.name)}">
                    <div class="product-badges">${badgeHTML}</div>
                    <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}" class="main-img" loading="lazy">
                    ${hoverImgHTML}
                </a>
                <div class="product-quick-action">
                    <button type="button" class="btn btn-gold btn-sm btn-block js-quick-add"
                            data-id="${escapeHTML(product.id)}"
                            data-name="${escapeHTML(product.name)}"
                            data-price="${escapeHTML(product.price)}"
                            data-image="${escapeHTML(product.image)}">
                        Quick Add (Size L)
                    </button>
                </div>
            </div>
            <div class="product-body">
                <span class="product-category">${escapeHTML(product.category || '')}</span>
                <a href="${detailUrl}" class="product-title">${escapeHTML(product.name)}</a>
                <div class="product-meta-row">
                    <span>${escapeHTML(product.player_name || 'Official Release')}</span>
                    <span class="product-rating">${ratingText}</span>
                </div>
                <div class="product-price-row">
                    <span class="price-current">${formatEGP(product.price)}</span>
                    ${oldPriceHTML}
                </div>
            </div>
        </article>
    `;
}

/**
 * Initializes header scroll styling, active nav highlight, and mobile drawer.
 */
function initLayoutChrome() {
    const header = document.querySelector('.store-header');
    if (header) {
        const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 24);
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    const toggle = document.querySelector('.nav-toggle');
    const drawer = document.getElementById('mobileNav');
    const closeBtn = drawer ? drawer.querySelector('.close-mobile-nav') : null;

    if (toggle && drawer) {
        toggle.addEventListener('click', () => {
            drawer.classList.add('open');
            toggle.setAttribute('aria-expanded', 'true');
        });
        const closeDrawer = () => {
            drawer.classList.remove('open');
            toggle.setAttribute('aria-expanded', 'false');
        };
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
        drawer.addEventListener('click', (e) => {
            if (e.target === drawer) closeDrawer();
        });
    }

    // Highlight current page link
    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.main-nav a, .mobile-nav-panel a').forEach((link) => {
        const href = link.getAttribute('href');
        if (href === currentFile || (currentFile === '' && href === 'index.html')) {
            link.classList.add('active');
        }
    });

    // Global delegated Quick Add handler
    document.addEventListener('click', (event) => {
        const btn = event.target.closest('.js-quick-add');
        if (!btn) return;
        event.preventDefault();
        if (typeof addItemToCart === 'function') {
            addItemToCart({
                product_id: Number(btn.dataset.id),
                name: btn.dataset.name,
                price: Number(btn.dataset.price),
                image: btn.dataset.image,
                size: 'L',
                quantity: 1
            });
        }
    });
}

document.addEventListener('DOMContentLoaded', initLayoutChrome);
