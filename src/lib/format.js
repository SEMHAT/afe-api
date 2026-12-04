// Mise en forme des lignes SQL en objets pour l'app
import { TYPE_LABEL, LEGAL_MAX_DEPOSIT_MONTHS } from './constants.js';

export const ownerCode = (id) => `AF-${String(id).padStart(6, '0')}`;
export const propertyRef = (id) => `AF-B-${String(id).padStart(4, '0')}`;

export const mediaUrl = (m) => (m ? `/api/media/${m.id}` : null);

export function publicMedia(m) {
  return { id: m.id, kind: m.kind, label: m.label, url: m.url || `/api/media/${m.id}`, credit: m.credit || null };
}

export function propertyCard(p) {
  return {
    id: p.id,
    ref: p.ref,
    objective: p.objective,
    type: p.type,
    typeLabel: TYPE_LABEL[p.type],
    title: p.title,
    price: p.price,
    zone: p.zone_name ? { id: p.zone_id, name: p.zone_name, city: p.zone_city, region: p.zone_region } : null,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    garages: p.garages,
    livingRooms: p.living_rooms,
    hasYard: p.has_yard,
    surfaceM2: p.surface_m2,
    status: p.status,
    verified: !!p.verified_at,
    fieldVerified: !!p.field_verified_at,
    featured: !!(p.featured_until && new Date(p.featured_until) > new Date()),
    isDemo: p.is_demo,
    cover: p.cover_id ? { id: p.cover_id, url: p.cover_url || `/api/media/${p.cover_id}` } : null,
    photoCount: Number(p.photo_count || 0),
    videoCount: Number(p.video_count || 0),
    publishedAt: p.published_at,
    updatedAt: p.updated_at,
  };
}

export function propertyDetail(p, media) {
  const deposit = p.deposit_months == null ? null : Number(p.deposit_months);
  const advance = p.advance_months == null ? null : Number(p.advance_months);
  return {
    ...propertyCard(p),
    description: p.description,
    depositMonths: deposit,
    advanceMonths: advance,
    depositAmount: deposit != null && p.objective === 'rent' ? Math.round(deposit * p.price) : null,
    advanceAmount: advance != null && p.objective === 'rent' ? Math.round(advance * p.price) : null,
    depositCompliant:
      p.objective !== 'rent' || ((deposit ?? 0) <= LEGAL_MAX_DEPOSIT_MONTHS && (advance ?? 0) <= LEGAL_MAX_DEPOSIT_MONTHS),
    verifiedAt: p.verified_at,
    fieldVerifiedAt: p.field_verified_at,
    availabilityConfirmedAt: p.availability_confirmed_at || p.published_at,
    reviewNote: p.review_note,
    media: media.map(publicMedia),
  };
}

export function ownerPublic(o) {
  return {
    id: o.id,
    code: o.code,
    lastName: o.last_name,
    firstNames: o.first_names,
    phone: o.phone,
    whatsapp: o.whatsapp,
    email: o.email,
    residence: o.residence,
    avatarUrl: o.avatar_media_id ? `/api/media/${o.avatar_media_id}` : null,
    createdAt: o.created_at,
  };
}

// Normalise un numéro togolais : +228 suivi de 8 chiffres
export function normalizePhone(raw) {
  if (!raw) return raw;
  let d = String(raw).replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (/^\d{8}$/.test(d)) d = '+228' + d;
  if (/^228\d{8}$/.test(d)) d = '+' + d;
  return d;
}
