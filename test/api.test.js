// Tests de bout en bout de l'API sur une vraie base PostgreSQL (DATABASE_URL de test)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ||= 'postgres://afe@localhost:5432/afe_test';

const { default: request } = await import('supertest');
const { createApp } = await import('../src/app.js');
const { pool, migrate } = await import('../src/lib/db.js');
const { seedZones } = await import('../src/db/zones.js');
const { ensureAdmin } = await import('../src/db/create-admin.js');

const app = createApp();
const api = () => request(app);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJbAPa0VpZ6QAAAABJRU5ErkJggg==', 'base64');
let ownerToken, adminToken, propertyId, zoneId, proofId;

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  await seedZones();
  await ensureAdmin('Test', 'admin@test.tg', 'secret123');
  zoneId = (await pool.query(`SELECT id FROM zones WHERE name = 'Adidogomé'`)).rows[0].id;
});
after(() => pool.end());

test('meta : zones du Sud au Nord, budgets et numéro de l’équipe', async () => {
  const r = await api().get('/api/meta').expect(200);
  assert.ok(r.body.zones.length > 100);
  assert.equal(r.body.zones[0].region, 'Grand Lomé');
  assert.equal(r.body.zones.at(-1).region, 'Savanes');
  assert.equal(r.body.teamWhatsapp, '+22879731090');
  assert.equal(r.body.budgets.rent[0].min, 10000);
});

test('visite : choix du profil enregistré', async () => {
  await api().post('/api/visits').send({ deviceId: 'device-1', profile: 'seeker' }).expect(201);
  await api().post('/api/visits').send({ deviceId: 'device-1', profile: 'robot' }).expect(400);
});

test('inscription propriétaire : ID AF-xxxxxx et message de bienvenue', async () => {
  const r = await api()
    .post('/api/auth/owner/register')
    .send({ lastName: 'Adjovi', firstNames: 'Afi', idType: 'CNI', idNumber: '1234567', phone: '91 23 45 67', whatsapp: '91234567', residence: 'Lomé', password: 'motdepasse', consent: true })
    .expect(201);
  assert.match(r.body.owner.code, /^AF-\d{6}$/);
  assert.equal(r.body.owner.phone, '+22891234567');
  ownerToken = r.body.token;
  await api().post('/api/auth/owner/register').send({ lastName: 'X', firstNames: 'Y', idNumber: '1234567', phone: '91234567', whatsapp: '91234567', residence: 'Lomé', password: 'motdepasse', consent: true }).expect(409);
  const login = await api().post('/api/auth/owner/login').send({ phone: '+228 91 23 45 67', password: 'motdepasse' }).expect(200);
  assert.ok(login.body.token);
  await api().post('/api/auth/owner/login').send({ phone: '91234567', password: 'faux' }).expect(401);
  const msgs = await api().get('/api/owner/messages').set('Authorization', `Bearer ${ownerToken}`).expect(200);
  assert.equal(msgs.body[0].sender, 'admin');
});

test('publication : brouillon, médias, preuve privée, envoi en vérification', async () => {
  const auth = { Authorization: `Bearer ${ownerToken}` };
  const c = await api()
    .post('/api/owner/properties')
    .set(auth)
    .send({ objective: 'rent', type: 'maison', zoneId, title: 'Villa test', price: 85000, depositMonths: 3, advanceMonths: 3, bedrooms: 3, bathrooms: 2, garages: 1, hasYard: true })
    .expect(201);
  propertyId = c.body.id;
  assert.match(c.body.ref, /^AF-B-\d{4}$/);
  assert.equal(c.body.status, 'draft');
  // Envoi refusé sans photo ni preuve
  const miss = await api().post(`/api/owner/properties/${propertyId}/submit`).set(auth).expect(400);
  assert.match(miss.body.error, /photo/);
  await api().post(`/api/owner/properties/${propertyId}/media`).set(auth).field('kind', 'image').field('label', 'Façade').attach('file', PNG, { filename: 'f.png', contentType: 'image/png' }).expect(201);
  const proof = await api().post(`/api/owner/properties/${propertyId}/media`).set(auth).field('kind', 'proof').attach('file', PNG, { filename: 'p.png', contentType: 'image/png' }).expect(201);
  proofId = proof.body.id;
  await api().post(`/api/owner/properties/${propertyId}/media`).set(auth).field('kind', 'image').attach('file', Buffer.from('hello'), { filename: 'x.txt', contentType: 'text/plain' }).expect(415);
  await api().post(`/api/owner/properties/${propertyId}/submit`).set(auth).expect(200);
});

test('un bien non validé est invisible du public', async () => {
  const r = await api().get('/api/properties').expect(200);
  assert.equal(r.body.total, 0);
  await api().get(`/api/properties/${propertyId}`).expect(404);
});

