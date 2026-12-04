// Configuration lue dans les variables d'environnement
const env = process.env;

export const config = {
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || 'postgres://afe:afe@localhost:5432/afe',
  databaseSsl: env.DATABASE_SSL === 'true' || /neon\.tech|sslmode=require/.test(env.DATABASE_URL || ''),
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  teamWhatsapp: env.TEAM_WHATSAPP || '+22879731090',
  teamEmail: env.TEAM_EMAIL || '',
  smtp: {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM || 'Afé <no-reply@afe.tg>',
  },
  publicUrl: (env.PUBLIC_URL || 'https://afe.eledji.com').replace(/\/$/, ''),
  fedapaySecret: env.FEDAPAY_SECRET_KEY || '',
  apkUrl: env.APK_URL || '',
  availabilityRemindDays: 14,
  availabilityHideDays: 21,
  maxImageBytes: 3 * 1024 * 1024,
  maxVideoBytes: 30 * 1024 * 1024,
  maxProofBytes: 8 * 1024 * 1024,
  isProd: env.NODE_ENV === 'production',
};
