/**
 * BARCELONA STORE — Authentication, Profile & Session Manager
 * Connects login, register, logout, and profile updates to api/auth.php.
 */

let currentSessionUser = null;

/**
 * Checks current authenticated session on page load and updates navbar UI.
 * @returns {Promise<Object|null>}
 */
async function syncAuthState() {
    try {
        const res = await BarcaAPI.request('auth.php?action=me');
        currentSessionUser = res.authenticated ? res.user : null;
    } catch (_) {
        currentSessionUser = null;
    }
    updateAuthNavbar(currentSessionUser);
    return currentSessionUser;
}

/**
 * Updates header login/profile/admin controls based on session state.
 * @param {Object|null} user
 */
function updateAuthNavbar(user) {
    const authLink = document.getElementById('navAuthLink');
    const mobileAuth = document.getElementById('mobileAuthLink');
    const adminLinks = document.querySelectorAll('.js-admin-only');

    if (user) {
        const firstName = (user.full_name || 'Account').split(' ')[0];
        if (authLink) {
            authLink.href = 'profile.html';
            authLink.innerHTML = `<span aria-hidden="true">👤</span> <span class="btn-label">${escapeHTML(firstName)}</span>`;
            authLink.setAttribute('aria-label', `Profile for ${user.full_name}`);
        }
        if (mobileAuth) {
            mobileAuth.href = 'profile.html';
            mobileAuth.textContent = `Profile (${firstName})`;
        }
        adminLinks.forEach((el) => {
            el.style.display = user.role === 'admin' ? '' : 'none';
        });
    } else {
        if (authLink) {
            authLink.href = 'login.html';
            authLink.innerHTML = `<span aria-hidden="true">👤</span> <span class="btn-label">Login</span>`;
        }
        if (mobileAuth) {
            mobileAuth.href = 'login.html';
            mobileAuth.textContent = 'Login / Register';
        }
        adminLinks.forEach((el) => {
            el.style.display = 'none';
        });
    }
}

/**
 * Logs the current user out via PHP session endpoint.
 */
async function performLogout() {
    try {
        await BarcaAPI.request('auth.php?action=logout', { method: 'POST' });
        currentSessionUser = null;
        showToast('Logged out safely. See you soon, Culer!', 'success');
        setTimeout(() => { window.location.href = 'index.html'; }, 500);
    } catch (err) {
        showToast(err.message === 'BACKEND_OFFLINE' ? 'Service is temporarily unavailable. Please try again shortly.' : err.message, 'error');
    }
}

/**
 * Binds Login form validation and AJAX authentication.
 */
function initLoginForm() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const alertBox = document.getElementById('loginAlert');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setAlert(alertBox, '');

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        let valid = true;
        if (!validatePattern('EMAIL', email)) {
            setFieldError('email', 'emailError', 'Please enter a valid email address.');
            valid = false;
        } else {
            setFieldError('email', 'emailError', '');
        }

        if (password.length < 6) {
            setFieldError('password', 'passwordError', 'Password must be at least 6 characters.');
            valid = false;
        } else {
            setFieldError('password', 'passwordError', '');
        }

        if (!valid) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing in...';

        try {
            const res = await BarcaAPI.request('auth.php?action=login', {
                method: 'POST',
                body: { email, password }
            });
            setAlert(alertBox, res.message, 'success');
            showToast(res.message, 'success');
            const redirect = getQueryParam('redirect') || (res.user?.role === 'admin' ? 'admin.html' : 'profile.html');
            setTimeout(() => { window.location.href = redirect; }, 700);
        } catch (err) {
            const msg = err.message === 'BACKEND_OFFLINE'
                ? 'Sign in is temporarily unavailable. Please try again shortly.'
                : err.message;
            setAlert(alertBox, msg, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Sign In';
        }
    });
}

/**
 * Binds Registration form validation (Regex) and AJAX user creation.
 */
function initRegisterForm() {
    const form = document.getElementById('registerForm');
    if (!form) return;

    const alertBox = document.getElementById('registerAlert');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setAlert(alertBox, '');

        const payload = {
            full_name: document.getElementById('full_name').value.trim(),
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim(),
            city: document.getElementById('city').value.trim(),
            address: document.getElementById('address').value.trim(),
            password: document.getElementById('password').value,
            confirm_password: document.getElementById('confirm_password').value
        };

        let valid = true;
        const check = (cond, id, errId, msg) => {
            setFieldError(id, errId, cond ? '' : msg);
            if (!cond) valid = false;
        };

        check(validatePattern('FULL_NAME', payload.full_name), 'full_name', 'fullNameError', 'Enter 3–120 letters only.');
        check(validatePattern('EMAIL', payload.email), 'email', 'emailError', 'Enter a valid email address.');
        check(!payload.phone || validatePattern('PHONE', payload.phone), 'phone', 'phoneError', 'Enter a valid phone number (10–20 digits).');
        check(!payload.address || validatePattern('ADDRESS', payload.address), 'address', 'addressError', 'Address must be at least 6 characters.');
        check(validatePattern('PASSWORD', payload.password), 'password', 'passwordError', 'Min 8 chars with uppercase, lowercase & number.');
        check(payload.password === payload.confirm_password && payload.confirm_password !== '', 'confirm_password', 'confirmPasswordError', 'Passwords must match.');

        if (!valid) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating account...';

        try {
            const res = await BarcaAPI.request('auth.php?action=register', {
                method: 'POST',
                body: payload
            });
            setAlert(alertBox, res.message, 'success');
            showToast(res.message, 'success');
            setTimeout(() => { window.location.href = 'profile.html'; }, 800);
        } catch (err) {
            const msg = err.message === 'BACKEND_OFFLINE'
                ? 'Registration is temporarily unavailable. Please try again shortly.'
                : err.message;
            setAlert(alertBox, msg, 'error');
            if (err.errors) {
                if (err.errors.email) setFieldError('email', 'emailError', err.errors.email);
                if (err.errors.password) setFieldError('password', 'passwordError', err.errors.password);
                if (err.errors.full_name) setFieldError('full_name', 'fullNameError', err.errors.full_name);
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Create Account';
        }
    });
}

