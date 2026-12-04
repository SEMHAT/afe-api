import { createApp } from './app.js';
import { config } from './config.js';
import { migrate, one } from './lib/db.js';
import { seedZones } from './db/zones.js';
import { ensureAdmin } from './db/create-admin.js';

async function main() {
  await migrate();
  await seedZones();
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await ensureAdmin(process.env.ADMIN_NAME || 'Équipe Afé', process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  }
  if (process.env.SEED_DEMO === 'true') {
    const c = await one('SELECT count(*)::int AS n FROM properties');
    if (c.n === 0) {
      const { seedDemo } = await import('./db/seed.js');
      await seedDemo();
    }
  }
  createApp().listen(config.port, () => console.log(`Afé API sur le port ${config.port}`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
