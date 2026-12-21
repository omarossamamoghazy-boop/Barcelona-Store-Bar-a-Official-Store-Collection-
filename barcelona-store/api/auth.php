<?php
/**
 * BARCELONA STORE — Authentication & Profile API
 * Endpoints:
 *   GET  ?action=me             -> Current session user
 *   POST ?action=register       -> Create customer account (bcrypt)
 *   POST ?action=login          -> Authenticate user & merge guest cart
 *   POST ?action=logout         -> Destroy session securely
 *   POST ?action=update_profile -> Update name, phone, address, city
 */

declare(strict_types=1);
require_once __DIR__ . '/config.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

try {
    $pdo = getDbConnection();
} catch (Throwable $e) {
    sendError('Service temporarily unavailable. Please try again shortly.', 503);
}

try {
    switch ($action) {
        case 'me':
            $user = getCurrentUser($pdo);
            sendJson([
                'success'       => true,
                'authenticated' => $user !== null,
                'user'          => $user,
            ]);
            break;

        case 'register':
            if ($method !== 'POST') {
                sendError('Method not allowed.', 405);
            }
            $data = getJsonInput();
            $fullName = cleanText($data['full_name'] ?? '', 120);
            $email    = strtolower(cleanText($data['email'] ?? '', 150));
            $password = (string)($data['password'] ?? '');
            $confirm  = (string)($data['confirm_password'] ?? $password);
            $phone    = cleanText($data['phone'] ?? '', 25);
            $address  = cleanText($data['address'] ?? '', 255);
            $city     = cleanText($data['city'] ?? 'Cairo', 80);

            $errors = [];
            if (!isValidFullName($fullName)) {
                $errors['full_name'] = 'Full name must be 3–120 letters only.';
            }
            if (!isValidEmail($email)) {
                $errors['email'] = 'Please enter a valid email address.';
            }
            if (!isValidPassword($password)) {
                $errors['password'] = 'Password must be at least 8 characters with uppercase, lowercase, and a number.';
            }
            if ($password !== $confirm) {
                $errors['confirm_password'] = 'Passwords do not match.';
            }
            if ($phone !== '' && !isValidPhone($phone)) {
                $errors['phone'] = 'Please enter a valid phone number (e.g., +20 100 123 4567).';
            }
            if ($address !== '' && !isValidAddress($address)) {
                $errors['address'] = 'Address must be at least 6 characters.';
            }
            if (!empty($errors)) {
                sendError('Please fix the highlighted validation errors.', 422, $errors);
            }

            // Duplicate email check
            $check = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
            $check->execute([':email' => $email]);
            if ($check->fetch()) {
                sendError('An account with this email already exists.', 409, [
                    'email' => 'This email is already registered.',
                ]);
            }

            $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 11]);
            $insert = $pdo->prepare(
                'INSERT INTO users (full_name, email, password_hash, phone, address, city, role, is_active)
                 VALUES (:name, :email, :hash, :phone, :address, :city, :role, 1)'
            );
            $insert->execute([
                ':name'    => $fullName,
                ':email'   => $email,
                ':hash'    => $hash,
                ':phone'   => $phone !== '' ? $phone : null,
                ':address' => $address !== '' ? $address : null,
                ':city'    => $city !== '' ? $city : 'Cairo',
                ':role'    => 'customer',
            ]);

            $userId = (int)$pdo->lastInsertId();
            session_regenerate_id(true);
            $_SESSION['user_id'] = $userId;
            $_SESSION['user_role'] = 'customer';
            mergeGuestCartIntoUser($pdo, $userId);

            sendJson([
                'success' => true,
                'message' => 'Welcome to Barcelona Store! Your account has been created.',
                'user'    => getCurrentUser($pdo),
            ], 201);
            break;

        case 'login':
            if ($method !== 'POST') {
                sendError('Method not allowed.', 405);
            }
            $data = getJsonInput();
            $email    = strtolower(cleanText($data['email'] ?? '', 150));
            $password = (string)($data['password'] ?? '');

            $errors = [];
            if (!isValidEmail($email)) {
                $errors['email'] = 'Please enter a valid email address.';
            }
            if ($password === '') {
                $errors['password'] = 'Password is required.';
            }
            if (!empty($errors)) {
                sendError('Please enter valid login credentials.', 422, $errors);
            }

            $stmt = $pdo->prepare(
                'SELECT id, full_name, email, password_hash, role, is_active
                 FROM users WHERE email = :email LIMIT 1'
            );
            $stmt->execute([':email' => $email]);
            $user = $stmt->fetch();

            if (!$user || (int)$user['is_active'] !== 1) {
                sendError('Invalid email or password.', 401);
            }

            if ($user['password_hash'] === '!RUN_INIT_DEMO_USERS_PHP!') {
                sendError('This demo account is not available yet. Please create a new account.', 403);
            }

            if (!password_verify($password, $user['password_hash'])) {
                sendError('Invalid email or password.', 401);
            }

            session_regenerate_id(true);
            $_SESSION['user_id'] = (int)$user['id'];
            $_SESSION['user_role'] = $user['role'];
            mergeGuestCartIntoUser($pdo, (int)$user['id']);

            sendJson([
                'success' => true,
                'message' => 'Login successful! Visca el Barça!',
                'user'    => getCurrentUser($pdo),
            ]);
            break;

        case 'logout':
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                $params = session_get_cookie_params();
                setcookie(
                    session_name(),
                    '',
                    time() - 42000,
                    $params['path'],
                    $params['domain'],
                    $params['secure'],
                    $params['httponly']
                );
            }
            session_destroy();
            sendJson([
                'success' => true,
                'message' => 'You have been logged out safely.',
            ]);
            break;

        case 'update_profile':
            if ($method !== 'POST' && $method !== 'PUT') {
                sendError('Method not allowed.', 405);
            }
            $user = requireAuth($pdo);
            $data = getJsonInput();

            $fullName = cleanText($data['full_name'] ?? $user['full_name'], 120);
            $phone    = cleanText($data['phone'] ?? '', 25);
            $address  = cleanText($data['address'] ?? '', 255);
            $city     = cleanText($data['city'] ?? 'Cairo', 80);

            $errors = [];
            if (!isValidFullName($fullName)) {
                $errors['full_name'] = 'Full name must be 3–120 letters only.';
            }
            if ($phone !== '' && !isValidPhone($phone)) {
                $errors['phone'] = 'Please enter a valid phone number.';
            }
            if ($address !== '' && !isValidAddress($address)) {
                $errors['address'] = 'Address must be at least 6 characters.';
            }
            if (!empty($errors)) {
                sendError('Validation failed.', 422, $errors);
            }

            $stmt = $pdo->prepare(
                'UPDATE users SET full_name = :name, phone = :phone, address = :address, city = :city
                 WHERE id = :id'
            );
            $stmt->execute([
                ':name'    => $fullName,
                ':phone'   => $phone !== '' ? $phone : null,
                ':address' => $address !== '' ? $address : null,
                ':city'    => $city !== '' ? $city : 'Cairo',
                ':id'      => (int)$user['id'],
            ]);

            sendJson([
                'success' => true,
                'message' => 'Profile updated successfully.',
                'user'    => getCurrentUser($pdo),
            ]);
            break;

        default:
            sendError('Invalid authentication action.', 400);
    }
} catch (Throwable $e) {
    sendError('An unexpected server error occurred.', 500);
}
