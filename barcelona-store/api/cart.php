<?php
/**
 * BARCELONA STORE — Shopping Cart API (MySQL Backed)
 * Endpoints:
 *   GET                -> Return current cart items, subtotal, shipping, total
 *   POST               -> Add item { product_id, size, quantity }
 *   PUT                -> Update quantity { item_id, quantity }
 *   DELETE ?item_id=1  -> Remove single item
 *   DELETE ?clear=1    -> Clear entire cart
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
    $userId = getCurrentUserId();
    $cartId = getOrCreateCartId($pdo, $userId);

    if ($method === 'GET') {
        sendJson(['success' => true, 'cart' => fetchCartSummary($pdo, $cartId)]);
    }

    if ($method === 'POST') {
        $data      = getJsonInput();
        $productId = (int)($data['product_id'] ?? 0);
        $size      = strtoupper(cleanText($data['size'] ?? '', 10));
        $quantity  = $data['quantity'] ?? 1;

        $allowedSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
        if ($productId <= 0) {
            sendError('Invalid product selected.', 422);
        }
        if (!in_array($size, $allowedSizes, true)) {
            sendError('Please select a valid size (S, M, L, XL, or XXL).', 422, [
                'size' => 'Valid size required.',
            ]);
        }
        if (!isValidQuantity($quantity)) {
            sendError('Quantity must be a whole number between 1 and 20.', 422, [
                'quantity' => 'Enter a quantity from 1 to 20.',
            ]);
        }
        $qty = (int)$quantity;

        // Fetch verified product from DB
        $pStmt = $pdo->prepare('SELECT id, name, price, stock FROM products WHERE id = :id AND is_active = 1 LIMIT 1');
        $pStmt->execute([':id' => $productId]);
        $product = $pStmt->fetch();
        if (!$product) {
            sendError('Product not found or unavailable.', 404);
        }
        if ((int)$product['stock'] < $qty) {
            sendError("Only {$product['stock']} units left in stock.", 409);
        }

        $upsert = $pdo->prepare(
            'INSERT INTO cart_items (cart_id, product_id, size, quantity, unit_price)
             VALUES (:cid, :pid, :size, :qty, :price)
             ON DUPLICATE KEY UPDATE
                quantity = LEAST(20, LEAST(:max_stock, quantity + :qty_add)),
                unit_price = :price_upd'
        );
        $upsert->execute([
            ':cid'       => $cartId,
            ':pid'       => $productId,
            ':size'      => $size,
            ':qty'       => $qty,
            ':price'     => (float)$product['price'],
            ':max_stock' => (int)$product['stock'],
            ':qty_add'   => $qty,
            ':price_upd' => (float)$product['price'],
        ]);

        sendJson([
            'success' => true,
            'message' => "{$product['name']} ({$size}) added to your cart!",
            'cart'    => fetchCartSummary($pdo, $cartId),
        ], 201);
    }

    if ($method === 'PUT') {
        $data     = getJsonInput();
        $itemId   = (int)($data['item_id'] ?? 0);
        $quantity = $data['quantity'] ?? 1;

        if ($itemId <= 0 || !isValidQuantity($quantity)) {
            sendError('Valid cart item ID and quantity (1–20) are required.', 422);
        }
        $qty = (int)$quantity;

        $check = $pdo->prepare(
            'SELECT ci.id, p.stock FROM cart_items ci
             INNER JOIN products p ON p.id = ci.product_id
             WHERE ci.id = :id AND ci.cart_id = :cid LIMIT 1'
        );
        $check->execute([':id' => $itemId, ':cid' => $cartId]);
        $row = $check->fetch();
        if (!$row) {
            sendError('Cart item not found.', 404);
        }
        if ($qty > (int)$row['stock']) {
            sendError("Only {$row['stock']} units available in stock.", 409);
        }

        $upd = $pdo->prepare('UPDATE cart_items SET quantity = :qty WHERE id = :id AND cart_id = :cid');
        $upd->execute([':qty' => $qty, ':id' => $itemId, ':cid' => $cartId]);

        sendJson([
            'success' => true,
            'message' => 'Cart quantity updated.',
            'cart'    => fetchCartSummary($pdo, $cartId),
        ]);
    }

    if ($method === 'DELETE') {
        if (!empty($_GET['clear'])) {
            $del = $pdo->prepare('DELETE FROM cart_items WHERE cart_id = :cid');
            $del->execute([':cid' => $cartId]);
            sendJson([
                'success' => true,
                'message' => 'Your cart has been cleared.',
                'cart'    => fetchCartSummary($pdo, $cartId),
            ]);
        }

        $itemId = (int)($_GET['item_id'] ?? 0);
        if ($itemId <= 0) {
            sendError('Cart item ID is required.', 400);
        }
        $del = $pdo->prepare('DELETE FROM cart_items WHERE id = :id AND cart_id = :cid');
        $del->execute([':id' => $itemId, ':cid' => $cartId]);

        sendJson([
            'success' => true,
            'message' => 'Item removed from cart.',
            'cart'    => fetchCartSummary($pdo, $cartId),
        ]);
    }

    sendError('Method not allowed.', 405);
} catch (Throwable $e) {
    sendError('Unable to update shopping cart.', 500);
}
