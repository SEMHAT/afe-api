// Erreurs HTTP et validation zod
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const notFound = (what = 'Ressource') => new HttpError(404, `${what} introuvable`);
export const forbidden = () => new HttpError(403, 'Accès refusé');

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const issues = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'Données invalides', issues);
  }
  return r.data;
}

// Express 5 gère déjà les promesses rejetées ; cet utilitaire reste pour la lisibilité
export const ah = (fn) => fn;

export function errorHandler(err, req, res, _next) {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Fichier trop volumineux' });
  if (err?.code === '23505') return res.status(409).json({ error: 'Cette valeur existe déjà' });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Erreur serveur' : err.message, details: err.details });
}
