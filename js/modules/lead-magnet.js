/**
 * Módulo de Lead Magnet (correo -> PDF via Brevo).
 * Separado de app.js y submissions.js bajo SRP.
 */
const LEAD_MAGNET_CONFIG = {
    ENDPOINT_URL: '/api/lead-magnet',
    STORAGE_KEY: 'hojaderutabus_lead_magnet_submitted',
    EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    FEEDBACK_CLASSES: {
        error: 'text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-3 mt-3',
        success: 'text-sm text-green-800 dark:text-green-200 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-3 mt-3',
    },
};

/**
 * Inicializa el formulario del lead magnet de PDF y su feedback visual.
 * @returns {void}
 */
export function initLeadMagnet() {
    const leadMagnetForm = document.getElementById('leadMagnetForm');
    if (!leadMagnetForm) return;

    const feedbackBox = document.getElementById('leadMagnetFeedback');
    restorePreviousConfirmation(feedbackBox);

    leadMagnetForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        await handleLeadMagnetSubmit(leadMagnetForm, feedbackBox);
    });
}

/**
 * Valida y envía el correo del conductor al endpoint de Brevo.
 * @param {HTMLFormElement} leadMagnetForm - Formulario del lead magnet.
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @returns {Promise<void>}
 */
async function handleLeadMagnetSubmit(leadMagnetForm, feedbackBox) {
    const formData = new FormData(leadMagnetForm);
    const subscriberEmail = String(formData.get('email') || '').trim();
    const hasPrivacyConsent = formData.get('lead_privacy') === 'si';

    if (!LEAD_MAGNET_CONFIG.EMAIL_PATTERN.test(subscriberEmail)) {
        renderFeedback(feedbackBox, 'error', 'Introduce un correo electrónico válido para enviarte el PDF.');
        return;
    }
    if (!hasPrivacyConsent) {
        renderFeedback(feedbackBox, 'error', 'Marca la casilla de consentimiento para poder enviarte el PDF.');
        return;
    }

    const submitButton = leadMagnetForm.querySelector('button[type="submit"]');
    const originalButtonHtml = submitButton ? submitButton.innerHTML : '';
    setSubmitButtonState(submitButton, true, 'Enviando...');

    try {
        const response = await fetch(LEAD_MAGNET_CONFIG.ENDPOINT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: subscriberEmail,
                source: 'lead_magnet_madrid_pdf',
                consent: true,
            }),
        });

        const responsePayload = await response.json().catch(() => ({}));
        if (!response.ok) {
            const errorMessage = responsePayload.error || 'No se pudo enviar el correo en este momento.';
            renderFeedback(feedbackBox, 'error', errorMessage);
            return;
        }

        localStorage.setItem(LEAD_MAGNET_CONFIG.STORAGE_KEY, 'true');
        leadMagnetForm.reset();
        renderSuccessFeedback(feedbackBox);
    } catch (error) {
        console.error('Error al enviar lead magnet:', error);
        renderFeedback(feedbackBox, 'error', 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos minutos.');
    } finally {
        setSubmitButtonState(submitButton, false, originalButtonHtml);
    }
}

/**
 * Restaura el aviso si el usuario ya solicitó el PDF en este dispositivo.
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @returns {void}
 */
function restorePreviousConfirmation(feedbackBox) {
    if (!feedbackBox) return;
    if (localStorage.getItem(LEAD_MAGNET_CONFIG.STORAGE_KEY) !== 'true') return;
    renderSuccessFeedback(feedbackBox);
}

/**
 * Renderiza el mensaje de éxito tras el envío por Brevo.
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @returns {void}
 */
function renderSuccessFeedback(feedbackBox) {
    if (!feedbackBox) return;
    renderFeedback(
        feedbackBox,
        'success',
        'Listo. Revisa tu correo: te acabo de enviar el PDF. Si no lo ves, mira en spam/promociones.'
    );
}

/**
 * Muestra un mensaje de estado seguro (textContent).
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @param {'error'|'success'} variant - Tipo visual del mensaje.
 * @param {string} messageText - Texto plano a mostrar.
 * @returns {void}
 */
function renderFeedback(feedbackBox, variant, messageText) {
    if (!feedbackBox) return;
    feedbackBox.className = LEAD_MAGNET_CONFIG.FEEDBACK_CLASSES[variant];
    feedbackBox.textContent = messageText;
    feedbackBox.classList.remove('hidden');
}

/**
 * Actualiza el estado de bloqueo y texto del botón de envío.
 * @param {HTMLButtonElement|null} submitButton - Botón del formulario.
 * @param {boolean} isDisabled - Si debe estar deshabilitado.
 * @param {string} labelHtml - Contenido HTML del botón.
 * @returns {void}
 */
function setSubmitButtonState(submitButton, isDisabled, labelHtml) {
    if (!submitButton) return;
    submitButton.disabled = isDisabled;
    submitButton.innerHTML = labelHtml;
}
