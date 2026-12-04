import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transport = null;
if (config.smtp.host && config.smtp.user) {
  transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
  });
}

export const mailEnabled = () => !!transport;

// Envoie un email ; sans SMTP configuré, l'email est seulement journalisé (jamais d'erreur bloquante)
export async function sendMail({ to, subject, text, html }) {
  if (!to) return { sent: false, reason: 'no-recipient' };
  if (!transport) {
    console.log(`[mail désactivé] → ${to} : ${subject}`);
    return { sent: false, reason: 'smtp-not-configured' };
  }
  try {
    await transport.sendMail({ from: config.smtp.from, to, subject, text, html });
    return { sent: true };
  } catch (e) {
    console.error('Échec email', e.message);
    return { sent: false, reason: 'smtp-error' };
  }
}
