import { createApp } from './app.js';
import { config } from './config.js';
import { migrate, one } from './lib/db.js';
import { seedZones } from './db/zones.js';
import { ensureAdmin } from './db/create-admin.js';
import { startJobs } from './lib/jobs.js';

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
    } else {
      // Base déjà remplie avant la v2 : ajoute les exemples de l'espace équipe une seule fois
      const v2 = await one(`SELECT (SELECT count(*) FROM properties WHERE is_demo)::int AS demo, (SELECT count(*) FROM inspections)::int AS insp, (SELECT count(*) FROM alerts)::int AS al`);
      if (v2.demo > 0 && v2.insp === 0 && v2.al === 0) {
        const { seedDemoV2 } = await import('./db/seed.js');
        await seedDemoV2();
      }
    }
  }
  createApp().listen(config.port, () => console.log(`Afé API sur le port ${config.port}`));
  if (process.env.NODE_ENV !== 'test') startJobs();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
