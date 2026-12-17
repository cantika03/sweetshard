# Distributed E-Commerce (3-Shard PostgreSQL + Node.js 2PC)

## Arsitektur & Routing
- **Database Sharding**: 3 instance PostgreSQL (`shard1` port `5433`, `shard2` port `5434`, `shard3` port `5435`) yang dijalankan lewat Docker Compose di WSL Ubuntu.
- **Single-Shard Routing (`GET /customers/:id`)**: Mengarahkan query langsung ke shard target berdasarkan `customerId` (`id % ACTIVE_SHARDS` / hash routing).
- **Scatter-Gather & Agregasi (`GET /customers`, `GET /analytics/revenue`)**: Mengirim query paralel ke seluruh shard aktif, menggabungkan hasil (`ok`) beserta daftar shard yang gagal (`failed`) untuk toleransi *partial failure*.
- **Two-Phase Commit (`POST /checkout`)**: Mengoordinasikan transaksi lintas shard (pencatatan order dan pengurangan stok produk), melakukan `COMMIT PREPARED` jika semua berhasil atau `ROLLBACK PREPARED` / abort jika stok kurang atau shard gagal.

## Cara Menjalankan
1. Jalankan container shard:
   - `docker compose up -d`
2. Jalankan backend & frontend (default 3 shard):
   - `cd backend && npm install && ACTIVE_SHARDS=3 node src/server.js`
3. Buka `http://localhost:3000` di browser.

## Pengujian Failover & Benchmark
- Log failover & rollback 2PC: `failover_log.txt`
- Benchmark `autocannon` (10 koneksi, 5 detik): `bench_1shard.txt`, `bench_2shard.txt`, `bench_3shard.txt`
