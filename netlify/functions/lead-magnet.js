/**
 * Netlify Function: /api/lead-magnet
 * Gestiona recursos: "correos" (PDF), "monitores" (Drive), "mapa" y "soporte_radio".
 */
const { parsePositiveInt, upsertBrevoContact, sendBrevoEmail } = require('./lib/brevo');
const { buildCorreosEmail, buildMonitoresEmail, buildMapaEmail, buildInternalLeadNotice, buildRadioSupportEmails } = require('./lib/email-templates');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INTERNAL_NOTIFY_EMAIL = 'joselainez.jjhl@gmail.com';
const RADIO_PROBLEMS = [
    'No lee el USB',
    'Lee el USB pero no el vídeo',
    'Se ve cortado o deformado',
    'Se ve pero sin sonido',
    'Otro',
];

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
 * Parsea de forma segura el cuerpo JSON de la petición.
 * @param {string|undefined} rawBody - Cuerpo en texto.
 * @returns {object|null}
 */
function parseRequestBody(rawBody) {
    if (!rawBody) return null;
    try { return JSON.parse(rawBody); } catch { return null; }
}

/**
 * Lee las credenciales base de Brevo desde entorno.
 * @returns {{apiKey: string, senderEmail: string, senderName: string}|null}
 */
function readBaseBrevoConfig() {
    const apiKey = (process.env.BREVO_API_KEY || '').trim();
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
    if (!apiKey || !senderEmail) return null;
    const senderName = (process.env.BREVO_SENDER_NAME || 'Hoja de Ruta Bus').trim();
    return { apiKey, senderEmail, senderName };
}

/**
 * Envía el aviso interno de forma no bloqueante.
 * @param {object} config - Configuración base de Brevo.
 * @param {{subject: string, htmlContent: string, textContent: string}} emailData - Contenido del aviso.
 * @returns {Promise<void>}
 */
async function sendNonBlockingInternalNotice(config, emailData) {
    try {
        await sendBrevoEmail(config, { toEmail: INTERNAL_NOTIFY_EMAIL, ...emailData });
    } catch (error) {
        console.error('Error en aviso interno de lead-magnet:', error.message);
    }
}

/**
 * Procesa los recursos de lead magnet ("correos", "monitores" o "mapa").
 * @param {object} baseConfig - Credenciales base de Brevo.
 * @param {'correos'|'monitores'|'mapa'} resource - Tipo de recurso.
 * @param {object} requestData - Datos validados del request.
 * @returns {Promise<{statusCode: number, headers: object, body: string}>}
 */
async function handleLeadResource(baseConfig, resource, requestData) {
    if (String(requestData?.website || '').trim()) return buildJsonResponse(200, { ok: true, message: 'Recibido.' });
    const subscriberEmail = String(requestData?.email || '').trim().toLowerCase();
    if (!EMAIL_PATTERN.test(subscriberEmail)) return buildJsonResponse(400, { error: 'Introduce un correo electrónico válido.' });
    if (requestData?.consent !== true) return buildJsonResponse(400, { error: 'Debes aceptar el consentimiento para continuar.' });

    const resourceMap = {
        mapa: { urlEnv: 'MAPA_URL', listEnv: 'BREVO_MAPA_LIST_ID', requireList: true, buildEmail: buildMapaEmail, notice: 'Nuevo suscriptor Mapa de Puntos 🚌', listName: 'Mapa de Puntos', okMsg: 'Enlace al mapa enviado correctamente.' },
        monitores: { urlEnv: 'MONITORES_DRIVE_URL', listEnv: 'BREVO_MONITORES_LIST_ID', requireList: true, buildEmail: buildMonitoresEmail, notice: 'Nuevo suscriptor Pack Monitores 🚌', listName: 'Pack Monitores', okMsg: 'Enlace al pack enviado correctamente.' },
        correos: { urlEnv: 'LEAD_MAGNET_PDF_URL', listEnv: 'BREVO_LIST_ID', requireList: false, buildEmail: buildCorreosEmail, notice: 'Nuevo suscriptor Lista CV 🚌', listName: 'Hoja Ruta Lista CV', okMsg: 'PDF enviado correctamente por correo.' },
    };
    const cfg = resourceMap[resource] || resourceMap.correos;
    const targetUrl = (process.env[cfg.urlEnv] || '').trim();
    const listId = parsePositiveInt(process.env[cfg.listEnv]);
    if (!targetUrl || (cfg.requireList && !listId)) return buildJsonResponse(503, { error: `Faltan variables de entorno (${cfg.urlEnv} o ${cfg.listEnv}).` });

    await upsertBrevoContact(baseConfig, subscriberEmail, listId);
    await sendBrevoEmail(baseConfig, { toEmail: subscriberEmail, ...cfg.buildEmail(targetUrl) });
    await sendNonBlockingInternalNotice(baseConfig, buildInternalLeadNotice({ subject: cfg.notice, subscriberEmail, listLabel: `${cfg.listName} (ID ${listId || 3})` }));
    return buildJsonResponse(200, { ok: true, message: cfg.okMsg });
}

