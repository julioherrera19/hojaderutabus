/**
 * Plantillas de correo para los recursos del lead magnet y soporte de radio.
 */
const { escapeHtml, formatMadridTimestamp } = require('./brevo');

/**
 * Genera el correo con el enlace al PDF de correos de empresas.
 * @param {string} pdfUrl - URL pública del PDF.
 * @returns {{subject: string, htmlContent: string, textContent: string}}
 */
function buildCorreosEmail(pdfUrl) {
    const safeUrl = escapeHtml(pdfUrl);
    return {
        subject: 'Aquí tienes la lista de empresas 🚌',
        htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937;line-height:1.6"><p>Hola, compañero:</p><p>Aquí tienes el PDF con los correos de empresas de autobuses de Madrid y los portales para enviar tu CV.</p><p style="margin:24px 0"><a href="${safeUrl}" style="background:#FBBF24;color:#111827;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">Descargar el PDF</a></p><p style="font-size:13px;color:#4b5563">Si el botón no funciona, copia este enlace:<br><a href="${safeUrl}">${safeUrl}</a></p><p><strong>Consejo rápido:</strong> personaliza cada correo (no mandes copia oculta a todas a la vez) y haz un seguimiento breve a los 10-14 días si no te responden.</p><p style="margin-top:20px"><strong>Julio · Hoja de Ruta Bus</strong></p><hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"><p style="font-size:12px;color:#6b7280">Recibes este correo porque lo solicitaste en Hoja de Ruta Bus. Baja cuando quieras.</p></div>`,
        textContent: `Hola, compañero:\n\nAquí tienes el PDF con los correos de empresas de autobuses de Madrid y los portales para enviar tu CV.\n\nDescargar el PDF: ${pdfUrl}\n\nConsejo rápido: personaliza cada correo (no mandes copia oculta a todas a la vez) y haz un seguimiento breve a los 10-14 días si no te responden.\n\nJulio · Hoja de Ruta Bus`,
    };
}

/**
 * Genera el correo con el enlace al Pack Monitores (Google Drive).
 * @param {string} driveUrl - URL de la carpeta de Drive desde entorno.
 * @returns {{subject: string, htmlContent: string, textContent: string}}
 */
function buildMonitoresEmail(driveUrl) {
    const safeUrl = escapeHtml(driveUrl);
    return {
        subject: 'Aquí tienes el pack para tus monitores 🚌',
        htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937;line-height:1.6"><p>Hola, compañero:</p><p>Aquí tienes el pack de vídeos y fotos listos para los monitores de tu autocar (agua fría 1 €, Coca-Cola 2 € y cerveza 2 €).</p><p style="margin:24px 0"><a href="${safeUrl}" style="background:#FBBF24;color:#111827;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">Descargar el pack</a></p><p style="font-size:13px;color:#4b5563">Si el botón no funciona, copia este enlace:<br><a href="${safeUrl}">${safeUrl}</a></p><p><strong>Consejo rápido:</strong> copia los archivos a un pendrive USB y ponlos en reproducción en bucle en los monitores para vender a bordo.</p><p style="margin-top:20px"><strong>Julio · Hoja de Ruta Bus</strong></p><hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"><p style="font-size:12px;color:#6b7280">Recibes este correo porque lo solicitaste en Hoja de Ruta Bus. Baja cuando quieras.</p></div>`,
        textContent: `Hola, compañero:\n\nAquí tienes el pack de vídeos y fotos listos para los monitores de tu autocar (agua fría 1 €, Coca-Cola 2 € y cerveza 2 €).\n\nDescargar el pack: ${driveUrl}\n\nConsejo rápido: copia los archivos a un pendrive USB y ponlos en reproducción en bucle en los monitores para vender a bordo.\n\nJulio · Hoja de Ruta Bus`,
    };
}

/**
 * Genera el aviso interno de nuevo suscriptor para correos o monitores.
 * @param {{subject: string, subscriberEmail: string, listLabel: string}} data - Datos del aviso.
 * @returns {{subject: string, htmlContent: string, textContent: string}}
 */
function buildInternalLeadNotice({ subject, subscriberEmail, listLabel }) {
    const madridTime = formatMadridTimestamp(new Date());
    const safeEmail = escapeHtml(subscriberEmail);
    const safeList = escapeHtml(listLabel);
    return {
        subject,
        htmlContent: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6"><p><strong>Correo:</strong> ${safeEmail}</p><p><strong>Fecha/hora (Europe/Madrid):</strong> ${madridTime}</p><p><strong>Lista:</strong> ${safeList}</p></div>`,
        textContent: `${subject}\nCorreo: ${subscriberEmail}\nFecha/hora (Europe/Madrid): ${madridTime}\nLista: ${listLabel}`,
    };
}

/**
 * Genera el aviso interno y la confirmación al compañero para soporte de radio.
 * @param {{email: string, model: string, problem: string, message: string}} data - Datos de la incidencia.
 * @returns {{internal: object, confirmation: object}}
 */
function buildRadioSupportEmails({ email, model, problem, message }) {
    const madridTime = formatMadridTimestamp(new Date());
    const safeEmail = escapeHtml(email);
    const safeModel = escapeHtml(model);
    const safeProblem = escapeHtml(problem);
    const safeMessage = escapeHtml(message || 'Sin mensaje adicional');
    return {
        internal: {
            subject: `Radio no compatible: ${model} — ${problem}`,
            htmlContent: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6"><p><strong>Correo:</strong> ${safeEmail}</p><p><strong>Modelo radio/autocar:</strong> ${safeModel}</p><p><strong>Problema:</strong> ${safeProblem}</p><p><strong>Mensaje:</strong> ${safeMessage}</p><p><strong>Fecha/hora (Europe/Madrid):</strong> ${madridTime}</p></div>`,
            textContent: `Radio no compatible: ${model} — ${problem}\nCorreo: ${email}\nModelo radio/autocar: ${model}\nProblema: ${problem}\nMensaje: ${message || 'Sin mensaje adicional'}\nFecha/hora (Europe/Madrid): ${madridTime}`,
        },
        confirmation: {
            subject: 'Recibido, compañero 🚌',
            htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937;line-height:1.6"><p>Hola, compañero:</p><p>Hemos recibido los datos de tu radio (<strong>${safeModel}</strong>). Lo investigamos y te avisamos por correo cuando tu versión esté en la carpeta.</p><p>Si no sabes el modelo exacto, responde a este correo con una foto de la radio o de la pantalla.</p><p style="margin-top:20px"><strong>Julio · Hoja de Ruta Bus</strong></p></div>`,
            textContent: `Hola, compañero:\n\nHemos recibido los datos de tu radio (${model}). Lo investigamos y te avisamos por correo cuando tu versión esté en la carpeta.\n\nSi no sabes el modelo exacto, responde a este correo con una foto de la radio o de la pantalla.\n\nJulio · Hoja de Ruta Bus`,
        },
    };
}

module.exports = { buildCorreosEmail, buildMonitoresEmail, buildInternalLeadNotice, buildRadioSupportEmails };
