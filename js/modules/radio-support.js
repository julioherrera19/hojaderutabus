/**
 * Módulo de soporte para radios no compatibles (Bloque 9).
 * Reutiliza helpers visuales de lead-magnet.js bajo SRP.
 */
import { renderFeedback, setButtonLoading } from './lead-magnet.js';

const ENDPOINT_URL = '/api/lead-magnet';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUCCESS_MESSAGE = 'Recibido. Te escribimos a tu correo cuando tu versión esté lista.';

/**
 * Inicializa el enlace desplegable y el mini-formulario de soporte de radio.
 * @returns {void}
 */
export function initRadioSupport() {
    const toggleBtn = document.getElementById('radioSupportToggle');
    const panel = document.getElementById('radioSupportPanel');
    const form = document.getElementById('radioSupportForm');
    if (!toggleBtn || !panel || !form) return;

    toggleBtn.addEventListener('click', () => {
        const isHidden = panel.classList.toggle('hidden');
        toggleBtn.setAttribute('aria-expanded', String(!isHidden));
    });

    const feedbackBox = document.getElementById('radioSupportFeedback');
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        await handleRadioSupportSubmit(form, feedbackBox);
    });
}

/**
 * Valida y envía la solicitud de radio no compatible a /api/lead-magnet.
 * @param {HTMLFormElement} form - Formulario de soporte.
 * @param {HTMLElement|null} feedbackBox - Contenedor de feedback.
 * @returns {Promise<void>}
 */
async function handleRadioSupportSubmit(form, feedbackBox) {
    const formData = new FormData(form);
    const email = String(formData.get('email') || '').trim();
    const model = String(formData.get('model') || '').trim();
    const problem = String(formData.get('problem') || '').trim();
    const message = String(formData.get('message') || '').trim();
    const website = String(formData.get('website') || '').trim();

    if (!EMAIL_PATTERN.test(email)) {
        renderFeedback(feedbackBox, 'error', 'Introduce un correo electrónico válido.');
        return;
    }
    if (!model) {
        renderFeedback(feedbackBox, 'error', 'Indica la marca o modelo de tu radio o del autocar.');
        return;
    }
    if (!problem) {
        renderFeedback(feedbackBox, 'error', 'Selecciona el problema que tienes en la lista.');
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    const originalHtml = submitButton ? submitButton.innerHTML : '';
    setButtonLoading(submitButton, true, 'Enviando...');

    try {
        const response = await fetch(ENDPOINT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resource: 'soporte_radio', email, model, problem, message, website }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            renderFeedback(feedbackBox, 'error', payload.error || 'No se pudo enviar la solicitud ahora mismo.');
            return;
        }
        form.reset();
        renderFeedback(feedbackBox, 'success', SUCCESS_MESSAGE);
    } catch (error) {
        console.error('Error al enviar soporte de radio:', error);
        renderFeedback(feedbackBox, 'error', 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos minutos.');
    } finally {
        setButtonLoading(submitButton, false, originalHtml);
    }
}
