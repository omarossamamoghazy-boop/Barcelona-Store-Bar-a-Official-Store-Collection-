<?php
/**
 * BARCELONA STORE — Core Backend Configuration & Helpers
 * -------------------------------------------------------------
 * Provides PDO MySQL database connection, hardened PHP session
 * configuration, JSON response utilities, input validation, and
 * authentication/cart helper functions.
 */

declare(strict_types=1);

// =====================================================================
// DATABASE CREDENTIALS (Default XAMPP Settings — adjust if needed)
// =====================================================================
define('DB_HOST', getenv('BARCA_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('BARCA_DB_PORT') ?: '3306');
define('DB_NAME', getenv('BARCA_DB_NAME') ?: 'barcelona_store_2027');
define('DB_USER', getenv('BARCA_DB_USER') ?: 'root');
define('DB_PASS', getenv('BARCA_DB_PASS') !== false ? getenv('BARCA_DB_PASS') : '');

// =====================================================================
// STORE CONSTANTS
// =====================================================================
define('FREE_SHIPPING_THRESHOLD', 5000.00);
define('STANDARD_SHIPPING_FEE', 75.00);
define('PROMO_CODES', [
    'BARCA2027' => 0.10, // 10% off
    'CULERS15'  => 0.15, // 15% off
]);

// =====================================================================
// SECURE SESSION BOOTSTRAP
// =====================================================================
if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');

    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 7, // 7 days
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_name('BARCA2027SESSID');
    session_start();
}

// Default security headers for API responses
if (PHP_SAPI !== 'cli') {
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
}

// =====================================================================
// PDO CONNECTION SINGLETON
// =====================================================================
function getDbConnection(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        DB_HOST,
        DB_PORT,
        DB_NAME
    );

    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];

    $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    return $pdo;
}

// =====================================================================
// JSON RESPONSE HELPERS
// =====================================================================
function getCsrfToken(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function sendJson(array $payload, int $statusCode = 200): void
{
    if (PHP_SAPI !== 'cli' && !array_key_exists('csrf_token', $payload)) {
        $payload['csrf_token'] = getCsrfToken();
    }
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function sendError(string $message, int $statusCode = 400, array $errors = []): void
{
    $response = ['success' => false, 'message' => $message];
    if (!empty($errors)) {
        $response['errors'] = $errors;
    }
    sendJson($response, $statusCode);
}

function getJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST;
    }
    $decoded = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
        return $_POST;
    }
    return $decoded;
}

// =====================================================================
// SANITIZATION & REGEX VALIDATION
// =====================================================================
function cleanText(?string $value, int $maxLength = 500): string
{
    if ($value === null) {
        return '';
    }
    $trimmed = trim(strip_tags($value));
    if (function_exists('mb_substr')) {
        return mb_substr($trimmed, 0, $maxLength, 'UTF-8');
    }
    return substr($trimmed, 0, $maxLength);
}

function isValidFullName(string $name): bool
{
    return (bool) preg_match('/^[\p{L}\s\'.-]{3,120}$/u', $name);
}

function isValidEmail(string $email): bool
{
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false
        && (bool) preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', $email);
}

function isValidPassword(string $password): bool
{
    // At least 8 chars, 1 uppercase, 1 lowercase, 1 number
    return (bool) preg_match('/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/', $password);
}

function isValidPhone(string $phone): bool
{
    return (bool) preg_match('/^\+?[0-9\s\-()]{10,20}$/', $phone);
}

function isValidAddress(string $address): bool
{
    return strlen($address) >= 6 && strlen($address) <= 255;
}

function isValidQuantity(mixed $qty): bool
{
    return is_numeric($qty) && (int)$qty == $qty && (int)$qty >= 1 && (int)$qty <= 20;
}

// =====================================================================
// AUTHENTICATION HELPERS
// =====================================================================
function getCurrentUserId(): ?int
{
    return isset($_SESSION['user_id']) ? (int)$_SESSION['user_id'] : null;
}

function getCurrentUser(PDO $pdo): ?array
{
    $userId = getCurrentUserId();
    if ($userId === null) {
        return null;
    }

    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, phone, address, city, role, created_at
         FROM users WHERE id = :id AND is_active = 1 LIMIT 1'
    );
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();

    if (!$user) {
        unset($_SESSION['user_id'], $_SESSION['user_role']);
        return null;
    }
    return $user;
}

function requireAuth(PDO $pdo): array
{
    $user = getCurrentUser($pdo);
    if (!$user) {
        sendError('Authentication required. Please log in to continue.', 401);
    }
    return $user;
}

function requireAdmin(PDO $pdo): array
{
    $user = requireAuth($pdo);
    if (($user['role'] ?? '') !== 'admin') {
        sendError('Administrator access required.', 403);
    }
    return $user;
}

// =====================================================================
// CART SESSION HELPER (Persists guest & authenticated carts in MySQL)
// =====================================================================
function getOrCreateGuestToken(): string
{
    if (!empty($_SESSION['cart_token']) && is_string($_SESSION['cart_token'])) {
        return $_SESSION['cart_token'];
    }
    $token = bin2hex(random_bytes(24));
    $_SESSION['cart_token'] = $token;
    return $token;
}

