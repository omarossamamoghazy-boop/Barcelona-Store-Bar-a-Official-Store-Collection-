<?php
/**
 * BARCELONA STORE — Newsletter Subscription API
 * Endpoint: POST { email }
 */

declare(strict_types=1);
require_once __DIR__ . '/config.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    sendError('Method not allowed.', 405);
}

$data  = getJsonInput();
$email = strtolower(cleanText($data['email'] ?? '', 150));

if (!isValidEmail($email)) {
    sendError('Please enter a valid email address.', 422, ['email' => 'Invalid email format.']);
}

try {
    $pdo = getDbConnection();
    $ins = $pdo->prepare(
        'INSERT IGNORE INTO newsletter_subscribers (email) VALUES (:email)'
    );
    $ins->execute([':email' => $email]);

    $already = $ins->rowCount() === 0;
    sendJson([
        'success' => true,
        'message' => $already
            ? 'You are already subscribed to Barcelona Store drops!'
            : 'Welcome to the Culers Club! You will get early access to 2027 drops.',
    ], $already ? 200 : 201);
} catch (Throwable $e) {
    sendError('Service temporarily unavailable. Please try again shortly.', 503);
}
