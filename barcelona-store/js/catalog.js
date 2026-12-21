/**
 * BARCELONA STORE — Catalog, Homepage Sections & XML Inspector
 * Handles dynamic product rendering, category filtering, search, sorting,
 * homepage featured/new/bestseller sections, and live XML parsing demo.
 */

const CatalogState = {
    category: getQueryParam('category') || 'all',
    search: getQueryParam('search') || '',
    player: getQueryParam('player') || '',
    sort: getQueryParam('sort') || 'featured',
    max_price: ''
};

/**
 * Loads and renders homepage dynamic product grids & featured reviews.
 */
async function initHomepageSections() {
    const featuredGrid = document.getElementById('homeFeaturedGrid');
    const newArrivalsGrid = document.getElementById('homeNewArrivalsGrid');
    const bestSellersGrid = document.getElementById('homeBestSellersGrid');
    const reviewsGrid = document.getElementById('homeReviewsGrid');

    if (featuredGrid || newArrivalsGrid || bestSellersGrid) {
        try {
            const { products } = await BarcaAPI.getProducts({ sort: 'featured' });

            if (featuredGrid) {
                const featured = products.filter((p) => p.is_featured).slice(0, 4);
                featuredGrid.innerHTML = featured.map(buildProductCardHTML).join('');
            }
            if (newArrivalsGrid) {
                const arrivals = products.filter((p) => p.is_new_arrival).slice(0, 4);
                newArrivalsGrid.innerHTML = arrivals.map(buildProductCardHTML).join('');
            }
            if (bestSellersGrid) {
                const sellers = products.filter((p) => p.is_bestseller).slice(0, 4);
                bestSellersGrid.innerHTML = sellers.map(buildProductCardHTML).join('');
            }
        } catch (err) {
            if (featuredGrid) {
                featuredGrid.innerHTML = `<div class="alert alert-error show">${escapeHTML(err.message)}</div>`;
            }
        }
    }

    if (reviewsGrid) {
        try {
            const res = await BarcaAPI.request('reviews.php?featured=1');
            renderReviewsGrid(reviewsGrid, res.reviews || []);
        } catch (_) {
            // Static fallback reviews reflecting real seed records
            renderReviewsGrid(reviewsGrid, [
                {
                    reviewer_name: 'Yahia Mohamed',
                    rating: 5,
                    product_name: "Men's FC Barcelona Home Shirt",
                    comment: 'The 2027 Blaugrana home kit looks incredible in person. Fabric feels super breathable and the gold crest pops nicely.'
                },
                {
                    reviewer_name: 'Omar El-Sayed',
                    rating: 5,
                    product_name: 'Barcelona Player Edition Shirt',
                    comment: 'Ordered the Lamine Yamal Player Edition in size L. Slim fit is spot on and delivery to Alexandria took only 2 days!'
                },
                {
                    reviewer_name: 'Karim Hassan',
                    rating: 5,
                    product_name: "Men's FC Barcelona Away Shirt",
                    comment: 'That black and purple gradient away shirt is hands down the cleanest Barça kit ever released.'
                }
            ]);
        }
    }
}

function renderReviewsGrid(target, reviews) {
    target.innerHTML = reviews.map((r) => `
        <article class="review-card">
            <div class="review-stars" aria-label="${escapeHTML(r.rating)} out of 5 stars">${renderStars(r.rating)}</div>
            <p class="review-comment">"${escapeHTML(r.comment)}"</p>
            <div class="review-author">
                <strong>${escapeHTML(r.reviewer_name)}</strong>
                <span>${escapeHTML(r.product_name || 'Verified Culer')}</span>
            </div>
        </article>
    `).join('');
}

/**
 * Fetches and renders products on the main Shirts catalog page.
 */
async function loadCatalogProducts() {
    const grid = document.getElementById('catalogGrid');
    const countEl = document.getElementById('catalogCount');
    const sourceEl = document.getElementById('catalogSource');
    if (!grid) return;

    grid.innerHTML = Array(4).fill('<div class="skeleton-card"></div>').join('');

    try {
        const { products, source } = await BarcaAPI.getProducts({
            category: CatalogState.category,
            search: CatalogState.search,
            player: CatalogState.player,
            sort: CatalogState.sort,
            max_price: CatalogState.max_price
        });

        if (countEl) {
            countEl.textContent = `${products.length} product${products.length === 1 ? '' : 's'} found`;
        }
        if (sourceEl) {
            sourceEl.textContent = source === 'mysql' ? 'Showing the latest collection' : 'Showing the saved collection';
        }

        if (!products.length) {
            grid.innerHTML = `
                <div class="empty-state" style="grid-column: 1 / -1;">
                    <div class="empty-icon">🔍</div>
                    <h3>No Matching Kits Found</h3>
                    <p>Try clearing your search or choosing another Barcelona collection.</p>
                    <button type="button" class="btn btn-gold" id="emptyResetBtn">Reset Filters</button>
                </div>
            `;
            document.getElementById('emptyResetBtn')?.addEventListener('click', resetCatalogFilters);
            return;
        }

        grid.innerHTML = products.map(buildProductCardHTML).join('');
    } catch (err) {
        grid.innerHTML = `<div class="alert alert-error show" style="grid-column:1 / -1;">${escapeHTML(err.message)}</div>`;
    }
}

