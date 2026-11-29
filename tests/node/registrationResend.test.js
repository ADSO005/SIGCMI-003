import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../../config/db.js';
import RegistroPendiente from '../../models/RegistroPendiente.js';
import { register } from '../../controllers/auth/register.js';
import { resendRegistration } from '../../controllers/auth/resendRegistration.js';

test('fallo de correo permite reintentar y reenvio respeta el vencimiento y limite', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/);
    const original = { fetch: globalThis.fetch, key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM, base: process.env.BACKEND_URL };
    const body = { nombres: 'Ana', apellidos: 'Prueba', email: 'pending-retry@test.invalid', telefono: '3001234567', fechaNacimiento: '1990-01-01', tipoDocumento: 'CC', numeroDocumento: '99887766', departamento: 'Antioquia', ciudad: 'Medellin', password: 'Prueba123!', confirmPassword: 'Prueba123!' };
    const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, render(view, data) { this.view = view; this.data = data; return this; } });
    try {
        process.env.RESEND_API_KEY = 'test-key'; process.env.EMAIL_FROM = 'test@example.invalid'; process.env.BACKEND_URL = 'https://example.invalid';
        globalThis.fetch = async () => ({ ok: false, status: 500 });
        const failed = response();
        await register({ body }, failed);
        assert.equal(failed.statusCode, 503);
        assert.equal(await RegistroPendiente.findOne({ where: { correo: body.email } }), null);
        const messages = [];
        globalThis.fetch = async (_, options) => { messages.push(JSON.parse(options.body)); return { ok: true }; };
        const success = response();
        await register({ body }, success);
        assert.ok(success.data.mensaje);
        const pending = await RegistroPendiente.findOne({ where: { correo: body.email } });
        assert.ok(pending);
        const originalToken = pending.token;
        const expiresAt = pending.token_expira.getTime();
        for (let i = 0; i < 3; i++) {
            const res = response();
            await resendRegistration({ body: { correo: body.email }, ip: 'test-ip' }, res);
            assert.equal(res.statusCode, 200);
            assert.ok(res.data.mensaje);
        }
        assert.equal(messages.length, 4);
        await pending.reload();
        assert.equal(pending.token, originalToken);
        assert.equal(pending.token_expira.getTime(), expiresAt);
        const limited = response();
        await resendRegistration({ body: { correo: body.email }, ip: 'test-ip' }, limited);
        assert.equal(limited.statusCode, 429);
        assert.equal(messages.length, 4);
        await pending.update({ correo: 'expired-retry@test.invalid', token_expira: new Date(Date.now() - 1000) });
        const expired = response();
        await resendRegistration({ body: { correo: 'expired-retry@test.invalid' }, ip: 'other-ip' }, expired);
        assert.equal(expired.statusCode, 200);
        assert.equal(messages.length, 4);
    } finally {
        globalThis.fetch = original.fetch;
        for (const [key, value] of Object.entries({ RESEND_API_KEY: original.key, EMAIL_FROM: original.from, BACKEND_URL: original.base })) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
        await RegistroPendiente.destroy({ where: { correo: [body.email, 'expired-retry@test.invalid'] } });
        await db.close();
    }
});
