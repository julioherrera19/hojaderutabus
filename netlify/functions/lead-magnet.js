/**
 * Netlify Function: /api/lead-magnet
 * Registra el correo en Brevo, envía el PDF y manda aviso interno no bloqueante.
 */
const BREVO_CONTACTS_URL = 'https://api.brevo.com/v3/contacts';
const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_SUBJECT = 'Aquí tienes la lista de empresas 🚌';
const INTERNAL_NOTIFY_EMAIL = 'joselainez.jjhl@gmail.com';
const INTERNAL_NOTIFY_SUBJECT = 'Nuevo suscriptor Lista CV 🚌';
const DEFAULT_LIST_NAME = 'Hoja Ruta Lista CV';

/**
 * Construye una respuesta JSON con cabeceras estándar.
 * @param {number} statusCode - Código HTTP.
 * @param {object} payload - Cuerpo JSON.
 * @returns {{statusCode: number, headers: object, body: string}}
 */
function buildJsonResponse(statusCode, payload) {
    return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(payload) };
}

/**
 * Lee y valida las variables de entorno requeridas para Brevo.
 * @returns {{apiKey: string, senderEmail: string, senderName: string, pdfUrl: string, listId: number|null}|null}
 */
function readBrevoConfig() {
    const apiKey = (process.env.BREVO_API_KEY || '').trim();
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
    const pdfUrl = (process.env.LEAD_MAGNET_PDF_URL || '').trim();
    if (!apiKey || !senderEmail || !pdfUrl) return null;

    const rawListId = Number.parseInt(process.env.BREVO_LIST_ID || '', 10);
    const listId = Number.isInteger(rawListId) && rawListId > 0 ? rawListId : null;
    const senderName = (process.env.BREVO_SENDER_NAME || 'Hoja de Ruta Bus').trim();
    return { apiKey, senderEmail, senderName, pdfUrl, listId };
}

/**
 * Parsea de forma segura el cuerpo JSON de la petición.
 * @param {string|undefined} rawBody - Cuerpo en texto.
 * @returns {object|null}
 */
function parseRequestBody(rawBody) {
    if (!rawBody) return null;
    try { return JSON.parse(rawBody); } catch { return null; }
}

/**
 * Formatea una fecha en zona horaria Europe/Madrid.
 * @param {Date} date - Instante a formatear.
 * @returns {string}
 */
function formatMadridTimestamp(date) {
    return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium' }).format(date);
}

/**
 * Envía un correo transaccional mediante Brevo API v3.
 * @param {object} config - Configuración de Brevo.
 * @param {{toEmail: string, subject: string, htmlContent: string, textContent: string}} emailData - Datos del correo.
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

/**
 * Crea o actualiza el contacto en Brevo.
 * @param {object} config - Configuración de Brevo.
 * @param {string} subscriberEmail - Correo validado.
 * @returns {Promise<void>}
 */
async function upsertBrevoContact(config, subscriberEmail) {
    const contactPayload = { email: subscriberEmail, updateEnabled: true };
    if (config.listId) contactPayload.listIds = [config.listId];
    const response = await fetch(BREVO_CONTACTS_URL, {
        method: 'POST',
        headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(contactPayload),
    });
    if (!response.ok) throw new Error(`Brevo contacts respondió ${response.status}: ${await response.text()}`);
}

/**
 * Envía el PDF del lead magnet al conductor suscrito.
 * @param {object} config - Configuración de Brevo.
 * @param {string} subscriberEmail - Correo validado.
 * @returns {Promise<void>}
 */
