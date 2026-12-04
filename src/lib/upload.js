import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './http.js';
import { one } from './db.js';

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxVideoBytes, files: 1 } });

const RULES = {
  image: { mimes: /^image\/(jpeg|png|webp|heic|heif)$/, max: config.maxImageBytes, label: 'une image (JPG, PNG, WebP)' },
  video: { mimes: /^video\/(mp4|quicktime|3gpp|webm)$/, max: config.maxVideoBytes, label: 'une vidéo (MP4, MOV)' },
  proof: { mimes: /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/, max: config.maxProofBytes, label: 'une image ou un PDF' },
  avatar: { mimes: /^image\/(jpeg|png|webp)$/, max: config.maxImageBytes, label: 'une image' },
  attachment: { mimes: /^(image\/(jpeg|png|webp)|application\/pdf)$/, max: config.maxProofBytes, label: 'une image ou un PDF' },
};

export const LIMITS = { image: 15, video: 3, proof: 10 };

export function checkFile(file, kind) {
  if (!file) throw new HttpError(400, 'Aucun fichier reçu');
  const rule = RULES[kind];
  if (!rule) throw new HttpError(400, 'Type de fichier inconnu');
  if (!rule.mimes.test(file.mimetype)) throw new HttpError(415, `Le fichier doit être ${rule.label}`);
  if (file.size > rule.max) throw new HttpError(413, `Fichier trop volumineux (max ${Math.round(rule.max / 1048576)} Mo)`);
}

export async function saveFile({ file, kind, ownerId, propertyId = null, label = null, isPrivate = false, position = 0 }) {
  return one(
    `INSERT INTO media(property_id, owner_id, kind, label, mime, size_bytes, data, is_private, position)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, kind, label, mime, size_bytes, is_private, position`,
    [propertyId, ownerId, kind, label, file.mimetype, file.size, file.buffer, isPrivate, position]
  );
}