/**
 * Loads authenticated profile details and order history from MySQL.
 */
async function initProfilePage() {
    const profileRoot = document.getElementById('profileContainer');
    if (!profileRoot) return;

    const user = await syncAuthState();
    const alertBox = document.getElementById('profileAlert');

    if (!user) {
        profileRoot.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">🔒</div>
                <h3>Sign in to view your profile</h3>
                <p>Access your saved shipping details, wishlist items, and MySQL order history.</p>
                <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
                    <a href="login.html?redirect=profile.html" class="btn btn-primary">Sign In</a>
                    <a href="register.html" class="btn btn-outline">Create Account</a>
                </div>
            </div>
        `;
        return;
    }

    document.getElementById('profileName').value = user.full_name || '';
    document.getElementById('profileEmail').value = user.email || '';
    document.getElementById('profilePhone').value = user.phone || '';
    document.getElementById('profileCity').value = user.city || 'Cairo';
    document.getElementById('profileAddress').value = user.address || '';

    const roleBadge = document.getElementById('profileRoleBadge');
    if (roleBadge) roleBadge.textContent = user.role.toUpperCase();

    const adminShortcut = document.getElementById('profileAdminLink');
    if (adminShortcut && user.role === 'admin') adminShortcut.style.display = 'inline-flex';

    // Logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', performLogout);

    // Profile update form
    const form = document.getElementById('profileForm');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            setAlert(alertBox, '');
            const payload = {
                full_name: document.getElementById('profileName').value.trim(),
                phone: document.getElementById('profilePhone').value.trim(),
                city: document.getElementById('profileCity').value.trim(),
                address: document.getElementById('profileAddress').value.trim()
            };
            if (!validatePattern('FULL_NAME', payload.full_name)) {
                return setAlert(alertBox, 'Please enter a valid full name.', 'error');
            }
            if (payload.phone && !validatePattern('PHONE', payload.phone)) {
                return setAlert(alertBox, 'Please enter a valid phone number.', 'error');
            }
            try {
                const res = await BarcaAPI.request('auth.php?action=update_profile', {
                    method: 'POST',
                    body: payload
                });
                setAlert(alertBox, res.message, 'success');
                showToast('Profile saved!', 'success');
                updateAuthNavbar(res.user);
            } catch (err) {
                setAlert(alertBox, err.message, 'error');
            }
        });
    }

    // Load Order History
    const ordersList = document.getElementById('orderHistoryList');
    if (ordersList) {
        try {
            const res = await BarcaAPI.request('orders.php');
            const orders = res.orders || [];
            if (!orders.length) {
                ordersList.innerHTML = `<div class="empty-state"><div class="empty-icon">📦</div><h3>No orders yet</h3><p>Explore the 2027 FC Barcelona collection and place your first order.</p><a href="shirts.html" class="btn btn-gold">Shop Collection</a></div>`;
            } else {
                ordersList.innerHTML = orders.map((order) => `
                    <div class="form-card" style="margin-bottom:16px;padding:22px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                            <div>
                                <strong style="color:var(--gold-400);font-size:1rem;">${escapeHTML(order.order_number)}</strong>
                                <div style="font-size:0.8rem;color:var(--text-muted);">${escapeHTML(order.created_at)} · ${escapeHTML(order.city)}</div>
                            </div>
                            <span class="status-badge status-${escapeHTML(order.status)}">${escapeHTML(order.status)}</span>
                        </div>
                        <div style="border-top:1px solid var(--border-subtle);padding-top:10px;">
                            ${(order.items || []).map((it) => `
                                <div style="display:flex;justify-content:space-between;font-size:0.88rem;padding:4px 0;color:var(--text-secondary);">
                                    <span>${escapeHTML(it.product_name)} (${escapeHTML(it.size)}) × ${escapeHTML(it.quantity)}</span>
                                    <span>${formatEGP(it.subtotal)}</span>
                                </div>
                            `).join('')}
                        </div>
                        <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border-subtle);margin-top:10px;padding-top:10px;font-weight:700;">
                            <span>Total (${escapeHTML(order.payment_method.toUpperCase())})</span>
                            <span style="color:var(--gold-400);">${formatEGP(order.total)}</span>
                        </div>
                    </div>
                `).join('');
            }
        } catch (err) {
            ordersList.innerHTML = `<div class="alert alert-error show">${escapeHTML(err.message)}</div>`;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    syncAuthState();
    initLoginForm();
    initRegisterForm();
    initProfilePage();
});
