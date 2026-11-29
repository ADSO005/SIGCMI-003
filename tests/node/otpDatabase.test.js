import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import db from '../../config/db.js';
import Usuario from '../../models/Usuario.js';
import Token from '../../models/Token.js';
import { issueOTP, consumeOTP } from '../../services/auth/otpService.js';
import { recoverPassword } from '../../controllers/auth/recoverPassword.js';
import { verifyOTP } from '../../controllers/auth/verifyOtp.js';
import { resetPassword } from '../../controllers/auth/resetPassword.js';
import bcrypt from 'bcrypt';

after(async () => db.close());

test('OTP persistente respeta propósito, reenvío, vencimiento y uso único', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/, 'Se requiere una base de prueba aislada');
    const user = await Usuario.create({ rol_id: 3, nombres: 'Prueba', apellidos: 'OTP', correo: 'otp@test.invalid', numero_documento: 'OTP-TEST', password: 'test' });
    try {
        const first = await issueOTP(user.id_usuario, 'RECUPERAR_PASSWORD');
        assert.ok(first.code);
        assert.ok((await issueOTP(user.id_usuario, 'RECUPERAR_PASSWORD')).error);
        assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', '', first.code), false);
        const simultaneous = await Promise.all([
            consumeOTP(user.id_usuario, 'RECUPERAR_PASSWORD', '', first.code),
            consumeOTP(user.id_usuario, 'RECUPERAR_PASSWORD', '', first.code),
        ]);
        assert.equal(simultaneous.filter(Boolean).length, 1);

        await Token.update({ fecha_creacion: new Date(Date.now() - 61000) }, { where: { id_token: first.id } });
        const second = await issueOTP(user.id_usuario, 'VERIFICACION', 'cancelacion:4');
        assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', 'cancelacion:5', second.code), false);
        assert.equal((await Token.findByPk(second.id)).intentos, 1);
        await Token.update({ fecha_expiracion: new Date(Date.now() - 1000) }, { where: { id_token: second.id } });
        assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', 'cancelacion:4', second.code), false);
        await Token.update({ fecha_creacion: new Date(Date.now() - 61000) }, { where: { id_token: second.id } });
        const third = await issueOTP(user.id_usuario, 'VERIFICACION', 'nueva');
        for (let i = 0; i < 5; i++) assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', 'nueva', 'incorrecto'), false);
        assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', 'nueva', third.code), false);
        await Token.update({ fecha_creacion: new Date(Date.now() - 61000) }, { where: { id_token: third.id } });
        assert.ok((await issueOTP(user.id_usuario, 'VERIFICACION', 'nueva')).error);
    } finally {
        await user.destroy();
    }
});

test('recuperación envía OTP y registra el cambio de contraseña en tokens', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/);
    const user = await Usuario.create({ rol_id: 3, nombres: 'Prueba', apellidos: 'Recuperacion', correo: 'recuperacion@test.invalid', numero_documento: 'RECOVERY-TEST', password: 'test' });
    const originalFetch = globalThis.fetch;
    const apiKey = process.env.RESEND_API_KEY;
    const emailFrom = process.env.EMAIL_FROM;
    let message;
    try {
        process.env.RESEND_API_KEY = 'test-key';
        process.env.EMAIL_FROM = 'test@example.invalid';
        globalThis.fetch = async (_, options) => { message = JSON.parse(options.body); return { ok: true }; };
        await recoverPassword({ body: { correo: user.correo } }, { render() {} });
        const match = message.html.match(/<h1>(\d{6})<\/h1>/);
        assert.ok(match, 'El correo debe contener el código');
        let redirected;
        let cookie;
        await verifyOTP({ body: { correo: user.correo, codigo: match[1] } }, {
            cookie(name, value) { cookie = { name, value }; },
            redirect(path) { redirected = path; },
        });
        assert.equal(redirected, '/auth/reset-password');
        assert.equal(cookie.name, 'cookiePassword');
        const resetRecord = await Token.findOne({ where: { usuario_id: user.id_usuario, tipo: 'CAMBIAR_PASSWORD' } });
        assert.ok(resetRecord);
        assert.equal(resetRecord.usado, false);
        assert.equal((await Token.findOne({ where: { usuario_id: user.id_usuario, tipo: 'RECUPERAR_PASSWORD' } })).usado, true);
        let rendered;
        await resetPassword({ cookies: { cookiePassword: cookie.value }, body: { password: 'Prueba123!', password_confirmation: 'Prueba123!' } }, {
            clearCookie() {},
            render(view) { rendered = view; },
            redirect(path) { throw new Error(`Redirección inesperada: ${path}`); },
        });
        assert.equal(rendered, 'login/auth/login');
        await user.reload();
        assert.equal((await resetRecord.reload()).usado, true);
        assert.equal(await bcrypt.compare('Prueba123!', user.password), true);
        let replayRedirect;
        await resetPassword({ cookies: { cookiePassword: cookie.value }, body: { password: 'OtraClave123!', password_confirmation: 'OtraClave123!' } }, {
            redirect(path) { replayRedirect = path; },
        });
        assert.equal(replayRedirect, '/auth/recover-password');
        assert.equal(await bcrypt.compare('Prueba123!', (await user.reload()).password), true);
    } finally {
        globalThis.fetch = originalFetch;
        if (apiKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = apiKey;
        if (emailFrom === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = emailFrom;
        await user.destroy();
    }
});

test('un nuevo OTP invalida el anterior incluso si cambia el propósito', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/);
    const user = await Usuario.create({ rol_id: 3, nombres: 'Prueba', apellidos: 'Invalidacion', correo: 'invalida@test.invalid', numero_documento: 'INVALIDATE-TEST', password: 'test' });
    try {
        const previous = await issueOTP(user.id_usuario, 'RECUPERAR_PASSWORD');
        await Token.update({ fecha_creacion: new Date(Date.now() - 61000) }, { where: { id_token: previous.id } });
        const current = await issueOTP(user.id_usuario, 'VERIFICACION', 'nueva');
        assert.equal(await consumeOTP(user.id_usuario, 'RECUPERAR_PASSWORD', '', previous.code), false);
        assert.equal(await consumeOTP(user.id_usuario, 'VERIFICACION', 'nueva', current.code), true);
    } finally {
        await user.destroy();
    }
});
