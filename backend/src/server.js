import express from 'express';
import { Pool } from 'pg';
import { querySingleShard, scatterGather, aggregateRevenue } from './router.js';
import { checkout2PC } from './tx2pc.js';

const app = express();
app.use(express.json());
app.use(express.static('public'));

const ACTIVE_SHARDS = Number(process.env.ACTIVE_SHARDS || 3);
const urls = [
  process.env.SHARD1_URL || 'postgres://app:app@localhost:5433/shop_s1',
  process.env.SHARD2_URL || 'postgres://app:app@localhost:5434/shop_s2',
  process.env.SHARD3_URL || 'postgres://app:app@localhost:5435/shop_s3',
].slice(0, ACTIVE_SHARDS);

const pools = urls.map((connectionString, i) => {
  const pool = new Pool({
    connectionString,
    max: 20,
    connectionTimeoutMillis: 2000,
    idleTimeoutMillis: 5000,
  });
  pool.on('error', (err) => {
    console.error(`[Shard ${i + 1} pool error]:`, err.message);
  });
  return pool;
});

app.get('/meta', (_req, res) => {
  res.json({ activeShards: ACTIVE_SHARDS });
});

app.get('/customers/:id', async (req, res) => {
  try {
    const data = await querySingleShard(
      pools,
      req.params.id,
      'SELECT id, name, region, spend FROM customers WHERE id = $1',
      [req.params.id]
    );
    res.json(data);
  } catch (e) {
    res.status(503).json({ error: e.message });
  }
});

app.get('/customers', async (_req, res) => {
  const data = await scatterGather(pools, 'SELECT id, name, region, spend FROM customers ORDER BY id');
  res.json(data);
});

app.get('/products', async (_req, res) => {
  try {
    const r = await pools[0].query('SELECT id, name, price, stock FROM products ORDER BY id');
    res.json({ shard: 1, rows: r.rows });
  } catch (e) {
    res.status(503).json({ error: e.message });
  }
});

app.get('/analytics/revenue', async (_req, res) => {
  const data = await aggregateRevenue(pools);
  res.json(data);
});

app.post('/checkout', async (req, res) => {
  const { customerId = 7, productId = 1, qty = 1 } = req.body || {};
  const orderId = `ORD-${Date.now()}`;
  const result = await checkout2PC(pools, {
    orderId,
    customerId: Number(customerId),
    productId: Number(productId),
    qty: Number(qty),
  });
  res.status(result.status === 'COMMITTED' ? 200 : 409).json(result);
});

app.listen(3000, () => console.log(`API + Web running at http://localhost:3000 (ACTIVE_SHARDS=${ACTIVE_SHARDS})`));
