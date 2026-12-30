import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { handler } = require('../netlify/functions/lead-magnet.js');

const ENV_KEYS = [
    'BREVO_API_KEY',
    'BREVO_SENDER_EMAIL',
    'BREVO_SENDER_NAME',
    'BREVO_LIST_ID',
    'LEAD_MAGNET_PDF_URL',
    'MONITORES_DRIVE_URL',
    'BREVO_MONITORES_LIST_ID',
    'MAPA_URL',
    'BREVO_MAPA_LIST_ID',
];

function saveEnv(keys) {
    return Object.fromEntries(keys.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
    for (const [key, value] of Object.entries(snapshot)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
}

function setBaseEnv(extra = {}) {
    process.env.BREVO_API_KEY = 'test-key';
    process.env.BREVO_SENDER_EMAIL = 'joselainez.jjhl@gmail.com';
    process.env.BREVO_SENDER_NAME = 'Hoja de Ruta';
    Object.assign(process.env, extra);
}

test('GivenNonPostRequest_WhenLeadMagnetCalled_ThenReturns405', async () => {
    const result = await handler({ httpMethod: 'GET' });
    assert.equal(result.statusCode, 405);
});

test('GivenInvalidEmail_WhenLeadMagnetSubmitted_ThenReturns400', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    setBaseEnv({ LEAD_MAGNET_PDF_URL: 'https://ejemplo.es/test.pdf' });
    try {
        const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ email: 'no-es-correo', consent: true }) });
        assert.equal(result.statusCode, 400);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenMissingConsent_WhenLeadMagnetSubmitted_ThenReturns400', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    setBaseEnv({ LEAD_MAGNET_PDF_URL: 'https://ejemplo.es/test.pdf' });
    try {
        const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: false }) });
        assert.equal(result.statusCode, 400);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenMissingBrevoEnv_WhenLeadMagnetSubmitted_ThenReturns503', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    for (const key of ENV_KEYS) delete process.env[key];
    try {
        const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: true }) });
        assert.equal(result.statusCode, 503);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenValidCorreosRequest_WhenSubmitted_ThenCreatesContactSendsPdfAndInternalNotice', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    setBaseEnv({ BREVO_LIST_ID: '3', LEAD_MAGNET_PDF_URL: 'https://hojarutabus.netlify.app/assets/correos-empresas-autobuses-madrid.pdf' });
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ email: 'Conductor@Ejemplo.es', consent: true }) });
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.deepEqual(calls[0].body, { email: 'conductor@ejemplo.es', updateEnabled: true, listIds: [3] });
        assert.equal(calls[1].body.subject, 'Aquí tienes la lista de empresas 🚌');
        assert.match(calls[1].body.htmlContent, /Hola, compañero:/);
        assert.match(calls[1].body.htmlContent, /Descargar el PDF/);
        assert.match(calls[1].body.htmlContent, /Julio · Hoja de Ruta Bus/);
        assert.equal(calls[2].body.to[0].email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[2].body.subject, 'Nuevo suscriptor Lista CV 🚌');
        assert.doesNotMatch(calls[2].body.htmlContent, /test-key/);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenInternalNoticeFails_WhenCorreosSubmitted_ThenStillReturns200', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    setBaseEnv({ BREVO_LIST_ID: '3', LEAD_MAGNET_PDF_URL: 'https://hojarutabus.netlify.app/assets/correos-empresas-autobuses-madrid.pdf' });
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        if (calls.length === 3) return { ok: false, status: 500, text: async () => 'Brevo interno caído' };
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({ httpMethod: 'POST', body: JSON.stringify({ email: 'conductor@ejemplo.es', consent: true }) });
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenValidMonitoresRequest_WhenSubmitted_ThenCreatesContactSendsPackAndInternalNotice', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    setBaseEnv({ MONITORES_DRIVE_URL: 'https://drive.example.test/pack-monitores', BREVO_MONITORES_LIST_ID: '9' });
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'monitores', email: 'Compa@Bus.es', consent: true }),
        });
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.deepEqual(calls[0].body, { email: 'compa@bus.es', updateEnabled: true, listIds: [9] });
        assert.equal(calls[1].body.subject, 'Aquí tienes el pack para tus monitores 🚌');
        assert.match(calls[1].body.htmlContent, /Hola, compañero:/);
        assert.match(calls[1].body.htmlContent, /Descargar el pack/);
        assert.match(calls[1].body.htmlContent, /https:\/\/drive\.example\.test\/pack-monitores/);
        assert.match(calls[1].body.htmlContent, /bucle/);
        assert.match(calls[1].body.htmlContent, /Julio · Hoja de Ruta Bus/);
        assert.equal(calls[2].body.to[0].email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[2].body.subject, 'Nuevo suscriptor Pack Monitores 🚌');
        assert.match(calls[2].body.htmlContent, /ID 9/);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenMissingMonitoresEnv_WhenMonitoresSubmitted_ThenReturns503', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    for (const key of ENV_KEYS) delete process.env[key];
    setBaseEnv();
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'monitores', email: 'compa@bus.es', consent: true }),
        });
        assert.equal(result.statusCode, 503);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenValidRadioSupportRequest_WhenSubmitted_ThenAddsContactAndSendsBothEmails', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    setBaseEnv({ BREVO_MONITORES_LIST_ID: '9' });
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({
                resource: 'soporte_radio',
                email: 'compa@bus.es',
                model: 'Actia Irizar i6s',
                problem: 'No lee el USB',
                message: 'Pendrive FAT32 de 16GB',
                website: '',
            }),
        });
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.deepEqual(calls[0].body, { email: 'compa@bus.es', updateEnabled: true, listIds: [9] });
        assert.equal(calls[1].body.to[0].email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[1].body.subject, 'Radio no compatible: Actia Irizar i6s — No lee el USB');
        assert.match(calls[1].body.htmlContent, /Pendrive FAT32 de 16GB/);
        assert.equal(calls[2].body.to[0].email, 'compa@bus.es');
        assert.equal(calls[2].body.subject, 'Recibido, compañero 🚌');
        assert.match(calls[2].body.htmlContent, /foto de la radio o de la pantalla/);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenMissingModelOrProblem_WhenRadioSupportSubmitted_ThenReturns400', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    setBaseEnv({ BREVO_MONITORES_LIST_ID: '9' });
    try {
        const missingModel = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'soporte_radio', email: 'compa@bus.es', model: '', problem: 'Otro' }),
        });
        const badProblem = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'soporte_radio', email: 'compa@bus.es', model: 'Bosch', problem: 'Inventado' }),
        });
        assert.equal(missingModel.statusCode, 400);
        assert.equal(badProblem.statusCode, 400);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenHoneypotFilled_WhenRadioSupportSubmitted_ThenReturns200WithoutCallingBrevo', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    let fetchCalled = false;
    setBaseEnv({ BREVO_MONITORES_LIST_ID: '9' });
    global.fetch = async () => {
        fetchCalled = true;
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({
                resource: 'soporte_radio',
                email: 'spam@bot.es',
                model: 'Spam',
                problem: 'Otro',
                website: 'https://spam.example',
            }),
        });
        assert.equal(result.statusCode, 200);
        assert.equal(fetchCalled, false);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenMissingMonitoresListEnv_WhenRadioSupportSubmitted_ThenReturns503', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    for (const key of ENV_KEYS) delete process.env[key];
    setBaseEnv();
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'soporte_radio', email: 'compa@bus.es', model: 'Actia', problem: 'Otro' }),
        });
        assert.equal(result.statusCode, 503);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenValidMapaRequest_WhenSubmitted_ThenCreatesContactSendsMapaAndInternalNotice', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    const calls = [];
    setBaseEnv({ MAPA_URL: 'https://maps.example.test/puntos-autocares', BREVO_MAPA_LIST_ID: '5' });
    global.fetch = async (url, options) => {
        calls.push({ url, body: JSON.parse(options.body) });
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'mapa', email: 'Ruta@Bus.es', consent: true, website: '' }),
        });
        assert.equal(result.statusCode, 200);
        assert.equal(calls.length, 3);
        assert.deepEqual(calls[0].body, { email: 'ruta@bus.es', updateEnabled: true, listIds: [5] });
        assert.equal(calls[1].body.subject, 'Aquí tienes el mapa de puntos 🚌');
        assert.match(calls[1].body.htmlContent, /https:\/\/hojarutabus\.netlify\.app\/assets\/mapa-correo\.webp/);
        assert.match(calls[1].body.htmlContent, /alt="Mapa de puntos para autocares en España y Europa"/);
        assert.match(calls[1].body.htmlContent, /Simplemente te comparto esta copia de Google Maps de la comunidad: pulsa y se te abre en Google Maps, no es una aplicación aparte ni tienes que instalar nada\./);
        assert.match(calls[1].body.htmlContent, /https:\/\/maps\.example\.test\/puntos-autocares/);
        assert.match(calls[1].body.htmlContent, /3,70 \/ 3,90/);
        assert.match(calls[1].body.htmlContent, /carga y descarga/);
        assert.match(calls[1].body.htmlContent, /restricciones/);
        assert.match(calls[1].body.htmlContent, /España y también por Europa/);
        assert.match(calls[1].body.htmlContent, /circuitos internacionales/);
        assert.match(calls[1].body.htmlContent, /mapa público de la comunidad/);
        assert.match(calls[1].body.htmlContent, /señalización real/);
        assert.match(calls[1].body.htmlContent, /Julio · Hoja de Ruta Bus/);
        assert.equal(calls[2].body.to[0].email, 'joselainez.jjhl@gmail.com');
        assert.equal(calls[2].body.subject, 'Nuevo suscriptor Mapa de Puntos 🚌');
        assert.match(calls[2].body.htmlContent, /ID 5/);
        assert.doesNotMatch(calls[2].body.htmlContent, /test-key/);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenInvalidEmailOrMissingConsent_WhenMapaSubmitted_ThenReturns400', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    setBaseEnv({ MAPA_URL: 'https://maps.example.test/puntos-autocares', BREVO_MAPA_LIST_ID: '5' });
    try {
        const badEmail = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'mapa', email: 'no-valido', consent: true, website: '' }),
        });
        const noConsent = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'mapa', email: 'ruta@bus.es', consent: false, website: '' }),
        });
        assert.equal(badEmail.statusCode, 400);
        assert.equal(noConsent.statusCode, 400);
    } finally {
        restoreEnv(snapshot);
    }
});

test('GivenHoneypotFilled_WhenMapaSubmitted_ThenReturns200WithoutCallingBrevo', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    const originalFetch = global.fetch;
    let fetchCalled = false;
    setBaseEnv({ MAPA_URL: 'https://maps.example.test/puntos-autocares', BREVO_MAPA_LIST_ID: '5' });
    global.fetch = async () => {
        fetchCalled = true;
        return { ok: true, status: 201, text: async () => '' };
    };
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'mapa', email: 'bot@spam.es', consent: true, website: 'https://spam.test' }),
        });
        assert.equal(result.statusCode, 200);
        assert.equal(fetchCalled, false);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('GivenMissingMapaEnv_WhenMapaSubmitted_ThenReturns503', async () => {
    const snapshot = saveEnv(ENV_KEYS);
    for (const key of ENV_KEYS) delete process.env[key];
    setBaseEnv();
    try {
        const result = await handler({
            httpMethod: 'POST',
            body: JSON.stringify({ resource: 'mapa', email: 'ruta@bus.es', consent: true, website: '' }),
        });
        assert.equal(result.statusCode, 503);
    } finally {
        restoreEnv(snapshot);
    }
});
