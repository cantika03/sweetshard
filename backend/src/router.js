export function getShardIndex(customerId, activeShardCount) {
  return Math.abs(Number(customerId)) % activeShardCount;
}

export async function querySingleShard(pools, customerId, sql, params) {
  const idx = getShardIndex(customerId, pools.length);
  const res = await pools[idx].query(sql, params);
  return { shard: idx + 1, rows: res.rows };
}

export async function scatterGather(pools, sql, params = []) {
  const results = await Promise.allSettled(
    pools.map((pool, i) =>
      pool.query(sql, params).then((r) => ({ shard: i + 1, rows: r.rows }))
    )
  );
  const ok = [];
  const failed = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') ok.push(r.value);
    else failed.push({ shard: i + 1, error: r.reason.message });
  });
  return { ok, failed };
}

export async function aggregateRevenue(pools) {
  const { ok, failed } = await scatterGather(
    pools,
    'SELECT COUNT(*)::int AS order_count, COALESCE(SUM(total), 0)::numeric AS revenue FROM orders WHERE status = $1',
    ['COMMITTED']
  );
  const totalOrders = ok.reduce((acc, s) => acc + s.rows[0].order_count, 0);
  const totalRevenue = ok.reduce((acc, s) => acc + Number(s.rows[0].revenue), 0);
  return { totalOrders, totalRevenue, shardsOk: ok.length, failed };
}
