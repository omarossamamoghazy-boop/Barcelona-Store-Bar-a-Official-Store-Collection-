/**
 * BARCELONA STORE — Shopping Cart Module
 * Persists cart in MySQL via api/cart.php when backend is active,
 * and gracefully mirrors to localStorage ONLY for UI preview if PHP is offline.
 */

const LOCAL_CART_KEY = 'barca2027_preview_cart';

function getLocalPreviewCart() {
    try {
        return JSON.parse(localStorage.getItem(LOCAL_CART_KEY)) || [];
    } catch (_) {
        return [];
    }
}

function saveLocalPreviewCart(items) {
    localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(items));
}

function buildCartSummaryFromLocal(items) {
    let subtotal = 0;
    let itemCount = 0;
    const normalized = items.map((it, idx) => {
        const qty = Math.max(1, Number(it.quantity) || 1);
        const price = Number(it.unit_price ?? it.price) || 0;
        const lineTotal = price * qty;
        subtotal += lineTotal;
        itemCount += qty;
        return {
            id: it.id || idx + 1,
            product_id: Number(it.product_id),
            name: it.name,
            image: it.image,
            size: it.size,
            quantity: qty,
            unit_price: price,
            line_total: lineTotal
        };
    });
    const shippingFee = itemCount === 0 || subtotal >= BARCA_CONFIG.FREE_SHIPPING_THRESHOLD
        ? 0
        : BARCA_CONFIG.STANDARD_SHIPPING_FEE;
    return {
        items: normalized,
        item_count: itemCount,
        subtotal,
        shipping_fee: shippingFee,
        free_shipping_threshold: BARCA_CONFIG.FREE_SHIPPING_THRESHOLD,
        total: subtotal + shippingFee
    };
}

/**
 * Fetches current cart summary from MySQL API (or static preview fallback).
 * @returns {Promise<Object>}
 */
async function fetchCart() {
    try {
        const res = await BarcaAPI.request('cart.php');
        return res.cart;
    } catch (err) {
        if (err.message === 'BACKEND_OFFLINE') {
            return buildCartSummaryFromLocal(getLocalPreviewCart());
        }
        throw err;
    }
}

/**
 * Updates all header cart counter badges with optional pop animation.
 * @param {number} count
 * @param {boolean} animate
 */
function updateCartCounterUI(count, animate = false) {
    document.querySelectorAll('.cart-counter').forEach((badge) => {
        badge.textContent = String(count);
        if (animate) {
            badge.classList.remove('bump');
            void badge.offsetWidth;
            badge.classList.add('bump');
        }
    });
}

/**
 * Refreshes the cart counter from backend or preview storage.
 */
async function refreshCartCounter() {
    try {
        const cart = await fetchCart();
        updateCartCounterUI(cart.item_count || 0);
    } catch (_) {
        updateCartCounterUI(0);
    }
}

/**
 * Adds a product to the shopping cart.
 * @param {{product_id:number, name:string, price:number, image:string, size:string, quantity:number}} item
 */
async function addItemToCart(item) {
    if (!item.size || item.size === 'Select Size') {
        showToast('Please select a jersey size first.', 'error');
        return false;
    }
    if (!validatePattern('QUANTITY', item.quantity)) {
        showToast('Quantity must be between 1 and 20.', 'error');
        return false;
    }

    try {
        const res = await BarcaAPI.request('cart.php', {
            method: 'POST',
            body: {
                product_id: item.product_id,
                size: item.size,
                quantity: Number(item.quantity)
            }
        });
        updateCartCounterUI(res.cart.item_count, true);
        showToast(res.message, 'success');
        return true;
    } catch (err) {
        if (err.message === 'BACKEND_OFFLINE') {
            const list = getLocalPreviewCart();
            const existing = list.find(
                (x) => Number(x.product_id) === Number(item.product_id) && x.size === item.size
            );
            if (existing) {
                existing.quantity = Math.min(20, Number(existing.quantity) + Number(item.quantity));
            } else {
                list.push({
                    id: Date.now(),
                    product_id: Number(item.product_id),
                    name: item.name,
                    image: item.image,
                    size: item.size,
                    quantity: Number(item.quantity),
                    unit_price: Number(item.price)
                });
            }
            saveLocalPreviewCart(list);
            const summary = buildCartSummaryFromLocal(list);
            updateCartCounterUI(summary.item_count, true);
            showToast(`${item.name} (${item.size}) added (preview mode).`, 'success');
            return true;
        }
        showToast(err.message, 'error');
        return false;
    }
}

