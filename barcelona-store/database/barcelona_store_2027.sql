

DROP DATABASE IF EXISTS `barcelona_store_2027`;
CREATE DATABASE `barcelona_store_2027`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `barcelona_store_2027`;

-- ---------------------------------------------------------------------
-- 1. CATEGORIES
-- ---------------------------------------------------------------------
CREATE TABLE `categories` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(60) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) DEFAULT NULL,
    `image` VARCHAR(255) DEFAULT NULL,
    `display_order` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. USERS
-- ---------------------------------------------------------------------
CREATE TABLE `users` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `full_name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `phone` VARCHAR(25) DEFAULT NULL,
    `address` VARCHAR(255) DEFAULT NULL,
    `city` VARCHAR(80) DEFAULT 'Cairo',
    `role` ENUM('customer', 'admin') NOT NULL DEFAULT 'customer',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_users_email` (`email`),
    KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. PRODUCTS
-- ---------------------------------------------------------------------
CREATE TABLE `products` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `category_id` INT UNSIGNED NOT NULL,
    `sku` VARCHAR(40) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `short_description` VARCHAR(255) NOT NULL,
    `description` TEXT NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `original_price` DECIMAL(10, 2) DEFAULT NULL,
    `image` VARCHAR(255) NOT NULL,
    `hover_image` VARCHAR(255) DEFAULT NULL,
    `player_name` VARCHAR(80) DEFAULT NULL,
    `badge` VARCHAR(30) DEFAULT NULL,
    `stock` INT UNSIGNED NOT NULL DEFAULT 25,
    `sizes` VARCHAR(60) NOT NULL DEFAULT 'S,M,L,XL,XXL',
    `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
    `is_bestseller` TINYINT(1) NOT NULL DEFAULT 0,
    `is_new_arrival` TINYINT(1) NOT NULL DEFAULT 0,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_products_sku` (`sku`),
    UNIQUE KEY `uq_products_slug` (`slug`),
    KEY `idx_products_category` (`category_id`),
    KEY `idx_products_price` (`price`),
    KEY `idx_products_featured` (`is_featured`, `is_active`),
    CONSTRAINT `fk_products_category`
        FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `chk_products_price` CHECK (`price` >= 0),
    CONSTRAINT `chk_products_original_price` CHECK (`original_price` IS NULL OR `original_price` >= `price`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. CARTS (Supports both logged-in users and guest sessions)
-- ---------------------------------------------------------------------
CREATE TABLE `carts` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED DEFAULT NULL,
    `session_token` VARCHAR(128) DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_carts_user` (`user_id`),
    UNIQUE KEY `uq_carts_session` (`session_token`),
    CONSTRAINT `fk_carts_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. CART ITEMS
-- ---------------------------------------------------------------------
CREATE TABLE `cart_items` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `cart_id` INT UNSIGNED NOT NULL,
    `product_id` INT UNSIGNED NOT NULL,
    `size` VARCHAR(10) NOT NULL DEFAULT 'L',
    `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(10, 2) NOT NULL,
    `added_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_cart_product_size` (`cart_id`, `product_id`, `size`),
    KEY `idx_cart_items_product` (`product_id`),
    CONSTRAINT `fk_cart_items_cart`
        FOREIGN KEY (`cart_id`) REFERENCES `carts` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_cart_items_product`
        FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `chk_cart_items_qty` CHECK (`quantity` BETWEEN 1 AND 20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. ORDERS
-- ---------------------------------------------------------------------
CREATE TABLE `orders` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_number` VARCHAR(32) NOT NULL,
    `user_id` INT UNSIGNED DEFAULT NULL,
    `customer_name` VARCHAR(120) NOT NULL,
    `customer_email` VARCHAR(150) NOT NULL,
    `customer_phone` VARCHAR(25) NOT NULL,
    `shipping_address` VARCHAR(255) NOT NULL,
    `city` VARCHAR(80) NOT NULL,
    `notes` VARCHAR(500) DEFAULT NULL,
    `payment_method` ENUM('cod', 'card', 'vodafone_cash') NOT NULL DEFAULT 'cod',
    `subtotal` DECIMAL(10, 2) NOT NULL,
    `shipping_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `total` DECIMAL(10, 2) NOT NULL,
    `status` ENUM('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') NOT NULL DEFAULT 'pending',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_orders_number` (`order_number`),
    KEY `idx_orders_user` (`user_id`),
    KEY `idx_orders_status` (`status`),
    KEY `idx_orders_created` (`created_at`),
    CONSTRAINT `fk_orders_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `chk_orders_total` CHECK (`total` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. ORDER ITEMS
-- ---------------------------------------------------------------------
CREATE TABLE `order_items` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` INT UNSIGNED NOT NULL,
    `product_id` INT UNSIGNED NOT NULL,
    `product_name` VARCHAR(160) NOT NULL,
    `size` VARCHAR(10) NOT NULL,
    `quantity` INT UNSIGNED NOT NULL,
    `unit_price` DECIMAL(10, 2) NOT NULL,
    `subtotal` DECIMAL(10, 2) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_order_items_order` (`order_id`),
    KEY `idx_order_items_product` (`product_id`),
    CONSTRAINT `fk_order_items_order`
        FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_order_items_product`
        FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `chk_order_items_qty` CHECK (`quantity` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. REVIEWS
-- ---------------------------------------------------------------------
CREATE TABLE `reviews` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `product_id` INT UNSIGNED NOT NULL,
    `user_id` INT UNSIGNED DEFAULT NULL,
    `reviewer_name` VARCHAR(120) NOT NULL,
    `rating` TINYINT UNSIGNED NOT NULL,
    `comment` VARCHAR(800) NOT NULL,
    `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
    `is_approved` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_reviews_product` (`product_id`),
    KEY `idx_reviews_featured` (`is_featured`, `is_approved`),
    CONSTRAINT `fk_reviews_product`
        FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_reviews_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `chk_reviews_rating` CHECK (`rating` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. CONTACT MESSAGES
-- ---------------------------------------------------------------------
CREATE TABLE `contact_messages` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `full_name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(25) DEFAULT NULL,
    `subject` VARCHAR(150) NOT NULL,
    `message` TEXT NOT NULL,
    `status` ENUM('new', 'read', 'replied') NOT NULL DEFAULT 'new',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_contact_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. NEWSLETTER SUBSCRIBERS
-- ---------------------------------------------------------------------
CREATE TABLE `newsletter_subscribers` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(150) NOT NULL,
    `subscribed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_newsletter_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- SEED DATA — CATEGORIES
-- =====================================================================
INSERT INTO `categories` (`id`, `slug`, `name`, `description`, `image`, `display_order`) VALUES
(1, 'home-kit', 'Home Kit Collection', 'Iconic Blaugrana matchday home shirts for the 2027 season.', 'assets/images/gavi.jpg', 1),
(2, 'away-kit', 'Away Kit Collection', 'Bold black and violet away editions engineered for night matches.', 'assets/images/black.jpg', 2),
(3, 'player-edition', 'Player Edition', 'Match-grade authentic jerseys worn by Lamine Yamal, Frenkie, and Raphinha.', 'assets/images/yamalplayer.jpg', 3),
(4, 'training', 'Training Collection', 'Lightweight breathable gear built for pitch sessions and daily wear.', 'assets/images/training2.jpg', 4),
(5, 'fan-edition', 'Fan Edition', 'Comfortable stadium replica jerseys celebrating Culers worldwide.', 'assets/images/pedri.jpg', 5),
(6, 'special-edition', 'Special & Limited Edition', 'Collector drops, retro polos, and limited collaboration releases.', 'assets/images/limited.jpg', 6),
(7, 'coach-kit', 'Coach Kit Collection', 'Official technical staff sideline wear inspired by Hansi Flick.', 'assets/images/hansi.jpg', 7);

-- =====================================================================
-- SEED DATA — PRODUCTS (Preserves Phase I IDs 1-8 + 4 new 2027 releases)
-- =====================================================================
INSERT INTO `products`
(`id`, `category_id`, `sku`, `name`, `slug`, `short_description`, `description`, `price`, `original_price`, `image`, `hover_image`, `player_name`, `badge`, `stock`, `sizes`, `is_featured`, `is_bestseller`, `is_new_arrival`, `is_active`)
VALUES
(1, 1, 'FCB-27-HOM-01', 'Men''s FC Barcelona Home Shirt', 'fc-barcelona-home-shirt',
 'Official 2027 Blaugrana Home Kit worn at Spotify Camp Nou.',
 'The flagship Men''s FC Barcelona Home Shirt for the 2027 collection. Featuring modern Blaugrana vertical stripes with gold crest detailing, breathable Aero-Fit moisture-wicking fabric, and reinforced collar stitching built for stadium intensity and everyday comfort.',
 3899.00, 4299.00, 'assets/images/gavi.jpg', 'assets/images/basic.jpg', 'Gavi', 'NEW', 42, 'S,M,L,XL,XXL', 1, 1, 1, 1),

(2, 2, 'FCB-27-AWY-02', 'Men''s FC Barcelona Away Shirt', 'fc-barcelona-away-shirt',
 'Stealth black-to-violet gradient away jersey with metallic gold crest.',
 'Engineered for European away nights, this Men''s FC Barcelona Away Shirt blends obsidian black into deep violet with gleaming metallic gold sponsor and crest accents. Lightweight woven texture provides superior ventilation and a sleek athletic silhouette.',
 3799.00, NULL, 'assets/images/black.jpg', 'assets/images/photo_players.jpg', 'Frenkie de Jong', 'NEW', 35, 'S,M,L,XL,XXL', 1, 1, 1, 1),

(3, 3, 'FCB-27-PLY-03', 'Barcelona Player Edition Shirt', 'barcelona-player-edition-shirt',
 'Authentic slim-fit match jersey featured by Lamine Yamal.',
 'Experience the exact specification worn on the pitch. The Barcelona Player Edition Shirt utilizes laser-cut ventilation panels, heat-applied ultra-light club crest, and athletic slim tailoring for peak mobility. Featured with Lamine Yamal match styling.',
 4299.00, 4799.00, 'assets/images/yamalplayer.jpg', 'assets/images/basic.jpg', 'Lamine Yamal', 'BEST SELLER', 28, 'S,M,L,XL', 1, 1, 1, 1),

(4, 4, 'FCB-27-TRN-04', 'Men''s Barcelona Training Shirt', 'barcelona-training-shirt',
 'Crimson matchday warm-up and training jersey for high tempo.',
 'Built for relentless sessions at Ciutat Esportiva, the Men''s Barcelona Training Shirt combines deep crimson tones with navy shoulder inserts and subtle gold piping. Quick-dry stretch knit keeps you cool from warm-up to final whistle.',
 3499.00, NULL, 'assets/images/training2.jpg', 'assets/images/training.jpg', 'Héctor Fort', 'NEW', 50, 'S,M,L,XL,XXL', 0, 0, 1, 1),

(5, 5, 'FCB-27-FAN-05', 'Barcelona Fan Edition Shirt — Pedri #8', 'barcelona-fan-edition-pedri',
 'Stadium replica shirt featuring official gold Pedri #8 back print.',
 'Show your colors with the Barcelona Fan Edition Shirt honoring midfield maestro Pedri #8. Designed with a relaxed fan-friendly fit, woven embroidered crest, crisp gold typography, and durable knit fabric ideal for matchdays in Cairo or Camp Nou.',
 2999.00, 3399.00, 'assets/images/pedri.jpg', 'assets/images/gavi.jpg', 'Pedri', 'SALE', 60, 'S,M,L,XL,XXL', 1, 1, 0, 1),

(6, 6, 'FCB-27-SPC-06', 'Limited Barcelona Retro Polo', 'limited-barcelona-retro-polo',
 'Heritage dark navy & garnet polo with central crest design.',
 'A collector''s centerpiece from Barcelona Store. This Limited Special Edition Retro Polo celebrates timeless Catalan football heritage with a folded collar, central golden swoosh and crest placement, and heavyweight matte jersey drape.',
 4499.00, NULL, 'assets/images/spicial.jpg', 'assets/images/limited.jpg', NULL, 'LIMITED', 15, 'S,M,L,XL', 1, 0, 1, 1),

(7, 7, 'FCB-27-CCH-07', 'Barcelona Coach Quarter-Zip Top', 'barcelona-coach-shirt',
 'Official technical sideline zip worn by Hansi Flick and staff.',
 'Lead from the touchline in the Barcelona Coach Quarter-Zip Collection. Combining deep navy torso protection with garnet sleeves, gold accent trim, and a high mock collar, this top offers sharp structure and all-season versatility.',
 3999.00, NULL, 'assets/images/hansi.jpg', 'assets/images/training.jpg', 'Hansi Flick', NULL, 20, 'M,L,XL,XXL', 0, 0, 0, 1),

(8, 6, 'FCB-27-LTD-08', 'Barcelona Cactus Jack Limited Edition', 'barcelona-cactus-jack-limited',
 'Ultra-rare half-and-half navy & garnet collaboration jersey.',
 'One of the most sought-after drops of the decade. This split navy-and-garnet collector jersey pairs iconic gold front artwork with a classic woven FC Barcelona crest. Individually packed in limited run quantities.',
 4599.00, 5199.00, 'assets/images/limited.jpg', 'assets/images/spicial.jpg', NULL, 'LIMITED', 12, 'S,M,L,XL', 1, 1, 1, 1),

(9, 3, 'FCB-27-PLY-09', 'Raphinha Matchday Player Kit', 'raphinha-matchday-player-kit',
 'Authentic Blaugrana home match shirt worn by captain Raphinha.',
 'Step into big-game mentality with the Raphinha Matchday Player Edition Kit. Crafted with ultra-light jacquard stripes, precision bonded seams, and vibrant royal blue and crimson balance engineered for modern wingers.',
 4399.00, NULL, 'assets/images/rapha.jpg', 'assets/images/basic.jpg', 'Raphinha', 'POPULAR', 22, 'S,M,L,XL', 1, 1, 0, 1),

(10, 3, 'FCB-27-PLY-10', 'Frenkie de Jong Authentic Home Kit', 'frenkie-de-jong-home-kit',
 'Midfield control meets tailored Blaugrana authentic construction.',
 'Celebrate effortless composure in midfield with the Frenkie de Jong Authentic Home Kit. Features ergonomic raglan sleeves, micro-mesh back venting, and crisp gold emblem detailing.',
 4199.00, NULL, 'assets/images/deyong.jpg', 'assets/images/gavi.jpg', 'Frenkie de Jong', NULL, 27, 'S,M,L,XL,XXL', 0, 1, 0, 1),

(11, 4, 'FCB-27-TRN-11', 'Pro Pitch Long-Sleeve Training Top', 'pro-pitch-training-top',
 'Blush-coral quarter-zip performance top seen at training ground.',
 'Train with lightness and freedom in the Pro Pitch Long-Sleeve Training Top. Soft stretch fabric with thumbhole cuffs, contrast navy crest, and aerodynamic athletic tailoring.',
 3299.00, 3699.00, 'assets/images/training.jpg', 'assets/images/training2.jpg', 'Pau Cubarsí', 'SALE', 30, 'S,M,L,XL', 0, 0, 1, 1),

(12, 2, 'FCB-27-AWY-12', 'Mamba Black & Purple Collector Jersey', 'mamba-black-purple-jersey',
 'Special showcase cut of the dark purple gradient away kit.',
 'Inspired by relentless championship focus, this Collector Edition features a textured obsidian weave fading into vibrant violet, complete with sculpted crest detailing and gold sponsor mark.',
 4099.00, NULL, 'assets/images/second.jpg', 'assets/images/black.jpg', NULL, 'NEW', 19, 'S,M,L,XL', 0, 1, 1, 1);

-- =====================================================================
-- SEED DATA — DEMO USERS
-- NOTE: Passwords are NOT stored in plain text. Run database/init_demo_users.php
-- once on your local PHP/XAMPP server to set genuine bcrypt password_hash() values:
--   Admin:    admin@barcaproject2027.com  /  BarcaAdmin@2027
--   Customer: fan@barcaproject2027.com    /  Culers@2027
-- =====================================================================
INSERT INTO `users` (`id`, `full_name`, `email`, `password_hash`, `phone`, `address`, `city`, `role`, `is_active`) VALUES
(1, 'Barcelona Store Admin', 'admin@barcaproject2027.com', '!RUN_INIT_DEMO_USERS_PHP!', '+201001234567', 'Spotify Camp Nou Hub, Nasr City', 'Cairo', 'admin', 1),
(2, 'Yahia Mohamed', 'fan@barcaproject2027.com', '!RUN_INIT_DEMO_USERS_PHP!', '+201123456789', 'Borg El Arab, E-JUST Campus', 'Alexandria', 'customer', 1);

-- =====================================================================
-- SEED DATA — SAMPLE ORDER & ORDER ITEMS
-- =====================================================================
INSERT INTO `orders`
(`id`, `order_number`, `user_id`, `customer_name`, `customer_email`, `customer_phone`, `shipping_address`, `city`, `notes`, `payment_method`, `subtotal`, `shipping_fee`, `discount`, `total`, `status`)
VALUES
(1, 'FCB-2027-0001', 2, 'Yahia Mohamed', 'fan@barcaproject2027.com', '+201123456789', 'Borg El Arab, E-JUST Campus', 'Alexandria', 'Deliver after 4 PM please.', 'cod', 6898.00, 0.00, 0.00, 6898.00, 'delivered');

INSERT INTO `order_items`
(`order_id`, `product_id`, `product_name`, `size`, `quantity`, `unit_price`, `subtotal`)
VALUES
(1, 1, 'Men''s FC Barcelona Home Shirt', 'L', 1, 3899.00, 3899.00),
(1, 5, 'Barcelona Fan Edition Shirt — Pedri #8', 'M', 1, 2999.00, 2999.00);

-- =====================================================================
-- SEED DATA — CUSTOMER REVIEWS
-- =====================================================================
INSERT INTO `reviews` (`product_id`, `user_id`, `reviewer_name`, `rating`, `comment`, `is_featured`, `is_approved`) VALUES
(1, 2, 'Yahia Mohamed', 5, 'The 2027 Blaugrana home kit looks incredible in person. Fabric feels super breathable and the gold crest pops nicely.', 1, 1),
(3, NULL, 'Omar El-Sayed', 5, 'Ordered the Lamine Yamal Player Edition in size L. Slim fit is spot on and delivery to Alexandria took only 2 days!', 1, 1),
(2, NULL, 'Karim Hassan', 5, 'That black and purple gradient away shirt is hands down the cleanest Barça kit ever released.', 1, 1),
(5, NULL, 'Salma Tarek', 4, 'Got the Pedri #8 Fan Edition as a gift. Gorgeous print quality and very comfortable material.', 1, 1),
(8, NULL, 'Youssef Adel', 5, 'Packaging and stitch details on the Cactus Jack limited drop exceeded my expectations. Worth every pound.', 0, 1),
(6, NULL, 'Nour Mahmoud', 5, 'The retro polo looks sharp even as smart-casual wear. True to size!', 0, 1);

-- =====================================================================
-- SEED DATA — SAMPLE CONTACT MESSAGE & NEWSLETTER
-- =====================================================================
INSERT INTO `contact_messages` (`full_name`, `email`, `phone`, `subject`, `message`, `status`) VALUES
('Ahmed Samy', 'ahmed.samy@example.com', '+201098765432', 'Restock Question — XXL Away Kit', 'Hello! Will the Men''s FC Barcelona Away Shirt be restocked in XXL before the Clásico?', 'new');

INSERT INTO `newsletter_subscribers` (`email`) VALUES
('fan@barcaproject2027.com'),
('culers.egypt@example.com');
