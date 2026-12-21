/**
 * BARCELONA STORE — Product Detail Page Controller
 * Supports BOTH dynamic product.html?id=X AND preserved static product1..8.html!
 */

let activeProduct = null;
let selectedSize = 'L';

/**
 * Loads dynamic product details from MySQL API (or JSON fallback).
 */
async function initProductDetailPage() {
    const dynamicRoot = document.getElementById('dynamicProductRoot');
    const staticIdAttr = document.body.dataset.productId;

    if (dynamicRoot) {
        const id = Number(getQueryParam('id') || staticIdAttr || 1);
        try {
            const { products } = await BarcaAPI.getProducts({});
            const product = products.find((p) => Number(p.id) === id) || products[0];
            if (!product) {
                dynamicRoot.innerHTML = `<div class="empty-state"><h3>Product not found</h3><a href="shirts.html" class="btn btn-gold">Back to Shirts</a></div>`;
                return;
            }
            activeProduct = product;
            document.title = `${product.name} — Barcelona Store`;
            const bc = document.getElementById('breadcrumbProduct');
            if (bc) bc.textContent = product.name;
            renderDynamicProduct(dynamicRoot, product);
            loadProductReviews(product.id);
            renderRelatedProducts(products.filter((p) => Number(p.id) !== Number(product.id)).slice(0, 4));
        } catch (err) {
            dynamicRoot.innerHTML = `<div class="alert alert-error show">${escapeHTML(err.message)}</div>`;
        }
        return;
    }

    // Preserved static product1.html .. product8.html binding
    const addBtn = document.querySelector('.js-add-to-cart');
    if (addBtn) {
        bindStaticProductPage(addBtn);
    }
}

