/**
 * BARCELONA STORE — Frontend Configuration & Regex Validators
 * Shared constants and validation patterns used across all modules.
 */

const BARCA_CONFIG = Object.freeze({
    APP_NAME: 'Barcelona Store',
    API_BASE: 'api',
    STATIC_PRODUCTS_URL: 'data/product.json',
    STATIC_XML_URL: 'data/catalog.xml',
    FREE_SHIPPING_THRESHOLD: 5000,
    STANDARD_SHIPPING_FEE: 75,
    PROMO_CODES: {
        BARCA2027: 0.10,
        CULERS15: 0.15
    },
    REGEX: {
        FULL_NAME: /^[A-Za-zÀ-ÖØ-öø-ÿ\u0600-\u06FF\s'.-]{3,120}$/,
        EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
        PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/,
        PHONE: /^\+?[0-9\s\-()]{10,20}$/,
        ADDRESS: /^.{6,255}$/,
        QUANTITY: /^(?:[1-9]|1[0-9]|20)$/
    }
});

/**
 * Validates a field value against a named regex rule.
 * @param {string} ruleName - Key inside BARCA_CONFIG.REGEX.
 * @param {string|number} value - Raw user input.
 * @returns {boolean} True when valid.
 */
function validatePattern(ruleName, value) {
    const pattern = BARCA_CONFIG.REGEX[ruleName];
    if (!pattern) return false;
    return pattern.test(String(value ?? '').trim());
}
