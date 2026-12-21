
async function initAdminDashboard() {
    const root = document.getElementById('adminRoot');
    if (!root) return;

    const user = await syncAuthState();
    if (!user || user.role !== 'admin') {
        root.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">🛡️</div>
                <h3>Administrator Access Required</h3>
                <p>Sign in with an administrator account to manage products, orders, and customer messages.</p>
                <a href="login.html?redirect=admin.html" class="btn btn-gold">Admin Sign In</a>
            </div>
        `;
        return;
    }

    // Tab switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.admin-tab-panel').forEach((p) => {
                p.style.display = p.id === btn.dataset.tab ? 'block' : 'none';
            });
        });
    });

    await Promise.all([loadAdminProducts(), loadAdminOrders(), loadAdminMessages()]);
    initAddProductForm();
}

async function loadAdminProducts() {
    const tbody = document.getElementById('adminProductsBody');
    const statProducts = document.getElementById('statProducts');
    if (!tbody) return;

    try {
        const res = await BarcaAPI.request('products.php');
        const list = res.products || [];
        if (statProducts) statProducts.textContent = String(list.length);

        tbody.innerHTML = list.map((p) => `
            <tr>
                <td>#${escapeHTML(p.id)}</td>
                <td><strong>${escapeHTML(p.name)}</strong><br><small style="color:var(--text-muted);">${escapeHTML(p.sku)}</small></td>
                <td>${escapeHTML(p.category)}</td>
                <td>${formatEGP(p.price)}</td>
                <td>${escapeHTML(p.stock)}</td>
                <td>${escapeHTML(p.badge || '—')}</td>
                <td>
                    <button type="button" class="btn btn-danger btn-sm js-del-product" data-id="${escapeHTML(p.id)}">Archive</button>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('.js-del-product').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Archive this product from the storefront?')) return;
                try {
                    const r = await BarcaAPI.request(`products.php?id=${btn.dataset.id}`, { method: 'DELETE' });
                    showToast(r.message, 'info');
                    loadAdminProducts();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7">${escapeHTML(err.message)}</td></tr>`;
    }
}

async function loadAdminOrders() {
    const tbody = document.getElementById('adminOrdersBody');
    const statOrders = document.getElementById('statOrders');
    const statRevenue = document.getElementById('statRevenue');
    if (!tbody) return;

    try {
        const res = await BarcaAPI.request('orders.php?scope=admin');
        const orders = res.orders || [];
        if (statOrders) statOrders.textContent = String(orders.length);
        if (statRevenue) {
            const totalRev = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);
            statRevenue.textContent = formatEGP(totalRev);
        }

        tbody.innerHTML = orders.map((o) => `
            <tr>
                <td><code>${escapeHTML(o.order_number)}</code></td>
                <td>${escapeHTML(o.customer_name)}<br><small style="color:var(--text-muted);">${escapeHTML(o.customer_email)}</small></td>
                <td>${escapeHTML(o.city)}</td>
                <td><strong>${formatEGP(o.total)}</strong></td>
                <td><span class="status-badge status-${escapeHTML(o.status)}">${escapeHTML(o.status)}</span></td>
                <td>
                    <select class="form-control js-order-status" data-id="${escapeHTML(o.id)}" style="padding:6px 10px;font-size:0.8rem;">
                        ${['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'].map((s) =>
                            `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`
                        ).join('')}
                    </select>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('.js-order-status').forEach((sel) => {
            sel.addEventListener('change', async () => {
                try {
                    const r = await BarcaAPI.request(`orders.php?id=${sel.dataset.id}`, {
                        method: 'PUT',
                        body: { status: sel.value }
                    });
                    showToast(r.message, 'success');
                    loadAdminOrders();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6">${escapeHTML(err.message)}</td></tr>`;
    }
}

async function loadAdminMessages() {
    const tbody = document.getElementById('adminMessagesBody');
    const statMessages = document.getElementById('statMessages');
    if (!tbody) return;

    try {
        const res = await BarcaAPI.request('contact.php');
        const messages = res.messages || [];
        if (statMessages) statMessages.textContent = String(messages.length);

        tbody.innerHTML = messages.map((m) => `
            <tr>
                <td><strong>${escapeHTML(m.full_name)}</strong><br><small style="color:var(--text-muted);">${escapeHTML(m.email)}</small></td>
                <td>${escapeHTML(m.subject)}</td>
                <td style="max-width:300px;font-size:0.82rem;color:var(--text-secondary);">${escapeHTML(m.message)}</td>
                <td><span class="status-badge status-${escapeHTML(m.status)}">${escapeHTML(m.status)}</span></td>
                <td>
                    <button type="button" class="btn btn-blue btn-sm js-mark-replied" data-id="${escapeHTML(m.id)}">Mark Replied</button>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('.js-mark-replied').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    await BarcaAPI.request(`contact.php?id=${btn.dataset.id}`, {
                        method: 'PUT',
                        body: { status: 'replied' }
                    });
                    showToast('Message marked as replied.', 'success');
                    loadAdminMessages();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5">${escapeHTML(err.message)}</td></tr>`;
    }
}

function initAddProductForm() {
    const form = document.getElementById('adminAddProductForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('adminProductAlert');
        const payload = {
            name: document.getElementById('pName').value.trim(),
            sku: document.getElementById('pSku').value.trim(),
            category_id: Number(document.getElementById('pCategory').value),
            price: Number(document.getElementById('pPrice').value),
            stock: Number(document.getElementById('pStock').value),
            player_name: document.getElementById('pPlayer').value.trim(),
            badge: document.getElementById('pBadge').value.trim(),
            image: document.getElementById('pImage').value.trim() || 'assets/images/basic.jpg',
            short_description: document.getElementById('pDesc').value.trim()
        };
        try {
            const res = await BarcaAPI.request('products.php', { method: 'POST', body: payload });
            setAlert(alertBox, res.message, 'success');
            form.reset();
            loadAdminProducts();
        } catch (err) {
            setAlert(alertBox, err.message, 'error');
        }
    });
}

document.addEventListener('DOMContentLoaded', initAdminDashboard);
