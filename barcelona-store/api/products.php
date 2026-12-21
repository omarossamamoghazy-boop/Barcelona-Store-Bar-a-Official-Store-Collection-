<?php
/**
 * BARCELONA STORE — Products & Categories API
 * Endpoints:
 *   GET  ?action=categories    -> List all categories with product counts
 *   GET  ?id=1                 -> Single product details with rating stats
 *   GET  (filters)             -> ?category=&search=&player=&min_price=&max_price=
 *                                 &featured=1&bestseller=1&new=1&sort=price_asc|price_desc|name_asc|newest
 *   POST                       -> Admin: create product
 *   PUT  ?id=1                 -> Admin: update product
 *   DELETE ?id=1               -> Admin: soft-delete product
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

function formatProductRow(array $row): array
{
    $sizes = array_values(array_filter(array_map('trim', explode(',', (string)($row['sizes'] ?? 'S,M,L,XL')))));
    return [
        'id'                => (int)$row['id'],
        'category_id'       => (int)$row['category_id'],
        'category'          => $row['category_name'],
        'category_slug'     => $row['category_slug'],
        'sku'               => $row['sku'],
        'name'              => $row['name'],
        'slug'              => $row['slug'],
        'short_description' => $row['short_description'],
        'description'       => $row['description'],
        'price'             => (float)$row['price'],
        'original_price'    => $row['original_price'] !== null ? (float)$row['original_price'] : null,
        'image'             => $row['image'],
        'hover_image'       => $row['hover_image'],
        'player_name'       => $row['player_name'],
        'badge'             => $row['badge'],
        'stock'             => (int)$row['stock'],
        'sizes'             => $sizes,
        'is_featured'       => (bool)$row['is_featured'],
        'is_bestseller'     => (bool)$row['is_bestseller'],
        'is_new_arrival'    => (bool)$row['is_new_arrival'],
        'avg_rating'        => isset($row['avg_rating']) ? round((float)$row['avg_rating'], 1) : 0.0,
        'review_count'      => isset($row['review_count']) ? (int)$row['review_count'] : 0,
    ];
}

try {
    if ($method === 'GET') {
        // Categories listing
        if ($action === 'categories') {
            $stmt = $pdo->query(
                'SELECT c.id, c.slug, c.name, c.description, c.image, COUNT(p.id) AS product_count
                 FROM categories c
                 LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
                 GROUP BY c.id
                 ORDER BY c.display_order ASC, c.name ASC'
            );
            sendJson(['success' => true, 'categories' => $stmt->fetchAll()]);
        }

        // Single product by ID
        if (isset($_GET['id']) && $_GET['id'] !== '') {
            $id = (int)$_GET['id'];
            $stmt = $pdo->prepare(
                'SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                        COALESCE(AVG(r.rating), 0) AS avg_rating,
                        COUNT(r.id) AS review_count
                 FROM products p
                 INNER JOIN categories c ON c.id = p.category_id
                 LEFT JOIN reviews r ON r.product_id = p.id AND r.is_approved = 1
                 WHERE p.id = :id AND p.is_active = 1
                 GROUP BY p.id
                 LIMIT 1'
            );
            $stmt->execute([':id' => $id]);
            $row = $stmt->fetch();
            if (!$row) {
                sendError('Product not found.', 404);
            }
            sendJson(['success' => true, 'product' => formatProductRow($row)]);
        }

        // Filtered product list
        $where = ['p.is_active = 1'];
        $params = [];

        if (!empty($_GET['category']) && $_GET['category'] !== 'all') {
            $where[] = 'c.slug = :category';
            $params[':category'] = cleanText((string)$_GET['category'], 60);
        }
        if (!empty($_GET['search'])) {
            $search = '%' . cleanText((string)$_GET['search'], 100) . '%';
            $where[] = '(p.name LIKE :s1 OR p.short_description LIKE :s2 OR p.player_name LIKE :s3 OR c.name LIKE :s4)';
            $params[':s1'] = $search;
            $params[':s2'] = $search;
            $params[':s3'] = $search;
            $params[':s4'] = $search;
        }
        if (!empty($_GET['player'])) {
            $where[] = 'p.player_name = :player';
            $params[':player'] = cleanText((string)$_GET['player'], 80);
        }
        if (isset($_GET['min_price']) && is_numeric($_GET['min_price'])) {
            $where[] = 'p.price >= :min_price';
            $params[':min_price'] = (float)$_GET['min_price'];
        }
        if (isset($_GET['max_price']) && is_numeric($_GET['max_price'])) {
            $where[] = 'p.price <= :max_price';
            $params[':max_price'] = (float)$_GET['max_price'];
        }
        if (!empty($_GET['featured'])) {
            $where[] = 'p.is_featured = 1';
        }
        if (!empty($_GET['bestseller'])) {
            $where[] = 'p.is_bestseller = 1';
        }
        if (!empty($_GET['new'])) {
            $where[] = 'p.is_new_arrival = 1';
        }

        $sortMap = [
            'price_asc'  => 'p.price ASC',
            'price_desc' => 'p.price DESC',
            'name_asc'   => 'p.name ASC',
            'category'   => 'c.display_order ASC, p.name ASC',
            'newest'     => 'p.is_new_arrival DESC, p.id DESC',
            'featured'   => 'p.is_featured DESC, p.is_bestseller DESC, p.id ASC',
        ];
        $sortKey = $_GET['sort'] ?? 'featured';
        $orderBy = $sortMap[$sortKey] ?? $sortMap['featured'];

        $sql = 'SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                       COALESCE(AVG(r.rating), 0) AS avg_rating,
                       COUNT(r.id) AS review_count
                FROM products p
                INNER JOIN categories c ON c.id = p.category_id
                LEFT JOIN reviews r ON r.product_id = p.id AND r.is_approved = 1
                WHERE ' . implode(' AND ', $where) . '
                GROUP BY p.id
                ORDER BY ' . $orderBy;

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        sendJson([
            'success'  => true,
            'count'    => count($rows),
            'products' => array_map('formatProductRow', $rows),
        ]);
    }

    // ADMIN CRUD OPERATIONS
    if ($method === 'POST') {
        requireAdmin($pdo);
        $data = getJsonInput();

        $name       = cleanText($data['name'] ?? '', 160);
        $sku        = strtoupper(cleanText($data['sku'] ?? ('FCB-27-' . random_int(100, 999)), 40));
        $categoryId = (int)($data['category_id'] ?? 1);
        $price      = (float)($data['price'] ?? 0);
        $origPrice  = isset($data['original_price']) && $data['original_price'] !== '' ? (float)$data['original_price'] : null;
        $shortDesc  = cleanText($data['short_description'] ?? '', 255);
        $desc       = cleanText($data['description'] ?? $shortDesc, 2000);
        $image      = cleanText($data['image'] ?? 'assets/images/basic.jpg', 255);
        $player     = cleanText($data['player_name'] ?? '', 80);
        $badge      = cleanText($data['badge'] ?? 'NEW', 30);
        $stock      = max(0, (int)($data['stock'] ?? 20));
        $sizes      = cleanText($data['sizes'] ?? 'S,M,L,XL', 60);

        if (strlen($name) < 3 || $price <= 0) {
            sendError('Valid product name and positive price are required.', 422);
        }

        $slug = strtolower((string)preg_replace('/[^a-zA-Z0-9]+/', '-', $name)) . '-' . random_int(10, 99);

        $stmt = $pdo->prepare(
            'INSERT INTO products
             (category_id, sku, name, slug, short_description, description, price, original_price,
              image, player_name, badge, stock, sizes, is_featured, is_new_arrival, is_active)
             VALUES
             (:cat, :sku, :name, :slug, :short_desc, :desc, :price, :orig_price,
              :image, :player, :badge, :stock, :sizes, :featured, 1, 1)'
        );
        $stmt->execute([
            ':cat'        => $categoryId,
            ':sku'        => $sku,
            ':name'       => $name,
            ':slug'       => $slug,
            ':short_desc' => $shortDesc ?: $name,
            ':desc'       => $desc ?: $name,
            ':price'      => $price,
            ':orig_price' => $origPrice,
            ':image'      => $image,
            ':player'     => $player !== '' ? $player : null,
            ':badge'      => $badge !== '' ? $badge : null,
            ':stock'      => $stock,
            ':sizes'      => $sizes,
            ':featured'   => !empty($data['is_featured']) ? 1 : 0,
        ]);

        sendJson([
            'success' => true,
            'message' => 'Product added successfully.',
            'id'      => (int)$pdo->lastInsertId(),
        ], 201);
    }

    if ($method === 'PUT') {
        requireAdmin($pdo);
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) {
            sendError('Valid product ID required.', 400);
        }
        $data = getJsonInput();
        $name  = cleanText($data['name'] ?? '', 160);
        $price = (float)($data['price'] ?? 0);
        $stock = max(0, (int)($data['stock'] ?? 0));
        $badge = cleanText($data['badge'] ?? '', 30);

        if (strlen($name) < 3 || $price <= 0) {
            sendError('Valid name and positive price required.', 422);
        }

        $stmt = $pdo->prepare(
            'UPDATE products SET name = :name, price = :price, stock = :stock, badge = :badge
             WHERE id = :id'
        );
        $stmt->execute([
            ':name'  => $name,
            ':price' => $price,
            ':stock' => $stock,
            ':badge' => $badge !== '' ? $badge : null,
            ':id'    => $id,
        ]);

        sendJson(['success' => true, 'message' => 'Product updated successfully.']);
    }

    if ($method === 'DELETE') {
        requireAdmin($pdo);
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) {
            sendError('Valid product ID required.', 400);
        }
        $stmt = $pdo->prepare('UPDATE products SET is_active = 0 WHERE id = :id');
        $stmt->execute([':id' => $id]);
        sendJson(['success' => true, 'message' => 'Product archived successfully.']);
    }

    sendError('Method not allowed.', 405);
} catch (Throwable $e) {
    sendError('Failed to process product request.', 500);
}