/**
 * Updates quantity of a cart line item.
 * @param {number} itemId
 * @param {number} quantity
 */
async function updateCartQuantity(itemId, quantity) {
    const qty = Math.max(1, Math.min(20, parseInt(quantity, 10) || 1));
    try {
        const res = await BarcaAPI.request('cart.php', {
            method: 'PUT',
            body: { item_id: itemId, quantity: qty }
        });
        updateCartCounterUI(res.cart.item_count);
        renderCartPage(res.cart);
    } catch (err) {
        if (err.message === 'BACKEND_OFFLINE') {
            const list = getLocalPreviewCart();
            const target = list.find((x) => Number(x.id) === Number(itemId));
            if (target) target.quantity = qty;
            saveLocalPreviewCart(list);
            const summary = buildCartSummaryFromLocal(list);
            updateCartCounterUI(summary.item_count);
            renderCartPage(summary);
            return;
        }
        showToast(err.message, 'error');
    }
}

/**
 * Removes an item from the cart.
 * @param {number} itemId
 */
async function removeCartItem(itemId) {
    try {
        const res = await BarcaAPI.request(`cart.php?item_id=${encodeURIComponent(itemId)}`, {
            method: 'DELETE'
        });
        updateCartCounterUI(res.cart.item_count);
        renderCartPage(res.cart);
        showToast(res.message, 'info');
    } catch (err) {
        if (err.message === 'BACKEND_OFFLINE') {
            const list = getLocalPreviewCart().filter((x) => Number(x.id) !== Number(itemId));
            saveLocalPreviewCart(list);
            const summary = buildCartSummaryFromLocal(list);
            updateCartCounterUI(summary.item_count);
            renderCartPage(summary);
            showToast('Item removed from cart.', 'info');
            return;
        }
        showToast(err.message, 'error');
    }
}

/**
 * Empties the entire shopping cart.
 */
async function clearEntireCart() {
    try {
        const res = await BarcaAPI.request('cart.php?clear=1', { method: 'DELETE' });
        updateCartCounterUI(0);
        renderCartPage(res.cart);
        showToast('Cart cleared.', 'info');
    } catch (err) {
        if (err.message === 'BACKEND_OFFLINE') {
            saveLocalPreviewCart([]);
            const summary = buildCartSummaryFromLocal([]);
            updateCartCounterUI(0);
            renderCartPage(summary);
            showToast('Cart cleared.', 'info');
            return;
        }
        showToast(err.message, 'error');
    }
}

/**
 * Renders the full cart page UI with automatic total calculations.
 * @param {Object} cart
 */