function resetCatalogFilters() {
    CatalogState.category = 'all';
    CatalogState.search = '';
    CatalogState.player = '';
    CatalogState.sort = 'featured';
    CatalogState.max_price = '';

    const s = document.getElementById('catalogSearch');
    const sort = document.getElementById('catalogSort');
    const player = document.getElementById('catalogPlayer');
    const price = document.getElementById('catalogMaxPrice');
    if (s) s.value = '';
    if (sort) sort.value = 'featured';
    if (player) player.value = '';
    if (price) price.value = '';

    document.querySelectorAll('.category-pills .pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.category === 'all');
    });

    loadCatalogProducts();
}

/**
 * Wires catalog filter inputs and category pills.
 */
function initCatalogPage() {
    const grid = document.getElementById('catalogGrid');
    if (!grid) return;

    const searchInput = document.getElementById('catalogSearch');
    const sortSelect = document.getElementById('catalogSort');
    const playerSelect = document.getElementById('catalogPlayer');
    const maxPriceSelect = document.getElementById('catalogMaxPrice');
    const resetBtn = document.getElementById('resetFiltersBtn');

    // Apply initial query params
    if (searchInput && CatalogState.search) searchInput.value = CatalogState.search;
    if (sortSelect && CatalogState.sort) sortSelect.value = CatalogState.sort;
    if (playerSelect && CatalogState.player) playerSelect.value = CatalogState.player;

    document.querySelectorAll('.category-pills .pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.category === CatalogState.category);
        btn.addEventListener('click', () => {
            CatalogState.category = btn.dataset.category;
            document.querySelectorAll('.category-pills .pill').forEach((p) => p.classList.remove('active'));
            btn.classList.add('active');
            loadCatalogProducts();
        });
    });

    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            CatalogState.search = searchInput.value.trim();
            loadCatalogProducts();
        }, 250));
    }
    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            CatalogState.sort = sortSelect.value;
            loadCatalogProducts();
        });
    }
    if (playerSelect) {
        playerSelect.addEventListener('change', () => {
            CatalogState.player = playerSelect.value;
            loadCatalogProducts();
        });
    }
    if (maxPriceSelect) {
        maxPriceSelect.addEventListener('change', () => {
            CatalogState.max_price = maxPriceSelect.value;
            loadCatalogProducts();
        });
    }
    if (resetBtn) resetBtn.addEventListener('click', resetCatalogFilters);

    loadCatalogProducts();
    initXmlCatalogDemo();
}

/**
 * Wires the XMLHttpRequest + DOMParser demonstration panel on shirts.html.
 */
function initXmlCatalogDemo() {
    const loadBtn = document.getElementById('loadXmlBtn');
    const toggleRawBtn = document.getElementById('toggleRawXmlBtn');
    const statusEl = document.getElementById('xmlStatus');
    const tableWrap = document.getElementById('xmlTableWrap');
    const rawBox = document.getElementById('xmlRawOutput');
    if (!loadBtn) return;

    loadBtn.addEventListener('click', async () => {
        loadBtn.disabled = true;
        loadBtn.textContent = 'Parsing XML...';
        try {
            const { products, rawXml, source } = await BarcaAPI.loadCatalogXML();
            if (statusEl) {
                statusEl.className = 'alert alert-success show';
                statusEl.textContent = `Parsed ${products.length} <product> nodes via XMLHttpRequest + DOMParser from ${source}.`;
            }
            if (tableWrap) {
                tableWrap.innerHTML = `
                    <table class="data-table">
                        <thead>
                            <tr><th>SKU</th><th>Product Name</th><th>Category</th><th>Player</th><th>Price</th><th>Stock</th></tr>
                        </thead>
                        <tbody>
                            ${products.map((p) => `
                                <tr>
                                    <td><code>${escapeHTML(p.sku)}</code></td>
                                    <td><a href="product.html?id=${escapeHTML(p.id)}" style="color:var(--gold-400);">${escapeHTML(p.name)}</a></td>
                                    <td>${escapeHTML(p.category)}</td>
                                    <td>${escapeHTML(p.player || '—')}</td>
                                    <td>${formatEGP(p.price)}</td>
                                    <td>${escapeHTML(p.stock)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                `;
            }
            if (rawBox) {
                rawBox.textContent = rawXml;
                if (toggleRawBtn) toggleRawBtn.style.display = 'inline-flex';
            }
        } catch (err) {
            if (statusEl) {
                statusEl.className = 'alert alert-error show';
                statusEl.textContent = 'Could not load XML feed. Run through a local web server (e.g., XAMPP Apache).';
            }
        } finally {
            loadBtn.disabled = false;
            loadBtn.textContent = 'Load XML Catalog';
        }
    });

    if (toggleRawBtn && rawBox) {
        toggleRawBtn.addEventListener('click', () => {
            const hidden = rawBox.style.display === 'none' || !rawBox.style.display;
            rawBox.style.display = hidden ? 'block' : 'none';
            toggleRawBtn.textContent = hidden ? 'Hide Raw XML' : 'Show Raw XML';
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initHomepageSections();
    initCatalogPage();
});
