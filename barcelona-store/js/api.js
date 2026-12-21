


const BarcaAPI = {
    isBackendOnline: true,
    csrfToken: null,

    /**
     * Performs a JSON AJAX request against the PHP REST API.
     * @param {string} endpoint - Relative path under /api (e.g. 'products.php')
     * @param {Object} options - fetch options (method, body object, headers)
     * @returns {Promise<Object>} Parsed JSON response object
     */
    /**
     * Sends a request with CSRF protection. State-changing requests carry the
     * session token; if the server reports it expired, the token is refreshed
     * and the request is retried once.
     */
    async request(endpoint, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        const mutating = method !== 'GET' && method !== 'HEAD';

        if (mutating && !this.csrfToken) {
            await this._send('auth.php?action=me');
        }

        const withToken = (token) => ({
            ...options,
            headers: {
                ...(options.headers || {}),
                ...(mutating ? { 'X-CSRF-Token': token || '' } : {})
            }
        });

        try {
            return await this._send(endpoint, withToken(this.csrfToken));
        } catch (err) {
            if (mutating && err.data && err.data.csrf_failed && !options._retried) {
                return this.request(endpoint, { ...options, _retried: true });
            }
            throw err;
        }
    },

    /** Low-level fetch wrapper (no CSRF handling). Do not call directly. */
    async _send(endpoint, options = {}) {
        const url = `${BARCA_CONFIG.API_BASE}/${endpoint}`;
        const config = {
            method: options.method || 'GET',
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                ...(options.headers || {})
            }
        };

        if (options.body !== undefined) {
            config.headers['Content-Type'] = 'application/json';
            config.body = JSON.stringify(options.body);
        }

        let response;
        try {
            response = await fetch(url, config);
        } catch (networkErr) {
            this.isBackendOnline = false;
            throw new Error('BACKEND_OFFLINE');
        }

        const rawText = await response.text();
        let data;
        try {
            data = JSON.parse(rawText);
        } catch (parseErr) {
            // If PHP source was served directly (static server without PHP), treat as offline
            this.isBackendOnline = false;
            throw new Error('BACKEND_OFFLINE');
        }

        this.isBackendOnline = true;
        if (data && data.csrf_token) {
            this.csrfToken = data.csrf_token;
        }
        if (!response.ok || data.success === false) {
            const err = new Error(data.message || `Request failed (${response.status})`);
            err.status = response.status;
            err.errors = data.errors || {};
            err.data = data;
            throw err;
        }
        return data;
    },

    /**
     * Fetches products from MySQL PHP API, with transparent read-only JSON fallback
     * so catalog browsing still renders nicely when previewed without XAMPP/PHP.
     * @param {Object} filters
     * @returns {Promise<{products: Array, source: string}>}
     */
    async getProducts(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '' && v !== 'all') {
                params.set(k, String(v));
            }
        });
        const qs = params.toString();

        try {
            const data = await this.request(`products.php${qs ? '?' + qs : ''}`);
            return { products: data.products || [], source: 'mysql' };
        } catch (err) {
            if (err.message !== 'BACKEND_OFFLINE') {
                throw err;
            }
            // Read-only fallback from synchronized data/product.json
            const res = await fetch(BARCA_CONFIG.STATIC_PRODUCTS_URL);
            let list = await res.json();
            list = this.applyClientFilters(list, filters);
            showPreviewModeBanner(
                'Showing the latest saved catalog. Some features such as sign in and orders are temporarily unavailable.'
            );
            return { products: list, source: 'json-snapshot' };
        }
    },

    /**
     * Applies search/category/filter/sort logic for static JSON fallback mode.
     * @param {Array} list
     * @param {Object} f
     * @returns {Array}
     */
    applyClientFilters(list, f = {}) {
        let out = [...list];
        if (f.category && f.category !== 'all') {
            out = out.filter((p) => p.category_slug === f.category);
        }
        if (f.search) {
            const q = String(f.search).toLowerCase();
            out = out.filter(
                (p) =>
                    (p.name || '').toLowerCase().includes(q) ||
                    (p.category || '').toLowerCase().includes(q) ||
                    (p.player_name || '').toLowerCase().includes(q) ||
                    (p.short_description || '').toLowerCase().includes(q)
            );
        }
        if (f.player) {
            out = out.filter((p) => p.player_name === f.player);
        }
        if (f.min_price !== undefined && f.min_price !== '') {
            out = out.filter((p) => Number(p.price) >= Number(f.min_price));
        }
        if (f.max_price !== undefined && f.max_price !== '') {
            out = out.filter((p) => Number(p.price) <= Number(f.max_price));
        }
        if (f.featured) out = out.filter((p) => p.is_featured);
        if (f.bestseller) out = out.filter((p) => p.is_bestseller);
        if (f.new) out = out.filter((p) => p.is_new_arrival);

        switch (f.sort) {
            case 'price_asc': out.sort((a, b) => a.price - b.price); break;
            case 'price_desc': out.sort((a, b) => b.price - a.price); break;
            case 'name_asc': out.sort((a, b) => a.name.localeCompare(b.name)); break;
            case 'category': out.sort((a, b) => (a.category || '').localeCompare(b.category || '')); break;
            case 'newest': out.sort((a, b) => Number(b.is_new_arrival) - Number(a.is_new_arrival) || b.id - a.id); break;
            default: break;
        }
        return out;
    },

    /**
     * Fetches and parses the XML product catalog via XMLHttpRequest + DOMParser.
     * Tries the live PHP/MySQL XML feed first, then falls back to data/catalog.xml.
     * @returns {Promise<{products: Array, rawXml: string, source: string}>}
     */
    loadCatalogXML() {
        const fetchXmlUrl = (url, sourceLabel) =>
            new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('GET', url, true);
                xhr.setRequestHeader('Accept', 'application/xml, text/xml');
                xhr.onreadystatechange = function () {
                    if (xhr.readyState !== 4) return;
                    if (xhr.status >= 200 && xhr.status < 300) {
                        const raw = xhr.responseText || '';
                        if (!raw.trim().startsWith('<?xml') && !raw.includes('<catalog')) {
                            return reject(new Error('NOT_XML'));
                        }
                        const parser = new DOMParser();
                        const xmlDoc = parser.parseFromString(raw, 'application/xml');
                        if (xmlDoc.querySelector('parsererror')) {
                            return reject(new Error('XML_PARSE_ERROR'));
                        }
                        const items = Array.from(xmlDoc.querySelectorAll('product')).map((node) => ({
                            id: Number(node.getAttribute('id')),
                            sku: node.getAttribute('sku') || '',
                            featured: node.getAttribute('featured') === 'true',
                            stock: Number(node.getAttribute('stock') || 0),
                            name: node.querySelector('name')?.textContent || '',
                            category: node.querySelector('category')?.textContent || '',
                            category_slug: node.querySelector('category')?.getAttribute('slug') || '',
                            price: Number(node.querySelector('price')?.textContent || 0),
                            player: node.querySelector('player')?.textContent || '',
                            badge: node.querySelector('badge')?.textContent || '',
                            summary: node.querySelector('summary')?.textContent || '',
                            image: node.querySelector('image')?.textContent || ''
                        }));
                        resolve({ products: items, rawXml: raw, source: sourceLabel });
                    } else {
                        reject(new Error('XHR_FAILED'));
                    }
                };
                xhr.onerror = () => reject(new Error('XHR_NETWORK_ERROR'));
                xhr.send();
            });

        return fetchXmlUrl(`${BARCA_CONFIG.API_BASE}/catalog_xml.php`, 'Live MySQL XML Feed (api/catalog_xml.php)')
            .catch(() => fetchXmlUrl(BARCA_CONFIG.STATIC_XML_URL, 'Static XML Catalog (data/catalog.xml)'));
    }
};