test('preuve : invisible du public, visible de l’admin', async () => {
  await api().get(`/api/media/${proofId}`).expect(403);
  const a = await api().post('/api/auth/admin/login').send({ email: 'admin@test.tg', password: 'secret123' }).expect(200);
  adminToken = a.body.token;
  await api().get(`/api/media/${proofId}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
  await api().get('/api/admin/dashboard').set('Authorization', `Bearer ${ownerToken}`).expect(403);
});

test('admin : demande de correction puis validation', async () => {
  const auth = { Authorization: `Bearer ${adminToken}` };
  await api().post(`/api/admin/properties/${propertyId}/request-fix`).set(auth).send({ note: 'Photo floue' }).expect(200);
  const own = await api().get(`/api/owner/properties/${propertyId}`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
  assert.equal(own.body.status, 'to_fix');
  assert.equal(own.body.reviewNote, 'Photo floue');
  await api().post(`/api/admin/properties/${propertyId}/approve`).set(auth).expect(200);
  const pub = await api().get(`/api/properties/${propertyId}`).expect(200);
  assert.equal(pub.body.verified, true);
  assert.equal(pub.body.depositAmount, 255000);
  assert.equal(pub.body.depositCompliant, true);
  assert.ok(pub.body.media.every((m) => m.kind !== 'proof'), 'aucune preuve dans la fiche publique');
});

test('recherche : WhatsApp obligatoire, filtre enregistré', async () => {
  await api().post('/api/searches').send({ objective: 'rent', types: ['maison'] }).expect(400);
  const r = await api().post('/api/searches').send({ whatsapp: '90 11 22 33', objective: 'rent', types: ['maison'], zoneId, minPrice: 60000, maxPrice: 100000 }).expect(201);
  assert.equal(r.body.total, 1);
  const none = await api().post('/api/searches').send({ whatsapp: '90112233', objective: 'rent', types: ['chambre'] }).expect(201);
  assert.equal(none.body.total, 0);
  const log = await api().get('/api/admin/searches').set('Authorization', `Bearer ${adminToken}`).expect(200);
  assert.equal(log.body.length, 2);
  assert.equal(log.body[0].whatsapp, '+22890112233');
  const stats = await api().get('/api/admin/searches/stats?period=30').set('Authorization', `Bearer ${adminToken}`).expect(200);
  assert.equal(stats.body.total, 2);
  assert.ok(stats.body.byType.find((t) => t.label === 'Maison / villa'));
});

test('réservation : enregistrée, liens WhatsApp, visible de l’admin', async () => {
  const r = await api()
    .post('/api/reservations')
    .send({ propertyId, lastName: 'Amegah', firstNames: 'Kossi', phone: '90123456', whatsapp: '90123456', email: 'k@example.com', residence: 'Bè', message: 'Visite samedi' })
    .expect(201);
  assert.match(r.body.teamWhatsappLink, /^https:\/\/wa\.me\/22879731090/);
  const list = await api().get('/api/admin/reservations?status=new').set('Authorization', `Bearer ${adminToken}`).expect(200);
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].property.id, propertyId);
  await api().patch(`/api/admin/reservations/${r.body.id}`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'done', propertyStatus: 'occupied' }).expect(200);
  const pub = await api().get('/api/properties').expect(200);
  assert.equal(pub.body.total, 0, 'un bien occupé disparaît de la liste');
  await api().post('/api/reservations').send({ propertyId, lastName: 'A', firstNames: 'B', phone: '90123456', whatsapp: '90123456', residence: 'Bè' }).expect(409);
});

test('propriétaire : statut, retour en vérification si le prix change', async () => {
  const auth = { Authorization: `Bearer ${ownerToken}` };
  await api().patch(`/api/owner/properties/${propertyId}/status`).set(auth).send({ status: 'published' }).expect(200);
  const p = await api().patch(`/api/owner/properties/${propertyId}`).set(auth).send({ price: 90000 }).expect(200);
  assert.equal(p.body.backToReview, true);
  assert.equal(p.body.status, 'pending');
  const s = await api().get('/api/owner/stats').set(auth).expect(200);
  assert.equal(s.body.pending, 1);
});

test('messagerie propriétaire ↔ admin et tableau de bord', async () => {
  await api().post('/api/owner/messages').set('Authorization', `Bearer ${ownerToken}`).field('body', 'Bonjour').expect(201);
  const conv = await api().get('/api/admin/conversations').set('Authorization', `Bearer ${adminToken}`).expect(200);
  assert.equal(conv.body[0].unread, 1);
  const ownerId = conv.body[0].owner.id;
  await api().post(`/api/admin/conversations/${ownerId}`).set('Authorization', `Bearer ${adminToken}`).send({ body: 'Bien reçu' }).expect(201);
  const d = await api().get('/api/admin/dashboard?period=30').set('Authorization', `Bearer ${adminToken}`).expect(200);
  assert.equal(d.body.owners.total, 1);
  assert.equal(d.body.visits.seekers, 1);
  assert.equal(d.body.searches.total, 2);
  assert.equal(d.body.reservations.done, 1);
  assert.equal(d.body.todo.pending_properties, 1);
});
