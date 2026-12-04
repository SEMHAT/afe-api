import bcrypt from 'bcryptjs';
import { one, pool, migrate } from '../lib/db.js';

// Crée l'admin s'il n'existe pas, ou met à jour son mot de passe
export async function ensureAdmin(name, email, password) {
  const hash = await bcrypt.hash(password, 10);
  return one(
    `INSERT INTO admins(name, email, password_hash) VALUES ($1, lower($2), $3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name RETURNING id, email`,
    [name, email, hash]
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [email, password, ...name] = process.argv.slice(2);
  if (!email || !password) {
    console.log('Usage : npm run create-admin -- email motdepasse "Nom"');
    process.exit(1);
  }
  await migrate();
  const a = await ensureAdmin(name.join(' ') || 'Équipe Afé', email, password);
  console.log('Admin prêt :', a.email);
  await pool.end();
}
