<?php
/**
 * BARCELONA STORE — Live XML Catalog Feed
 * Generates valid application/xml directly from the MySQL products
 * table to demonstrate XML data interchange for CNC111 Phase II.
 */

declare(strict_types=1);
require_once __DIR__ . '/config.php';

header('Content-Type: application/xml; charset=utf-8');

try {
    $pdo = getDbConnection();
    $stmt = $pdo->query(
        'SELECT p.id, p.sku, p.name, p.short_description, p.price, p.original_price,
                p.image, p.player_name, p.badge, p.stock, p.sizes, p.is_featured,
                c.name AS category_name, c.slug AS category_slug
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.is_active = 1
         ORDER BY p.id ASC'
    );
    $products = $stmt->fetchAll();

    $dom = new DOMDocument('1.0', 'UTF-8');
    $dom->formatOutput = true;

    $root = $dom->createElement('catalog');
    $root->setAttribute('store', 'Barcelona Store');
    $root->setAttribute('season', '2027');
    $root->setAttribute('currency', 'EGP');
    $root->setAttribute('source', 'mysql-live');
    $root->setAttribute('generated', gmdate('Y-m-d\TH:i:s\Z'));
    $dom->appendChild($root);

    foreach ($products as $p) {
        $node = $dom->createElement('product');
        $node->setAttribute('id', (string)$p['id']);
        $node->setAttribute('sku', (string)$p['sku']);
        $node->setAttribute('featured', $p['is_featured'] ? 'true' : 'false');
        $node->setAttribute('stock', (string)$p['stock']);

        $node->appendChild($dom->createElement('name', htmlspecialchars((string)$p['name'], ENT_XML1, 'UTF-8')));

        $cat = $dom->createElement('category', htmlspecialchars((string)$p['category_name'], ENT_XML1, 'UTF-8'));
        $cat->setAttribute('slug', (string)$p['category_slug']);
        $node->appendChild($cat);

        $price = $dom->createElement('price', number_format((float)$p['price'], 2, '.', ''));
        $price->setAttribute('currency', 'EGP');
        $node->appendChild($price);

        if ($p['original_price'] !== null) {
            $orig = $dom->createElement('originalPrice', number_format((float)$p['original_price'], 2, '.', ''));
            $orig->setAttribute('currency', 'EGP');
            $node->appendChild($orig);
        }

        if (!empty($p['player_name'])) {
            $node->appendChild($dom->createElement('player', htmlspecialchars((string)$p['player_name'], ENT_XML1, 'UTF-8')));
        }
        if (!empty($p['badge'])) {
            $node->appendChild($dom->createElement('badge', htmlspecialchars((string)$p['badge'], ENT_XML1, 'UTF-8')));
        }

        $node->appendChild($dom->createElement('sizes', (string)$p['sizes']));
        $node->appendChild($dom->createElement('image', (string)$p['image']));
        $node->appendChild($dom->createElement('summary', htmlspecialchars((string)$p['short_description'], ENT_XML1, 'UTF-8')));

        $root->appendChild($node);
    }

    echo $dom->saveXML();
} catch (Throwable $e) {
    http_response_code(503);
    echo '<?xml version="1.0" encoding="UTF-8"?>' . PHP_EOL;
    echo '<error><code>503</code><message>Database unavailable for live XML export.</message></error>';
}