function renderCartPage(cart) {
    const container = document.getElementById('cartItemsContainer');
    const summaryEl = document.getElementById('cartSummaryCard');
    if (!container) return;

    const items = cart.items || [];
    if (!items.length) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">🛍️</div>
                <h3>Your Barça Cart is Empty</h3>
                <p>Discover the official 2027 FC Barcelona kits, player editions, and limited drops.</p>
                <a href="shirts.html" class="btn btn-gold btn-lg">Explore Jerseys</a>
            </div>
        `;
        if (summaryEl) {
            summaryEl.innerHTML = `
                <h2 style="font-family:var(--font-display);text-transform:uppercase;margin-bottom:14px;">Order Summary</h2>
                <div class="summary-row"><span>Items (0)</span><span>EGP 0</span></div>
                <div class="summary-row"><span>Shipping</span><span>Free</span></div>
                <div class="summary-row total"><span>Total</span><strong>EGP 0</strong></div>
                <a href="shirts.html" class="btn btn-outline btn-block" style="margin-top:16px;">Continue Shopping</a>
            `;
        }
        return;
    }

    container.innerHTML = items.map((item) => `
        <article class="cart-item-card">
            <a href="product.html?id=${encodeURIComponent(item.product_id)}">
                <img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}">
            </a>
            <div>
                <span class="product-category">Size ${escapeHTML(item.size)}</span>
                <h3 style="font-size:1.05rem;margin:4px 0 6px;">
                    <a href="product.html?id=${encodeURIComponent(item.product_id)}">${escapeHTML(item.name)}</a>
                </h3>
                <div style="color:var(--text-secondary);font-size:0.86rem;">Unit Price: ${formatEGP(item.unit_price)}</div>
                <div style="color:var(--gold-400);font-weight:700;margin-top:6px;">Subtotal: ${formatEGP(item.line_total)}</div>
            </div>
            <div class="cart-item-actions" style="display:flex;flex-direction:column;align-items:flex-end;gap:12px;">
                <div class="qty-control" aria-label="Change quantity">
                    <button type="button" data-action="dec" data-id="${escapeHTML(item.id)}" data-qty="${escapeHTML(item.quantity - 1)}" aria-label="Decrease quantity">−</button>
                    <input type="text" value="${escapeHTML(item.quantity)}" readonly aria-label="Quantity">
                    <button type="button" data-action="inc" data-id="${escapeHTML(item.id)}" data-qty="${escapeHTML(item.quantity + 1)}" aria-label="Increase quantity">+</button>
                </div>
                <button type="button" class="btn btn-danger btn-sm" data-action="remove" data-id="${escapeHTML(item.id)}">Remove</button>
            </div>
        </article>
    `).join('');

    const remainingForFree = Math.max(0, BARCA_CONFIG.FREE_SHIPPING_THRESHOLD - cart.subtotal);
    const shippingHint = remainingForFree > 0
        ? `<div class="alert alert-info show" style="margin-top:14px;font-size:0.8rem;">Add <strong>${formatEGP(remainingForFree)}</strong> more for FREE Express Shipping in Egypt!</div>`
        : `<div class="alert alert-success show" style="margin-top:14px;font-size:0.8rem;">You unlocked FREE Express Shipping!</div>`;

    if (summaryEl) {
        summaryEl.innerHTML = `
            <h2 style="font-family:var(--font-display);text-transform:uppercase;margin-bottom:14px;">Order Summary</h2>
            <div class="summary-row"><span>Items (${escapeHTML(cart.item_count)})</span><span>${formatEGP(cart.subtotal)}</span></div>
            <div class="summary-row"><span>Shipping</span><span>${cart.shipping_fee === 0 ? 'FREE' : formatEGP(cart.shipping_fee)}</span></div>
            <div class="summary-row total"><span>Total</span><strong>${formatEGP(cart.total)}</strong></div>
            ${shippingHint}
            <a href="checkout.html" class="btn btn-gold btn-lg btn-block" style="margin-top:18px;">Proceed to Checkout</a>
            <div style="display:flex;gap:10px;margin-top:12px;">
                <a href="shirts.html" class="btn btn-outline btn-sm" style="flex:1;">Shop More</a>
                <button type="button" id="clearCartBtn" class="btn btn-danger btn-sm" style="flex:1;">Clear Cart</button>
            </div>
        `;

        const clearBtn = document.getElementById('clearCartBtn');
        if (clearBtn) clearBtn.addEventListener('click', clearEntireCart);
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    refreshCartCounter();

    const container = document.getElementById('cartItemsContainer');
    if (container) {
        try {
            const cart = await fetchCart();
            renderCartPage(cart);
        } catch (err) {
            container.innerHTML = `<div class="alert alert-error show">${escapeHTML(err.message)}</div>`;
        }

        container.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const action = btn.dataset.action;
            const id = Number(btn.dataset.id);
            if (action === 'remove') removeCartItem(id);
            if (action === 'dec' || action === 'inc') updateCartQuantity(id, Number(btn.dataset.qty));
        });
    }
});
