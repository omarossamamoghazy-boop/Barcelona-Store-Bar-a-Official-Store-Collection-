<?php
/**
 * BARCELONA STORE — One-Time Demo Account Password Hasher
 * ----------------------------------------------------------------
 * Sets genuine PHP bcrypt password_hash() values for the two seeded
 * demo accounts so plaintext passwords are NEVER stored in SQL or DB.
 *
 * Security: Restricted strictly to localhost requests (127.0.0.1 / ::1)
 * or CLI execution (`php database/init_demo_users.php`).
 */

declare(strict_types=1);

// Command-line only: this script must never be reachable from a web browser.
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Run this script from the command line: php database/init_demo_users.php');
}

$isCli = (PHP_SAPI === 'cli');
$remoteAddr = $_SERVER['REMOTE_ADDR'] ?? '';
$isLocal = in_array($remoteAddr, ['127.0.0.1', '::1'], true);

if (!$isCli && !$isLocal) {
    http_response_code(403);
    exit('Forbidden: This setup utility can only be run from localhost or CLI.');
}

require_once __DIR__ . '/../api/config.php';

$demoAccounts = [
    [
        'email'    => 'admin@barcaproject2027.com',
        'password' => 'BarcaAdmin@2027',
        'name'     => 'Barcelona Store Admin',
        'role'     => 'admin',
        'phone'    => '+201001234567',
        'address'  => 'Spotify Camp Nou Hub, Nasr City',
        'city'     => 'Cairo',
    ],
    [
        'email'    => 'fan@barcaproject2027.com',
        'password' => 'Culers@2027',
        'name'     => 'Yahia Mohamed',
        'role'     => 'customer',
        'phone'    => '+201123456789',
        'address'  => 'Borg El Arab, E-JUST Campus',
        'city'     => 'Alexandria',
    ],
];

$results = [];

try {
    $pdo = getDbConnection();
    $updateStmt = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE email = :email');
    $insertStmt = $pdo->prepare(
        'INSERT INTO users (full_name, email, password_hash, phone, address, city, role, is_active)
         VALUES (:name, :email, :hash, :phone, :address, :city, :role, 1)'
    );
    $checkStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email');

    foreach ($demoAccounts as $acc) {
        $hash = password_hash($acc['password'], PASSWORD_BCRYPT, ['cost' => 11]);
        $checkStmt->execute([':email' => $acc['email']]);
        if ($checkStmt->fetch()) {
            $updateStmt->execute([':hash' => $hash, ':email' => $acc['email']]);
            $results[] = "Updated bcrypt password hash for {$acc['email']} ({$acc['role']}).";
        } else {
            $insertStmt->execute([
                ':name'    => $acc['name'],
                ':email'   => $acc['email'],
                ':hash'    => $hash,
                ':phone'   => $acc['phone'],
                ':address' => $acc['address'],
                ':city'    => $acc['city'],
                ':role'    => $acc['role'],
            ]);
            $results[] = "Created demo user {$acc['email']} ({$acc['role']}) with bcrypt hash.";
        }
    }
} catch (Throwable $e) {
    $results[] = 'Database error: ' . $e->getMessage();
}

if ($isCli) {
    echo implode(PHP_EOL, $results) . PHP_EOL;
} else {
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Demo User Setup</title>';
    echo '<style>body{font-family:system-ui,sans-serif;background:#0a1628;color:#f4f6fb;padding:40px;max-width:680px;margin:auto}';
    echo '.box{background:#122240;border:1px solid #d4af37;border-radius:12px;padding:24px}code{color:#f5c542}a{color:#4da3ff}</style></head><body>';
    echo '<div class="box"><h1>Barcelona Store — Demo Accounts Ready</h1><ul>';
    foreach ($results as $line) {
        echo '<li>' . htmlspecialchars($line, ENT_QUOTES, 'UTF-8') . '</li>';
    }
    echo '</ul><p><strong>Admin:</strong> <code>admin@barcaproject2027.com</code> / <code>BarcaAdmin@2027</code><br>';
    echo '<strong>Customer:</strong> <code>fan@barcaproject2027.com</code> / <code>Culers@2027</code></p>';
    echo '<p><a href="../login.html">Go to Login Page &rarr;</a></p></div></body></html>';
}
