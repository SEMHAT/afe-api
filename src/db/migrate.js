import { migrate, pool } from '../lib/db.js';
import { seedZones } from './zones.js';

await migrate();
await seedZones();
console.log('Base à jour');
await pool.end();
