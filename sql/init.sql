CREATE TABLE IF NOT EXISTS customers (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  spend NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL,
  stock INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id INT NOT NULL,
  total NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO customers (id, name, region, spend) VALUES
  (7, 'Customer 7', 'West Java', 250.00),
  (8, 'Customer 8', 'Jakarta', 120.00),
  (9, 'Customer 9', 'Central Java', 310.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO products (id, name, price, stock) VALUES
  (1, 'Mechanical Keyboard', 75.00, 500),
  (2, 'USB-C Hub', 40.00, 500),
  (3, 'Mousepad XL', 20.00, 500)
ON CONFLICT (id) DO NOTHING;
