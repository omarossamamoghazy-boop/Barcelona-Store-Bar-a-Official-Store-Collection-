<?php
/**
 * BARCELONA STORE — Orders & Checkout API
 * Endpoints:
 *   POST              -> Create order from DB cart (transaction + stock check)
 *   GET               -> Authenticated user's order history (or all orders for admin with ?scope=admin)
 *   PUT ?id=1         -> Admin: update order status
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
        $user = requireAuth($pdo);
        $isAdminScope = (($_GET['scope'] ?? '') === 'admin' && $user['role'] === 'admin');

        if ($isAdminScope) {
            $stmt = $pdo->query(
                'SELECT id, order_number, user_id, customer_name, customer_email, customer_phone,
                        shipping_address, city, payment_method, subtotal, shipping_fee, discount, total, status, created_at
                 FROM orders ORDER BY created_at DESC'
            );
            $orders = $stmt->fetchAll();
        } else {
            $stmt = $pdo->prepare(
                'SELECT id, order_number, customer_name, customer_email, customer_phone,
                        shipping_address, city, payment_method, subtotal, shipping_fee, discount, total, status, created_at
                 FROM orders WHERE user_id = :uid ORDER BY created_at DESC'
            );
            $stmt->execute([':uid' => (int)$user['id']]);
            $orders = $stmt->fetchAll();
        }

        $itemsStmt = $pdo->prepare(
            'SELECT product_id, product_name, size, quantity, unit_price, subtotal
             FROM order_items WHERE order_id = :oid'
        );

        foreach ($orders as &$order) {
            $itemsStmt->execute([':oid' => (int)$order['id']]);
            $order['items'] = $itemsStmt->fetchAll();
        }

        sendJson(['success' => true, 'orders' => $orders]);
    }

    if ($method === 'POST') {
        $data = getJsonInput();
        $userId = getCurrentUserId();

        $customerName  = cleanText($data['customer_name'] ?? '', 120);
        $customerEmail = strtolower(cleanText($data['customer_email'] ?? '', 150));
        $customerPhone = cleanText($data['customer_phone'] ?? '', 25);
        $address       = cleanText($data['shipping_address'] ?? '', 255);
        $city          = cleanText($data['city'] ?? 'Cairo', 80);
        $notes         = cleanText($data['notes'] ?? '', 500);
        $paymentMethod = cleanText($data['payment_method'] ?? 'cod', 30);
        $promoCode     = strtoupper(cleanText($data['promo_code'] ?? '', 30));

        $errors = [];
        if (!isValidFullName($customerName)) {
            $errors['customer_name'] = 'Please enter a valid full name (3–120 letters).';
        }
        if (!isValidEmail($customerEmail)) {
            $errors['customer_email'] = 'Please enter a valid email address.';
        }
        if (!isValidPhone($customerPhone)) {
            $errors['customer_phone'] = 'Please enter a valid phone number.';
        }
        if (!isValidAddress($address)) {
            $errors['shipping_address'] = 'Shipping address must be at least 6 characters.';
        }
        if (!in_array($paymentMethod, ['cod', 'card', 'vodafone_cash'], true)) {
            $errors['payment_method'] = 'Invalid payment method selected.';
        }
        if (!empty($errors)) {
            sendError('Please review your checkout details.', 422, $errors);
        }

        $cartId = getOrCreateCartId($pdo, $userId);
        $cart = fetchCartSummary($pdo, $cartId);
        if (empty($cart['items'])) {
            sendError('Your cart is empty. Add products before checking out.', 400);
        }

        // Compute discount securely server-side
        $subtotal = (float)$cart['subtotal'];
        $discount = 0.0;
        if ($promoCode !== '' && array_key_exists($promoCode, PROMO_CODES)) {
            $discount = round($subtotal * PROMO_CODES[$promoCode], 2);
        }
        $afterDiscount = max(0.0, $subtotal - $discount);
        $shippingFee = $afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0.0 : STANDARD_SHIPPING_FEE;
        $total = round($afterDiscount + $shippingFee, 2);

        $orderNumber = 'FCB-2027-' . strtoupper(bin2hex(random_bytes(3)));

        $pdo->beginTransaction();

        $stockCheck = $pdo->prepare('SELECT stock FROM products WHERE id = :id FOR UPDATE');
        $stockDec   = $pdo->prepare('UPDATE products SET stock = stock - :qty WHERE id = :id');

        foreach ($cart['items'] as $item) {
            $stockCheck->execute([':id' => $item['product_id']]);
            $pRow = $stockCheck->fetch();
            if (!$pRow || (int)$pRow['stock'] < (int)$item['quantity']) {
                $pdo->rollBack();
                sendError("Insufficient stock for {$item['name']}.", 409);
            }
        }

        $orderIns = $pdo->prepare(
            'INSERT INTO orders
             (order_number, user_id, customer_name, customer_email, customer_phone,
              shipping_address, city, notes, payment_method, subtotal, shipping_fee, discount, total, status)
             VALUES
             (:num, :uid, :name, :email, :phone, :addr, :city, :notes, :pay, :sub, :ship, :disc, :total, :status)'
        );
        $orderIns->execute([
            ':num'    => $orderNumber,
            ':uid'    => $userId,
            ':name'   => $customerName,
            ':email'  => $customerEmail,
            ':phone'  => $customerPhone,
            ':addr'   => $address,
            ':city'   => $city,
            ':notes'  => $notes !== '' ? $notes : null,
            ':pay'    => $paymentMethod,
            ':sub'    => $subtotal,
            ':ship'   => $shippingFee,
            ':disc'   => $discount,
            ':total'  => $total,
            ':status' => 'confirmed',
        ]);
        $orderId = (int)$pdo->lastInsertId();

        $itemIns = $pdo->prepare(
            'INSERT INTO order_items
             (order_id, product_id, product_name, size, quantity, unit_price, subtotal)
             VALUES (:oid, :pid, :pname, :size, :qty, :price, :sub)'
        );

        foreach ($cart['items'] as $item) {
            $itemIns->execute([
                ':oid'   => $orderId,
                ':pid'   => $item['product_id'],
                ':pname' => $item['name'],
                ':size'  => $item['size'],
                ':qty'   => $item['quantity'],
                ':price' => $item['unit_price'],
                ':sub'   => $item['line_total'],
            ]);
            $stockDec->execute([':qty' => $item['quantity'], ':id' => $item['product_id']]);
        }

        // Clear cart
        $clearCart = $pdo->prepare('DELETE FROM cart_items WHERE cart_id = :cid');
        $clearCart->execute([':cid' => $cartId]);

        $pdo->commit();

        sendJson([
            'success' => true,
            'message' => 'Order confirmed! Thank you for supporting FC Barcelona.',
            'order'   => [
                'id'           => $orderId,
                'order_number' => $orderNumber,
                'subtotal'     => $subtotal,
                'discount'     => $discount,
                'shipping_fee' => $shippingFee,
                'total'        => $total,
                'status'       => 'confirmed',
                'items'        => $cart['items'],
            ],
        ], 201);
    }

    if ($method === 'PUT') {
        requireAdmin($pdo);
        $orderId = (int)($_GET['id'] ?? 0);
        $data = getJsonInput();
        $status = cleanText($data['status'] ?? '', 30);
        $allowed = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

        if ($orderId <= 0 || !in_array($status, $allowed, true)) {
            sendError('Invalid order ID or status.', 422);
        }
        $upd = $pdo->prepare('UPDATE orders SET status = :st WHERE id = :id');
        $upd->execute([':st' => $status, ':id' => $orderId]);

        sendJson(['success' => true, 'message' => 'Order status updated.']);
    }

    sendError('Method not allowed.', 405);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendError('Unable to process order request.', 500);
}
