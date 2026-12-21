/**
 * BARCELONA STORE — Checkout & Order Confirmation Module
 * Validates shipping/contact inputs with Regex, applies promo codes,
 * creates orders transactionally in MySQL via api/orders.php.
 */

let appliedPromoCode = '';
let checkoutCart = null;

function renderCheckoutSummary(cart) {
    const summaryEl = document.getElementById('checkoutSummary');
    if (!summaryEl) return;

    const items = cart.items || [];
    const rate = appliedPromoCode ? (BARCA_CONFIG.PROMO_CODES[appliedPromoCode] || 0) : 0;
    const discount = Math.round(cart.subtotal * rate);
    const afterDiscount = Math.max(0, cart.subtotal - discount);
    const shipping = afterDiscount === 0 || afterDiscount >= BARCA_CONFIG.FREE_SHIPPING_THRESHOLD
        ? 0
        : BARCA_CONFIG.STANDARD_SHIPPING_FEE;
    const total = afterDiscount + shipping;

    summaryEl.innerHTML = `
        <h2 style="font-family:var(--font-display);text-transform:uppercase;margin-bottom:14px;">Your Order (${escapeHTML(cart.item_count)})</h2>
        <div style="margin-bottom:16px;">
            ${items.map((it) => `
                <div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-subtle);font-size:0.86rem;">
                    <span>${escapeHTML(it.name)} (${escapeHTML(it.size)}) × ${escapeHTML(it.quantity)}</span>
                    <strong>${formatEGP(it.line_total)}</strong>
                </div>
            `).join('')}
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px;">
            <input type="text" id="promoInput" class="form-control" placeholder="Promo code (BARCA2027)" value="${escapeHTML(appliedPromoCode)}" style="text-transform:uppercase;">
            <button type="button" id="applyPromoBtn" class="btn btn-blue btn-sm">Apply</button>
        </div>
        <div class="summary-row"><span>Subtotal</span><span>${formatEGP(cart.subtotal)}</span></div>
        ${discount > 0 ? `<div class="summary-row" style="color:var(--success);"><span>Promo (${escapeHTML(appliedPromoCode)})</span><span>−${formatEGP(discount)}</span></div>` : ''}
        <div class="summary-row"><span>Shipping</span><span>${shipping === 0 ? 'FREE' : formatEGP(shipping)}</span></div>
        <div class="summary-row total"><span>Total</span><strong>${formatEGP(total)}</strong></div>
    `;

    document.getElementById('applyPromoBtn')?.addEventListener('click', () => {
        const code = (document.getElementById('promoInput').value || '').trim().toUpperCase();
        if (!code) {
            appliedPromoCode = '';
            renderCheckoutSummary(cart);
            return;
        }
        if (BARCA_CONFIG.PROMO_CODES[code]) {
            appliedPromoCode = code;
            showToast(`Promo code ${code} applied (${BARCA_CONFIG.PROMO_CODES[code] * 100}% off)!`, 'success');
        } else {
            appliedPromoCode = '';
            showToast('Invalid promo code. Try BARCA2027 or CULERS15.', 'error');
        }
        renderCheckoutSummary(cart);
    });
}

async function initCheckoutPage() {
    const layout = document.getElementById('checkoutLayout');
    if (!layout) return;

    checkoutCart = await fetchCart();
    if (!checkoutCart.items || checkoutCart.items.length === 0) {
        layout.innerHTML = `
            <div class="empty-state" style="grid-column:1 / -1;">
                <div class="empty-icon">🛒</div>
                <h3>Nothing to Checkout Yet</h3>
                <p>Add FC Barcelona 2027 kits to your cart before proceeding to checkout.</p>
                <a href="shirts.html" class="btn btn-gold btn-lg">Browse Collection</a>
            </div>
        `;
        return;
    }

    renderCheckoutSummary(checkoutCart);

    // Pre-fill from authenticated user session
    const user = await syncAuthState();
    if (user) {
        const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        setVal('customer_name', user.full_name);
        setVal('customer_email', user.email);
        setVal('customer_phone', user.phone);
        setVal('shipping_address', user.address);
        setVal('city', user.city);
    }

    const form = document.getElementById('checkoutForm');
    const alertBox = document.getElementById('checkoutAlert');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setAlert(alertBox, '');

        const payload = {
            customer_name: document.getElementById('customer_name').value.trim(),
            customer_email: document.getElementById('customer_email').value.trim(),
            customer_phone: document.getElementById('customer_phone').value.trim(),
            shipping_address: document.getElementById('shipping_address').value.trim(),
            city: document.getElementById('city').value.trim(),
            notes: document.getElementById('notes').value.trim(),
            payment_method: document.querySelector('input[name="payment_method"]:checked')?.value || 'cod',
            promo_code: appliedPromoCode
        };

        let valid = true;
        const check = (cond, id, errId, msg) => {
            setFieldError(id, errId, cond ? '' : msg);
            if (!cond) valid = false;
        };

        check(validatePattern('FULL_NAME', payload.customer_name), 'customer_name', 'errName', 'Enter a valid full name.');
        check(validatePattern('EMAIL', payload.customer_email), 'customer_email', 'errEmail', 'Enter a valid email address.');
        check(validatePattern('PHONE', payload.customer_phone), 'customer_phone', 'errPhone', 'Enter a valid phone number.');
        check(validatePattern('ADDRESS', payload.shipping_address), 'shipping_address', 'errAddress', 'Address must be at least 6 characters.');

        if (!valid) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Placing Order...';

        try {
            const res = await BarcaAPI.request('orders.php', {
                method: 'POST',
                body: payload
            });
            updateCartCounterUI(0);
            const o = res.order;
            layout.innerHTML = `
                <div class="confirmation-card" style="grid-column:1 / -1;">
                    <div class="confirmation-icon">✓</div>
                    <span class="eyebrow">Order Confirmed</span>
                    <h1 style="font-family:var(--font-display);font-size:2.6rem;text-transform:uppercase;margin-bottom:8px;">Thank You, ${escapeHTML(payload.customer_name)}!</h1>
                    <p style="color:var(--text-secondary);margin-bottom:20px;">Your order has been saved to the MySQL database and is now being prepared.</p>
                    <div class="promo-code-pill" style="margin:0 auto 22px;">ORDER #${escapeHTML(o.order_number)}</div>
                    <div style="text-align:left;max-width:460px;margin:0 auto 26px;">
                        <div class="summary-row"><span>Subtotal</span><span>${formatEGP(o.subtotal)}</span></div>
                        ${o.discount > 0 ? `<div class="summary-row" style="color:var(--success);"><span>Discount</span><span>−${formatEGP(o.discount)}</span></div>` : ''}
                        <div class="summary-row"><span>Shipping</span><span>${o.shipping_fee === 0 ? 'FREE' : formatEGP(o.shipping_fee)}</span></div>
                        <div class="summary-row total"><span>Total Paid (${escapeHTML(payload.payment_method.toUpperCase())})</span><strong>${formatEGP(o.total)}</strong></div>
                    </div>
                    <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
                        <a href="profile.html" class="btn btn-gold">View Order History</a>
                        <a href="shirts.html" class="btn btn-outline">Continue Shopping</a>
                    </div>
                </div>
            `;
        } catch (err) {
            const msg = err.message === 'BACKEND_OFFLINE'
                ? 'Orders are temporarily unavailable. Please try again shortly.'
                : err.message;
            setAlert(alertBox, msg, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Confirm & Place Order';
        }
    });
}

document.addEventListener('DOMContentLoaded', initCheckoutPage);
