<?php
/**
 * BARCELONA STORE — Customer Reviews API
 * Endpoints:
 *   GET ?product_id=1  -> Reviews for a specific product
 *   GET ?featured=1    -> Featured reviews for homepage
 *   POST               -> Submit a new product review
 */

declare(strict_types=1);
require_once __DIR__ . '/config.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = getDbConnection();
} catch (Throwable $e) {
    sendError('Service temporarily unavailable. Please try again shortly.', 503);
}

try {
    if ($method === 'GET') {
        if (!empty($_GET['featured'])) {
            $stmt = $pdo->query(
                'SELECT r.id, r.product_id, r.reviewer_name, r.rating, r.comment, r.created_at,
                        p.name AS product_name
                 FROM reviews r
                 INNER JOIN products p ON p.id = r.product_id
                 WHERE r.is_approved = 1 AND r.is_featured = 1
                 ORDER BY r.created_at DESC
                 LIMIT 6'
            );
            sendJson(['success' => true, 'reviews' => $stmt->fetchAll()]);
        }

        $productId = (int)($_GET['product_id'] ?? 0);
        if ($productId <= 0) {
            sendError('Valid product_id is required.', 400);
        }

        $stmt = $pdo->prepare(
            'SELECT id, product_id, reviewer_name, rating, comment, created_at
             FROM reviews
             WHERE product_id = :pid AND is_approved = 1
             ORDER BY created_at DESC'
        );
        $stmt->execute([':pid' => $productId]);
        sendJson(['success' => true, 'reviews' => $stmt->fetchAll()]);
    }

    if ($method === 'POST') {
        $data = getJsonInput();
        $productId    = (int)($data['product_id'] ?? 0);
        $reviewerName = cleanText($data['reviewer_name'] ?? '', 120);
        $rating       = (int)($data['rating'] ?? 0);
        $comment      = cleanText($data['comment'] ?? '', 800);

        $errors = [];
        if ($productId <= 0) {
            $errors['product_id'] = 'Invalid product.';
        }
        if (!isValidFullName($reviewerName)) {
            $errors['reviewer_name'] = 'Please enter a valid name (3–120 letters).';
        }
        if ($rating < 1 || $rating > 5) {
            $errors['rating'] = 'Please select a star rating between 1 and 5.';
        }
        if (strlen($comment) < 8) {
            $errors['comment'] = 'Review comment must be at least 8 characters.';
        }
        if (!empty($errors)) {
            sendError('Please check your review fields.', 422, $errors);
        }

        $chk = $pdo->prepare('SELECT id FROM products WHERE id = :id AND is_active = 1 LIMIT 1');
        $chk->execute([':id' => $productId]);
        if (!$chk->fetch()) {
            sendError('Product not found.', 404);
        }

        $ins = $pdo->prepare(
            'INSERT INTO reviews (product_id, user_id, reviewer_name, rating, comment, is_featured, is_approved)
             VALUES (:pid, :uid, :name, :rating, :comment, 0, 1)'
        );
        $ins->execute([
            ':pid'     => $productId,
            ':uid'     => getCurrentUserId(),
            ':name'    => $reviewerName,
            ':rating'  => $rating,
            ':comment' => $comment,
        ]);

        sendJson([
            'success' => true,
            'message' => 'Thank you! Your review has been published.',
            'id'      => (int)$pdo->lastInsertId(),
        ], 201);
    }

    sendError('Method not allowed.', 405);
} catch (Throwable $e) {
    sendError('Unable to process reviews request.', 500);
}