async function sendBrevoPdfEmail(config, subscriberEmail) {
    const safeUrl = config.pdfUrl;
    const htmlContent = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937;line-height:1.6"><p>Hola, compañero:</p><p>Aquí tienes el PDF con los correos de empresas de autobuses de Madrid y los portales para enviar tu CV.</p><p style="margin:24px 0"><a href="${safeUrl}" style="background:#FBBF24;color:#111827;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">Descargar el PDF</a></p><p style="font-size:13px;color:#4b5563">Si el botón no funciona, copia este enlace:<br><a href="${safeUrl}">${safeUrl}</a></p><p><strong>Consejo rápido:</strong> personaliza cada correo (no mandes copia oculta a todas a la vez) y haz un seguimiento breve a los 10-14 días si no te responden.</p><p style="margin-top:20px"><strong>Julio · Hoja de Ruta Bus</strong></p><hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"><p style="font-size:12px;color:#6b7280">Recibes este correo porque lo solicitaste en Hoja de Ruta Bus. Baja cuando quieras en julioherrera11.jjhl@gmail.com.</p></div>`;
    const textContent = `Hola, compañero:\n\nAquí tienes el PDF con los correos de empresas de autobuses de Madrid y los portales para enviar tu CV.\n\nDescargar el PDF: ${safeUrl}\n\nConsejo rápido: personaliza cada correo (no mandes copia oculta a todas a la vez) y haz un seguimiento breve a los 10-14 días si no te responden.\n\nJulio · Hoja de Ruta Bus\n\nBaja cuando quieras en julioherrera11.jjhl@gmail.com.`;
    await sendBrevoEmail(config, { toEmail: subscriberEmail, subject: EMAIL_SUBJECT, htmlContent, textContent });
}

/**
 * Envía aviso interno por cada nuevo suscriptor sin bloquear la respuesta principal.
 * @param {object} config - Configuración de Brevo.
 * @param {string} subscriberEmail - Correo del suscriptor.
 * @returns {Promise<void>}
 */
async function sendInternalNotification(config, subscriberEmail) {
    const madridTime = formatMadridTimestamp(new Date());
    const listLabel = `${DEFAULT_LIST_NAME} (ID ${config.listId || 3})`;
    const htmlContent = `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6"><p><strong>Correo:</strong> ${subscriberEmail}</p><p><strong>Fecha/hora (Europe/Madrid):</strong> ${madridTime}</p><p><strong>Lista:</strong> ${listLabel}</p></div>`;
    const textContent = `Nuevo suscriptor Lista CV\nCorreo: ${subscriberEmail}\nFecha/hora (Europe/Madrid): ${madridTime}\nLista: ${listLabel}`;
    try {
        await sendBrevoEmail(config, { toEmail: INTERNAL_NOTIFY_EMAIL, subject: INTERNAL_NOTIFY_SUBJECT, htmlContent, textContent });
    } catch (error) {
        console.error('Error en aviso interno de lead-magnet:', error.message);
    }
}

/**
 * Handler principal de Netlify Function para el lead magnet.
 * @param {object} event - Evento HTTP de Netlify.
 * @returns {Promise<{statusCode: number, headers: object, body: string}>}
 */
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return buildJsonResponse(405, { error: 'Método no permitido. Usa POST.' });
    const requestData = parseRequestBody(event.body);
    const subscriberEmail = String(requestData?.email || '').trim().toLowerCase();
    if (!EMAIL_PATTERN.test(subscriberEmail)) return buildJsonResponse(400, { error: 'Introduce un correo electrónico válido.' });
    if (requestData?.consent !== true) return buildJsonResponse(400, { error: 'Debes aceptar el consentimiento para recibir el PDF.' });
    const brevoConfig = readBrevoConfig();
    if (!brevoConfig) return buildJsonResponse(503, { error: 'Brevo todavía no está configurado en el servidor (faltan BREVO_API_KEY, BREVO_SENDER_EMAIL o LEAD_MAGNET_PDF_URL).' });

    try {
        await upsertBrevoContact(brevoConfig, subscriberEmail);
        await sendBrevoPdfEmail(brevoConfig, subscriberEmail);
        await sendInternalNotification(brevoConfig, subscriberEmail);
        return buildJsonResponse(200, { ok: true, message: 'PDF enviado correctamente por correo.' });
    } catch (error) {
        console.error('Error en lead-magnet Brevo:', error.message);
        return buildJsonResponse(502, { error: 'No se pudo enviar el correo en este momento. Inténtalo de nuevo.' });
    }
};