function getOrCreateCartId(PDO $pdo, ?int $userId = null): int
{
    if ($userId !== null) {
        $stmt = $pdo->prepare('SELECT id FROM carts WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $row = $stmt->fetch();
        if ($row) {
            return (int)$row['id'];
        }
        $ins = $pdo->prepare('INSERT INTO carts (user_id) VALUES (:uid)');
        $ins->execute([':uid' => $userId]);
        return (int)$pdo->lastInsertId();
    }

    $token = getOrCreateGuestToken();
    $stmt = $pdo->prepare('SELECT id FROM carts WHERE session_token = :tok LIMIT 1');
    $stmt->execute([':tok' => $token]);
    $row = $stmt->fetch();
    if ($row) {
        return (int)$row['id'];
    }
    $ins = $pdo->prepare('INSERT INTO carts (session_token) VALUES (:tok)');
    $ins->execute([':tok' => $token]);
    return (int)$pdo->lastInsertId();
}

function mergeGuestCartIntoUser(PDO $pdo, int $userId): void
{
    $token = $_SESSION['cart_token'] ?? null;
    if (!$token) {
        return;
    }

    $stmt = $pdo->prepare('SELECT id FROM carts WHERE session_token = :tok LIMIT 1');
    $stmt->execute([':tok' => $token]);
    $guestCart = $stmt->fetch();
    if (!$guestCart) {
        return;
    }

    $guestCartId = (int)$guestCart['id'];
    $userCartId = getOrCreateCartId($pdo, $userId);

    $itemsStmt = $pdo->prepare(
        'SELECT product_id, size, quantity, unit_price FROM cart_items WHERE cart_id = :cid'
    );
    $itemsStmt->execute([':cid' => $guestCartId]);
    $guestItems = $itemsStmt->fetchAll();

    $upsert = $pdo->prepare(
        'INSERT INTO cart_items (cart_id, product_id, size, quantity, unit_price)
         VALUES (:cid, :pid, :size, :qty, :price)
         ON DUPLICATE KEY UPDATE quantity = LEAST(20, quantity + VALUES(quantity))'
    );

    foreach ($guestItems as $item) {
        $upsert->execute([
            ':cid'   => $userCartId,
            ':pid'   => (int)$item['product_id'],
            ':size'  => $item['size'],
            ':qty'   => (int)$item['quantity'],
            ':price' => $item['unit_price'],
        ]);
    }

    $del = $pdo->prepare('DELETE FROM carts WHERE id = :cid');
    $del->execute([':cid' => $guestCartId]);
    unset($_SESSION['cart_token']);
}

function fetchCartSummary(PDO $pdo, int $cartId): array
{
    $stmt = $pdo->prepare(
        'SELECT ci.id, ci.product_id, ci.size, ci.quantity, p.price AS unit_price,
                p.name, p.image, p.stock, p.slug, c.name AS category_name,
                (p.price * ci.quantity) AS line_total
         FROM cart_items ci
         INNER JOIN products p ON p.id = ci.product_id
         INNER JOIN categories c ON c.id = p.category_id
         WHERE ci.cart_id = :cid AND p.is_active = 1
         ORDER BY ci.added_at DESC'
    );
    $stmt->execute([':cid' => $cartId]);
    $rows = $stmt->fetchAll();

    $items = [];
    $subtotal = 0.0;
    $itemCount = 0;

    foreach ($rows as $row) {
        $qty = (int)$row['quantity'];
        $price = (float)$row['unit_price'];
        $lineTotal = round($price * $qty, 2);
        $subtotal += $lineTotal;
        $itemCount += $qty;

        $items[] = [
            'id'            => (int)$row['id'],
            'product_id'    => (int)$row['product_id'],
            'name'          => $row['name'],
            'slug'          => $row['slug'],
            'category_name' => $row['category_name'],
            'image'         => $row['image'],
            'size'          => $row['size'],
            'quantity'      => $qty,
            'stock'         => (int)$row['stock'],
            'unit_price'    => $price,
            'line_total'    => $lineTotal,
        ];
    }

    $shippingFee = ($itemCount === 0 || $subtotal >= FREE_SHIPPING_THRESHOLD)
        ? 0.0
        : STANDARD_SHIPPING_FEE;

    return [
        'items'                    => $items,
        'item_count'               => $itemCount,
        'subtotal'                 => round($subtotal, 2),
        'shipping_fee'             => $shippingFee,
        'free_shipping_threshold'  => FREE_SHIPPING_THRESHOLD,
        'total'                    => round($subtotal + $shippingFee, 2),
    ];
}

// =====================================================================
// CSRF PROTECTION: every state-changing request must echo the session token
// in the X-CSRF-Token header. Safe methods (GET, HEAD, OPTIONS) are exempt.
// =====================================================================
function requireCsrf(): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    $sent = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $expected = (string) ($_SESSION['csrf_token'] ?? '');
    if ($expected === '' || $sent === '' || !hash_equals($expected, $sent)) {
        sendJson([
            'success'     => false,
            'message'     => 'Your session has expired. Please refresh the page and try again.',
            'csrf_failed' => true,
            'csrf_token'  => getCsrfToken(),
        ], 403);
    }
}

if (PHP_SAPI !== 'cli') {
    requireCsrf();
}
