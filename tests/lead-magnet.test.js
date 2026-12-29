import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { handler } = require('../netlify/functions/lead-magnet.js');

function saveEnv(keys) {
    return Object.fromEntries(keys.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
    for (const [key, value] of Object.entries(snapshot)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
}

const ENV_KEYS = ['BREVO_API_KEY', 'BREVO_SENDER_EMAIL', 'BREVO_SENDER_NAME', 'BREVO_LIST_ID', 'LEAD_MAGNET_PDF_URL'];

test('GivenNonPostRequest_WhenLeadMagnetCalled_ThenReturns405', async () => {
    // Arrange
    const event = { httpMethod: 'GET' };
    // Act
    const result = await handler(event);
    // Assert
    assert.equal(result.statusCode, 405);
});

test('GivenInvalidEmail_WhenLeadMagnetSubmitted_ThenReturns400', async () => {
    // Arrange
    const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'no-es-correo', consent: true }) };
    // Act
    const result = await handler(event);
    // Assert
    assert.equal(result.statusCode, 400);
});

test('GivenMissingConsent_WhenLeadMagnetSubmitted_ThenReturns400', async () => {
    // Arrange
    const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: false }) };
    // Act
    const result = await handler(event);
    // Assert
    assert.equal(result.statusCode, 400);
});

test('GivenMissingBrevoEnv_WhenLeadMagnetSubmitted_ThenReturns503', async () => {
    // Arrange
    const snapshot = saveEnv(ENV_KEYS);
    for (const key of ENV_KEYS) delete process.env[key];
    const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: true }) };
    try {
        // Act
        const result = await handler(event);
        // Assert
        assert.equal(result.statusCode, 503);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenValidRequestAndBrevoEnv_WhenLeadMagnetSubmitted_ThenCreatesContactSendsPdfAndInternalNotice', async () => {
    // Arrange
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    process.env.BREVO_API_KEY = 'test-key';
    process.env.BREVO_SENDER_EMAIL = 'joselainez.jjhl@gmail.com';
    process.env.BREVO_SENDER_NAME = 'Hoja de Ruta';
    process.env.BREVO_LIST_ID = '3';
    process.env.LEAD_MAGNET_PDF_URL = 'https://hojarutabus.netlify.app/assets/correos-empresas-autobuses-madrid.pdf';
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body), apiKey: options.headers['api-key'] });
        return { ok: true, status: 201, text: async () => '' };
    };
    const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'Conductor@Ejemplo.es', consent: true }) };

    try {
        // Act
        const result = await handler(event);
        // Assert
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.equal(calls[0].url, 'https://api.brevo.com/v3/contacts');
        assert.deepEqual(calls[0].body, { email: 'conductor@ejemplo.es', updateEnabled: true, listIds: [3] });
        assert.equal(calls[1].url, 'https://api.brevo.com/v3/smtp/email');
        assert.equal(calls[1].body.subject, 'Aquí tienes la lista de empresas 🚌');
        assert.equal(calls[1].body.to[0].email, 'conductor@ejemplo.es');
        assert.match(calls[1].body.htmlContent, /Hola, compañero:/);
        assert.match(calls[1].body.htmlContent, /Descargar el PDF/);
        assert.match(calls[1].body.htmlContent, /10-14 días/);
        assert.match(calls[1].body.htmlContent, /Julio · Hoja de Ruta Bus/);
        assert.match(calls[1].body.htmlContent, /https:\/\/hojarutabus\.netlify\.app\/assets\/correos-empresas-autobuses-madrid\.pdf/);
        assert.match(calls[1].body.textContent, /https:\/\/hojarutabus\.netlify\.app\/assets\/correos-empresas-autobuses-madrid\.pdf/);
        assert.equal(calls[2].url, 'https://api.brevo.com/v3/smtp/email');
        assert.equal(calls[2].body.sender.email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[2].body.to[0].email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[2].body.subject, 'Nuevo suscriptor Lista CV 🚌');
        assert.match(calls[2].body.htmlContent, /conductor@ejemplo\.es/);
        assert.match(calls[2].body.htmlContent, /Hoja Ruta Lista CV \(ID 3\)/);
        assert.match(calls[2].body.textContent, /Europe\/Madrid/);
        assert.doesNotMatch(calls[2].body.htmlContent, /test-key/);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenInternalNotificationFails_WhenLeadMagnetSubmitted_ThenStillReturns200', async () => {
    // Arrange
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    process.env.BREVO_API_KEY = 'test-key';
    process.env.BREVO_SENDER_EMAIL = 'joselainez.jjhl@gmail.com';
    process.env.BREVO_LIST_ID = '3';
    process.env.LEAD_MAGNET_PDF_URL = 'https://hojarutabus.netlify.app/assets/correos-empresas-autobuses-madrid.pdf';
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        if (calls.length === 3) return { ok: false, status: 500, text: async () => 'Brevo interno caído' };
        return { ok: true, status: 201, text: async () => '' };
    };
    const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: true }) };

    try {
        // Act
        const result = await handler(event);
        // Assert
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.equal(calls[1].body.to[0].email, 'conductor@ejemplo.es');
        assert.equal(calls[2].body.to[0].email, 'joselainez.jjhl@gmail.com');
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});
