import { query, one } from './db.js';
import { propertyCard, propertyDetail } from './format.js';

// Sélection commune : bien + zone + photo de couverture + nombre de médias
export const PROPERTY_SELECT = `
SELECT p.*, z.name AS zone_name, z.city AS zone_city, z.region AS zone_region,
       c.id AS cover_id, c.url AS cover_url,
       (SELECT count(*) FROM media m WHERE m.property_id = p.id AND m.kind = 'image') AS photo_count,
       (SELECT count(*) FROM media m WHERE m.property_id = p.id AND m.kind = 'video') AS video_count
FROM properties p
LEFT JOIN zones z ON z.id = p.zone_id
LEFT JOIN LATERAL (
  SELECT id, url FROM media m
  WHERE m.property_id = p.id AND m.kind = 'image'
  ORDER BY m.position, m.id LIMIT 1
) c ON true`;

export async function getPropertyRow(id) {
  return one(`${PROPERTY_SELECT} WHERE p.id = $1`, [id]);
}

export async function getMedia(propertyId, { includePrivate = false } = {}) {
  const { rows } = await query(
    `SELECT id, kind, label, url, credit, mime, size_bytes, is_private, position FROM media
     WHERE property_id = $1 ${includePrivate ? '' : 'AND is_private = false'}
     ORDER BY kind = 'proof', position, id`,
    [propertyId]
  );
  return rows;
}

export async function loadDetail(id, opts) {
  const row = await getPropertyRow(id);
  if (!row) return null;
  const media = await getMedia(id, opts);
  return { row, detail: propertyDetail(row, media) };
}

// Recherche publique ou interne, avec filtres
export async function searchProperties(f, { statuses = ['published'], ownerId = null } = {}) {
  const where = ['p.status = ANY($1)'];
  const params = [statuses];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (ownerId) add('p.owner_id = ?', ownerId);
  if (f.objective) add('p.objective = ?', f.objective);
  if (f.types?.length) add('p.type = ANY(?)', f.types);
  if (f.zoneId) add('p.zone_id = ?', f.zoneId);
  if (f.city) add('z.city = ?', f.city);
  if (f.cities?.length) add('z.city = ANY(?)', f.cities);
  // Annonces non reconfirmées depuis trop longtemps : masquées du public
  if (f.hideStale) where.push(`(p.is_demo OR COALESCE(p.availability_confirmed_at, p.published_at, p.updated_at) > now() - interval '${Number(f.hideStale)} days')`);
  if (f.minPrice != null) add('p.price >= ?', f.minPrice);
  if (f.maxPrice != null) add('p.price <= ?', f.maxPrice);
  if (f.minBedrooms) add('p.bedrooms >= ?', f.minBedrooms);
  if (f.q) {
    params.push(`%${f.q}%`);
    const n = `$${params.length}`;
    where.push(`(p.title ILIKE ${n} OR p.description ILIKE ${n} OR z.name ILIKE ${n} OR p.ref ILIKE ${n})`);
  }
  const order =
    f.sort === 'price_asc' ? 'p.price ASC' : f.sort === 'price_desc' ? 'p.price DESC' : '(p.featured_until > now()) DESC NULLS LAST, p.published_at DESC NULLS LAST, p.id DESC';
  const limit = Math.min(Number(f.limit) || 20, 50);
  const offset = (Math.max(Number(f.page) || 1, 1) - 1) * limit;
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const sql = `${PROPERTY_SELECT} ${whereSql} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`;
  const countSql = `SELECT count(*)::int AS n FROM properties p LEFT JOIN zones z ON z.id = p.zone_id ${whereSql}`;
  const [{ rows }, total] = await Promise.all([query(sql, params), one(countSql, params)]);
  return { items: rows.map(propertyCard), total: total.n, page: Math.max(Number(f.page) || 1, 1), limit };
}
