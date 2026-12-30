/**
 * Módulo de Lead Magnets (correo -> PDF de empresas y Pack Monitores).
 * Reutiliza la misma lógica de validación, estado de carga y feedback para ambos formularios.
 */
const ENDPOINT_URL = '/api/lead-magnet';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FEEDBACK_CLASSES = {
    error: 'text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-3 mt-3',
    success: 'text-sm text-green-800 dark:text-green-200 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-3 mt-3',
};

const LEAD_FORMS = [
    {
        formId: 'leadMagnetForm',
        feedbackId: 'leadMagnetFeedback',
        resource: 'correos',
        storageKey: 'hojaderutabus_lead_magnet_submitted',
        successMessage: 'Listo. Revisa tu correo: te acabo de enviar el PDF. Si no lo ves, mira en spam/promociones.',
    },
    {
        formId: 'monitoresForm',
        feedbackId: 'monitoresFeedback',
        resource: 'monitores',
        storageKey: 'hojaderutabus_monitores_submitted',
        successMessage: 'Listo. Revisa tu correo: te acabo de enviar el enlace al pack. Si no lo ves, mira en spam/promociones.',
    },
    {
        formId: 'mapaForm',
        feedbackId: 'mapaFeedback',
        resource: 'mapa',
        storageKey: 'hojaderutabus_mapa_submitted',
        successMessage: 'Listo. Revisa tu correo: te acabo de enviar el enlace al mapa. Si no lo ves, mira en spam/promociones.',
    },
];

/**
 * Inicializa todos los formularios de lead magnet configurados en la página.
 * @returns {void}
 */
export function initLeadMagnet() {
    LEAD_FORMS.forEach(bindLeadForm);
}

/**
 * Enlaza la validación y el envío de un formulario de lead magnet concreto.
 * @param {{formId: string, feedbackId: string, resource: string, storageKey: string, successMessage: string}} formConfig - Configuración del formulario.
 * @returns {void}
 */
function bindLeadForm(formConfig) {
    const formElement = document.getElementById(formConfig.formId);
    if (!formElement) return;

    const feedbackBox = document.getElementById(formConfig.feedbackId);
    if (localStorage.getItem(formConfig.storageKey) === 'true') {
        renderFeedback(feedbackBox, 'success', formConfig.successMessage);
    }

    formElement.addEventListener('submit', async (event) => {
        event.preventDefault();
        await handleLeadSubmit(formElement, feedbackBox, formConfig);
    });
}

/**
 * Valida y envía el correo del conductor al endpoint de Brevo.
 * @param {HTMLFormElement} formElement - Formulario enviado.
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @param {{resource: string, storageKey: string, successMessage: string}} formConfig - Configuración del recurso.
 * @returns {Promise<void>}
 */
async function handleLeadSubmit(formElement, feedbackBox, formConfig) {
    const formData = new FormData(formElement);
    const subscriberEmail = String(formData.get('email') || '').trim();
    const hasPrivacyConsent = formData.get('lead_privacy') === 'si';
    const website = String(formData.get('website') || '').trim();

    if (!EMAIL_PATTERN.test(subscriberEmail)) {
        renderFeedback(feedbackBox, 'error', 'Introduce un correo electrónico válido para continuar.');
        return;
    }
    if (!hasPrivacyConsent) {
        renderFeedback(feedbackBox, 'error', 'Marca la casilla de consentimiento para poder enviarte el correo.');
        return;
    }

    const submitButton = formElement.querySelector('button[type="submit"]');
    const originalHtml = submitButton ? submitButton.innerHTML : '';
    setButtonLoading(submitButton, true, 'Enviando...');

    try {
        const response = await fetch(ENDPOINT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: subscriberEmail, resource: formConfig.resource, consent: true, website }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            renderFeedback(feedbackBox, 'error', payload.error || 'No se pudo enviar el correo en este momento.');
            return;
        }
        localStorage.setItem(formConfig.storageKey, 'true');
        formElement.reset();
        renderFeedback(feedbackBox, 'success', formConfig.successMessage);
    } catch (error) {
        console.error(`Error al enviar ${formConfig.resource}:`, error);
        renderFeedback(feedbackBox, 'error', 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos minutos.');
    } finally {
        setButtonLoading(submitButton, false, originalHtml);
    }
}

/**
 * Muestra un mensaje de estado seguro (textContent).
 * @param {HTMLElement|null} feedbackBox - Contenedor de mensajes.
 * @param {'error'|'success'} variant - Tipo visual del mensaje.
 * @param {string} messageText - Texto plano a mostrar.
 * @returns {void}
 */
export function renderFeedback(feedbackBox, variant, messageText) {
    if (!feedbackBox) return;
    feedbackBox.className = FEEDBACK_CLASSES[variant];
    feedbackBox.textContent = messageText;
    feedbackBox.classList.remove('hidden');
}

/**
 * Actualiza el estado de bloqueo y texto de un botón de envío.
 * @param {HTMLButtonElement|null} button - Botón del formulario.
 * @param {boolean} isDisabled - Si debe deshabilitarse.
 * @param {string} labelHtml - HTML interno del botón.
 * @returns {void}
 */
export function setButtonLoading(button, isDisabled, labelHtml) {
    if (!button) return;
    button.disabled = isDisabled;
    button.innerHTML = labelHtml;
}