/**
 * Procesa solicitudes de soporte para radios no compatibles.
 * @param {object} baseConfig - Credenciales base de Brevo.
 * @param {object} requestData - Datos del formulario.
 * @returns {Promise<{statusCode: number, headers: object, body: string}>}
 */
async function handleRadioSupport(baseConfig, requestData) {
    if (String(requestData?.website || '').trim()) return buildJsonResponse(200, { ok: true, message: 'Recibido.' });
    const subscriberEmail = String(requestData?.email || '').trim().toLowerCase();
    const model = String(requestData?.model || '').trim();
    const problem = String(requestData?.problem || '').trim();
    const message = String(requestData?.message || '').trim().slice(0, 1000);
    if (!EMAIL_PATTERN.test(subscriberEmail)) return buildJsonResponse(400, { error: 'Introduce un correo electrónico válido.' });
    if (!model) return buildJsonResponse(400, { error: 'Indica la marca o modelo de la radio o del autocar.' });
    if (!RADIO_PROBLEMS.includes(problem)) return buildJsonResponse(400, { error: 'Selecciona el problema de la lista.' });

    const listId = parsePositiveInt(process.env.BREVO_MONITORES_LIST_ID);
    if (!listId) return buildJsonResponse(503, { error: 'Falta la variable de entorno BREVO_MONITORES_LIST_ID.' });
    const { internal, confirmation } = buildRadioSupportEmails({ email: subscriberEmail, model, problem, message });
    await upsertBrevoContact(baseConfig, subscriberEmail, listId);
    await sendBrevoEmail(baseConfig, { toEmail: INTERNAL_NOTIFY_EMAIL, ...internal });
    await sendBrevoEmail(baseConfig, { toEmail: subscriberEmail, ...confirmation });
    return buildJsonResponse(200, { ok: true, message: 'Recibido. Te escribimos a tu correo cuando tu versión esté lista.' });
}

/**
 * Handler principal de Netlify Function para /api/lead-magnet.
 * @param {object} event - Evento HTTP de Netlify.
 * @returns {Promise<{statusCode: number, headers: object, body: string}>}
 */
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return buildJsonResponse(405, { error: 'Método no permitido. Usa POST.' });
    const requestData = parseRequestBody(event.body);
    const resource = String(requestData?.resource || 'correos').trim();
    if (String(requestData?.website || '').trim()) {
        return buildJsonResponse(200, { ok: true, message: 'Recibido.' });
    }
    const baseConfig = readBaseBrevoConfig();
    if (!baseConfig) return buildJsonResponse(503, { error: 'Brevo todavía no está configurado en el servidor (faltan BREVO_API_KEY o BREVO_SENDER_EMAIL).' });

    try {
        if (resource === 'soporte_radio') return await handleRadioSupport(baseConfig, requestData);
        if (resource === 'monitores') return await handleLeadResource(baseConfig, 'monitores', requestData);
        if (resource === 'mapa') return await handleLeadResource(baseConfig, 'mapa', requestData);
        return await handleLeadResource(baseConfig, 'correos', requestData);
    } catch (error) {
        console.error('Error en lead-magnet Brevo:', error.message);
        return buildJsonResponse(502, { error: 'No se pudo enviar el correo en este momento. Inténtalo de nuevo.' });
    }
};