function renderDynamicProduct(root, product) {
    const sizes = Array.isArray(product.sizes) && product.sizes.length ? product.sizes : ['S', 'M', 'L', 'XL'];
    selectedSize = sizes.includes('L') ? 'L' : sizes[0];
    const gallery = [product.image, product.hover_image].filter(Boolean);
    const oldPriceHTML = product.original_price && product.original_price > product.price
        ? `<span class="price-old" style="font-size:1.15rem;">${formatEGP(product.original_price)}</span>`
        : '';
    const stockColor = product.stock > 10 ? 'var(--success)' : 'var(--warning)';

    root.innerHTML = `
        <div class="detail-gallery">
            <div class="detail-main-img">
                <img id="mainProductImg" src="${escapeHTML(gallery[0])}" alt="${escapeHTML(product.name)}">
            </div>
            ${gallery.length > 1 ? `
                <div class="detail-thumbs">
                    ${gallery.map((img, i) => `
                        <button type="button" class="detail-thumb ${i === 0 ? 'active' : ''}" data-img="${escapeHTML(img)}" aria-label="View image ${i + 1}">
                            <img src="${escapeHTML(img)}" alt="${escapeHTML(product.name)} thumbnail ${i + 1}">
                        </button>
                    `).join('')}
                </div>
            ` : ''}
        </div>

        <div class="detail-info">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <span class="product-category">${escapeHTML(product.category)}</span>
                ${product.badge ? `<span class="badge ${escapeHTML(getBadgeClass(product.badge))}">${escapeHTML(product.badge)}</span>` : ''}
            </div>
            <h1>${escapeHTML(product.name)}</h1>
            <div style="display:flex;align-items:center;gap:14px;color:var(--text-secondary);font-size:0.88rem;">
                <span class="product-rating">${renderStars(product.avg_rating || 5)} (${escapeHTML(product.review_count || 0)} review${product.review_count === 1 ? '' : 's'})</span>
                <span>SKU: <code>${escapeHTML(product.sku)}</code></span>
            </div>

            <div class="detail-price-box">
                <span class="price-current">${formatEGP(product.price)}</span>
                ${oldPriceHTML}
            </div>

            <p style="color:var(--text-secondary);margin-bottom:18px;">${escapeHTML(product.description)}</p>
            <p style="font-size:0.86rem;color:${stockColor};font-weight:600;margin-bottom:20px;">
                ● ${product.stock > 0 ? `${escapeHTML(product.stock)} units in stock — Ready to ship in Egypt` : 'Currently out of stock'}
            </p>

            <div class="form-group">
                <span class="form-label">Select Size</span>
                <div class="size-picker" id="sizePicker" role="group" aria-label="Choose jersey size">
                    ${sizes.map((s) => `<button type="button" class="size-btn ${s === selectedSize ? 'active' : ''}" data-size="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join('')}
                </div>
            </div>

            <div class="form-group">
                <label class="form-label" for="productQty">Quantity</label>
                <div class="qty-control">
                    <button type="button" id="qtyMinus" aria-label="Decrease quantity">−</button>
                    <input type="number" id="productQty" value="1" min="1" max="${Math.min(20, product.stock || 20)}">
                    <button type="button" id="qtyPlus" aria-label="Increase quantity">+</button>
                </div>
            </div>

            <div class="detail-actions">
                <button type="button" class="btn btn-gold btn-lg" id="addToCartBtn" ${product.stock <= 0 ? 'disabled' : ''}>
                    Add to Cart
                </button>
                <a href="cart.html" class="btn btn-outline btn-lg">View Cart</a>
            </div>

            <table class="spec-table" aria-label="Size Guide">
                <thead><tr><th>Size</th><th>Chest</th><th>Length</th><th>Fit</th></tr></thead>
                <tbody>
                    <tr><td>S</td><td>88–96 cm</td><td>68 cm</td><td>Athletic</td></tr>
                    <tr><td>M</td><td>96–104 cm</td><td>71 cm</td><td>Athletic</td></tr>
                    <tr><td>L</td><td>104–112 cm</td><td>74 cm</td><td>Regular</td></tr>
                    <tr><td>XL</td><td>112–120 cm</td><td>77 cm</td><td>Relaxed</td></tr>
                    <tr><td>XXL</td><td>120–128 cm</td><td>80 cm</td><td>Relaxed</td></tr>
                </tbody>
            </table>
        </div>
    `;

    // Gallery switching
    root.querySelectorAll('.detail-thumb').forEach((thumb) => {
        thumb.addEventListener('click', () => {
            document.getElementById('mainProductImg').src = thumb.dataset.img;
            root.querySelectorAll('.detail-thumb').forEach((t) => t.classList.remove('active'));
            thumb.classList.add('active');
        });
    });

    // Size picker
    root.querySelectorAll('.size-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedSize = btn.dataset.size;
            root.querySelectorAll('.size-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    // Quantity controls
    const qtyInput = document.getElementById('productQty');
    document.getElementById('qtyMinus')?.addEventListener('click', () => {
        qtyInput.value = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1);
    });
    document.getElementById('qtyPlus')?.addEventListener('click', () => {
        qtyInput.value = Math.min(20, (parseInt(qtyInput.value, 10) || 1) + 1);
    });

    // Add to cart
    document.getElementById('addToCartBtn')?.addEventListener('click', async () => {
        const qty = parseInt(qtyInput.value, 10);
        await addItemToCart({
            product_id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            size: selectedSize,
            quantity: qty
        });
    });
}

function bindStaticProductPage(addBtn) {
    const qtyInput = document.getElementById('quantity');
    const sizeSelect = document.getElementById('size');
    addBtn.addEventListener('click', async () => {
        const size = sizeSelect ? sizeSelect.value : 'L';
        const qty = qtyInput ? parseInt(qtyInput.value, 10) : 1;
        await addItemToCart({
            product_id: Number(document.body.dataset.productId || 1),
            name: addBtn.dataset.name,
            price: Number(addBtn.dataset.price),
            image: addBtn.dataset.image,
            size,
            quantity: qty
        });
    });
}

function renderRelatedProducts(items) {
    const el = document.getElementById('relatedProductsGrid');
    if (el) el.innerHTML = items.map(buildProductCardHTML).join('');
}

async function loadProductReviews(productId) {
    const listEl = document.getElementById('productReviewsList');
    const form = document.getElementById('reviewForm');
    if (!listEl) return;

    try {
        const res = await BarcaAPI.request(`reviews.php?product_id=${encodeURIComponent(productId)}`);
        const reviews = res.reviews || [];
        if (!reviews.length) {
            listEl.innerHTML = `<p style="color:var(--text-muted);">No reviews yet. Be the first Culer to review this kit!</p>`;
        } else {
            listEl.innerHTML = reviews.map((r) => `
                <article class="review-card" style="margin-bottom:14px;">
                    <div class="review-stars">${renderStars(r.rating)}</div>
                    <p class="review-comment">"${escapeHTML(r.comment)}"</p>
                    <div class="review-author">
                        <strong>${escapeHTML(r.reviewer_name)}</strong>
                        <span>${escapeHTML((r.created_at || '').slice(0, 10))}</span>
                    </div>
                </article>
            `).join('');
        }
    } catch (_) {
        listEl.innerHTML = `<p style="color:var(--text-muted);">Reviews are temporarily unavailable.</p>`;
    }

    if (form && !form.dataset.bound) {
        form.dataset.bound = '1';
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('reviewAlert');
            const payload = {
                product_id: productId,
                reviewer_name: document.getElementById('reviewerName').value.trim(),
                rating: Number(document.getElementById('reviewRating').value),
                comment: document.getElementById('reviewComment').value.trim()
            };
            if (!validatePattern('FULL_NAME', payload.reviewer_name)) {
                return setAlert(alertBox, 'Please enter a valid name (3–120 letters).', 'error');
            }
            if (payload.comment.length < 8) {
                return setAlert(alertBox, 'Review comment must be at least 8 characters.', 'error');
            }
            try {
                const res = await BarcaAPI.request('reviews.php', { method: 'POST', body: payload });
                setAlert(alertBox, res.message, 'success');
                form.reset();
                loadProductReviews(productId);
            } catch (err) {
                const msg = err.message === 'BACKEND_OFFLINE'
                    ? 'Reviews are temporarily unavailable. Please try again shortly.'
                    : err.message;
                setAlert(alertBox, msg, 'error');
            }
        });
    }
}

document.addEventListener('DOMContentLoaded', initProductDetailPage);
