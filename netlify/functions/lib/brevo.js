/**
 * Cliente compartido para Brevo API v3 (contactos + emails transaccionales).
 * Reutilizado por los recursos de /api/lead-magnet.
 */
const BREVO_CONTACTS_URL = 'https://api.brevo.com/v3/contacts';
const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Formatea un instante en zona horaria Europe/Madrid.
 * @param {Date} date - Fecha a formatear.
 * @returns {string}
 */
function formatMadridTimestamp(date) {
    return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium' }).format(date);
}

/**
 * Escapa caracteres HTML básicos para evitar inyección en correos.
 * @param {string} value - Texto plano.
 * @returns {string}
 */
function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Parsea un entero positivo desde variable de entorno.
 * @param {string|undefined} rawValue - Valor crudo.
 * @returns {number|null}
 */
function parsePositiveInt(rawValue) {
    const parsed = Number.parseInt(rawValue || '', 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Crea o actualiza un contacto en Brevo y lo añade opcionalmente a una lista.
 * @param {{apiKey: string}} config - Credenciales Brevo.
 * @param {string} email - Correo del contacto.
 * @param {number|null} listId - ID de la lista de Brevo.
 * @returns {Promise<void>}
 */
async function upsertBrevoContact(config, email, listId) {
    const contactPayload = { email, updateEnabled: true };
    if (listId) contactPayload.listIds = [listId];
    const response = await fetch(BREVO_CONTACTS_URL, {
        method: 'POST',
        headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(contactPayload),
    });
    if (!response.ok) throw new Error(`Brevo contacts respondió ${response.status}: ${await response.text()}`);
}

/**
 * Envía un correo transaccional mediante Brevo API v3.
 * @param {{apiKey: string, senderEmail: string, senderName: string}} config - Configuración del remitente.
 * @param {{toEmail: string, subject: string, htmlContent: string, textContent: string}} emailData - Contenido del correo.
 * @returns {Promise<void>}
 */
async function sendBrevoEmail(config, { toEmail, subject, htmlContent, textContent }) {
    const response = await fetch(BREVO_EMAIL_URL, {
        method: 'POST',
        headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { name: config.senderName, email: config.senderEmail }, to: [{ email: toEmail }], subject, htmlContent, textContent }),
    });
    if (!response.ok) throw new Error(`Brevo smtp/email respondió ${response.status}: ${await response.text()}`);
}

module.exports = { formatMadridTimestamp, escapeHtml, parsePositiveInt, upsertBrevoContact, sendBrevoEmail };
