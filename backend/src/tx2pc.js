export async function checkout2PC(pools, { orderId, customerId, productId, qty }) {
  const orderIdx = Math.abs(Number(customerId)) % pools.length;
  const prodIdx = pools.length > 1 ? (orderIdx + 1) % pools.length : 0;

  const orderClient = await pools[orderIdx].connect();
  const prodClient = prodIdx === orderIdx ? orderClient : await pools[prodIdx].connect();
  const gid = `tx_${orderId}`;

  try {
    const prodRes = await prodClient.query(
      'SELECT price, stock FROM products WHERE id = $1',
      [productId]
    );
    if (prodRes.rowCount === 0) {
      throw new Error('PRODUCT_NOT_FOUND');
    }
    const amount = Number(prodRes.rows[0].price) * Number(qty);

    await orderClient.query('BEGIN');
    if (prodClient !== orderClient) await prodClient.query('BEGIN');

    await orderClient.query(
      'INSERT INTO orders (id, customer_id, total, status) VALUES ($1,$2,$3,$4)',
      [orderId, customerId, amount, 'PREPARING']
    );

    const stockRes = await prodClient.query(
      'UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING stock',
      [qty, productId]
    );
    if (stockRes.rowCount === 0) {
      throw new Error('INSUFFICIENT_STOCK');
    }

    await orderClient.query(`PREPARE TRANSACTION '${gid}_o'`);
    if (prodClient !== orderClient) {
      await prodClient.query(`PREPARE TRANSACTION '${gid}_p'`);
    }

    await orderClient.query(`COMMIT PREPARED '${gid}_o'`);
    if (prodClient !== orderClient) {
      await prodClient.query(`COMMIT PREPARED '${gid}_p'`);
    }

    await orderClient.query('UPDATE orders SET status = $1 WHERE id = $2', ['COMMITTED', orderId]);
    return {
      status: 'COMMITTED',
      orderId,
      amount,
      orderShard: orderIdx + 1,
      productShard: prodIdx + 1,
    };
  } catch (err) {
    for (const [client, suffix] of [
      [orderClient, '_o'],
      [prodClient, '_p'],
    ]) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      try { await client.query(`ROLLBACK PREPARED '${gid}${suffix}'`); } catch (_) {}
    }
    try {
      await orderClient.query('UPDATE orders SET status = $1 WHERE id = $2', ['ABORTED', orderId]);
    } catch (_) {}
    return { status: 'ABORTED', orderId, reason: err.message };
  } finally {
    orderClient.release();
    if (prodClient !== orderClient) prodClient.release();
  }
}
