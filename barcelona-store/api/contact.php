<?php
/**
 * BARCELONA STORE — Contact Messages API
 * Endpoints:
 *   POST        -> Submit validated contact inquiry
 *   GET         -> Admin: list all contact messages
 *   PUT ?id=1   -> Admin: update message status (new|read|replied)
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
    if ($method === 'POST') {
        $data    = getJsonInput();
        $name    = cleanText($data['full_name'] ?? '', 120);
        $email   = strtolower(cleanText($data['email'] ?? '', 150));
        $phone   = cleanText($data['phone'] ?? '', 25);
        $subject = cleanText($data['subject'] ?? '', 150);
        $message = cleanText($data['message'] ?? '', 2000);

        $errors = [];
        if (!isValidFullName($name)) {
            $errors['full_name'] = 'Please enter your full name (3–120 letters).';
        }
        if (!isValidEmail($email)) {
            $errors['email'] = 'Please enter a valid email address.';
        }
        if ($phone !== '' && !isValidPhone($phone)) {
            $errors['phone'] = 'Please enter a valid phone number.';
        }
        if (strlen($subject) < 3) {
            $errors['subject'] = 'Subject must be at least 3 characters.';
        }
        if (strlen($message) < 10) {
            $errors['message'] = 'Message must be at least 10 characters.';
        }
        if (!empty($errors)) {
            sendError('Please fix the validation errors before sending.', 422, $errors);
        }

        $ins = $pdo->prepare(
            'INSERT INTO contact_messages (full_name, email, phone, subject, message, status)
             VALUES (:name, :email, :phone, :subject, :message, :status)'
        );
        $ins->execute([
            ':name'    => $name,
            ':email'   => $email,
            ':phone'   => $phone !== '' ? $phone : null,
            ':subject' => $subject,
            ':message' => $message,
            ':status'  => 'new',
        ]);

        sendJson([
            'success' => true,
            'message' => 'Your message has been received! Our support team will reply within 24 hours.',
            'id'      => (int)$pdo->lastInsertId(),
        ], 201);
    }

    if ($method === 'GET') {
        requireAdmin($pdo);
        $stmt = $pdo->query(
            'SELECT id, full_name, email, phone, subject, message, status, created_at
             FROM contact_messages ORDER BY created_at DESC'
        );
        sendJson(['success' => true, 'messages' => $stmt->fetchAll()]);
    }

    if ($method === 'PUT') {
        requireAdmin($pdo);
        $id = (int)($_GET['id'] ?? 0);
        $data = getJsonInput();
        $status = cleanText($data['status'] ?? 'read', 20);
        if ($id <= 0 || !in_array($status, ['new', 'read', 'replied'], true)) {
            sendError('Invalid message ID or status.', 422);
        }
        $upd = $pdo->prepare('UPDATE contact_messages SET status = :st WHERE id = :id');
        $upd->execute([':st' => $status, ':id' => $id]);
        sendJson(['success' => true, 'message' => 'Message status updated.']);
    }

    sendError('Method not allowed.', 405);
} catch (Throwable $e) {
    sendError('Unable to process contact request.', 500);
}
