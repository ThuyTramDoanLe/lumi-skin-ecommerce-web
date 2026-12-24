-- LUMI SKIN: read-only QA reconciliation queries
--
-- Purpose: verify consistency across carts, products, orders, and pricing.
-- Run these queries against an isolated QA database only. Replace the sample
-- values below with IDs created during the relevant test case.
-- No INSERT, UPDATE, DELETE, DDL, or transaction control statements are used.

SET @qa_email = 'qa.user@example.com';
SET @cart_id = 1;
SET @product_id = 1;
SET @order_id = 1;

-- Q-CART-01: cart lines, unit price, and available stock.
SELECT
  ci.cart_item_id,
  ci.cart_id,
  ci.product_id,
  ci.quantity AS cart_quantity,
  ci.product_price,
  ci.discount,
  p.quantity AS available_stock,
  ci.quantity * ci.product_price * (1 - ci.discount / 100) AS line_total
FROM cart_items AS ci
JOIN products AS p ON p.product_id = ci.product_id
WHERE ci.cart_id = @cart_id;

-- Q-CART-02: stored cart total versus total calculated from line items.
SELECT
  c.cart_id,
  c.total_price,
  COALESCE(SUM(ci.quantity * ci.product_price * (1 - ci.discount / 100)), 0)
    AS computed_total
FROM carts AS c
LEFT JOIN cart_items AS ci ON ci.cart_id = c.cart_id
WHERE c.cart_id = @cart_id
GROUP BY c.cart_id, c.total_price;

-- Q-CART-03: stock checkpoint. Adding, changing, or removing a cart line
-- must not change this quantity; only a successful checkout may do so.
SELECT
  p.product_id,
  p.product_name,
  p.quantity AS available_stock,
  p.price,
  p.discount,
  p.special_price,
  p.price * (1 - p.discount / 100) AS expected_special_price
FROM products AS p
WHERE p.product_id = @product_id;

-- Q-CO-01: checkout snapshot for one order and its ordered items.
SELECT
  o.order_id,
  u.email,
  o.recipient_name,
  o.recipient_phone,
  o.shipping_address,
  o.order_note,
  o.order_date,
  o.total_amount,
  o.order_status,
  oi.order_item_id,
  oi.product_id,
  oi.quantity,
  oi.discount,
  oi.product_price AS ordered_product_price
FROM orders AS o
JOIN users AS u ON u.user_id = o.user_id
JOIN order_items AS oi ON oi.order_id = o.order_id
WHERE o.order_id = @order_id;

-- Q-ORD-02: order history must be scoped to the signed-in user.
SELECT
  o.order_id,
  u.email,
  o.order_status,
  o.order_date,
  o.total_amount
FROM orders AS o
JOIN users AS u ON u.user_id = o.user_id
WHERE u.email = @qa_email
ORDER BY o.order_id DESC;

-- Q-PROD-02: special-price calculation and category relationship.
SELECT
  p.product_id,
  p.product_name,
  p.quantity,
  p.price,
  p.discount,
  p.special_price,
  p.price * (1 - p.discount / 100) AS expected_special_price,
  c.category_id,
  c.category_name
FROM products AS p
JOIN categories AS c ON c.category_id = p.category_id
WHERE p.product_id = @product_id;
