import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import db from '../../config/db.js';
import Usuario from '../../models/Usuario.js';
import Token from '../../models/Token.js';
import Especialidad from '../../models/Especialidad.js';
import Medico from '../../models/Medico.js';
import Paciente from '../../models/Paciente.js';
import { registrarUsuario, reenviarConfirmacion } from '../../controllers/admin/registrarUsuarioController.js';
import { confirmAdminCreatedAccount, setAdminAccountPassword } from '../../controllers/auth/confirmation.js';
import { login } from '../../controllers/auth/login.js';

after(async () => db.close());

test('las cuentas creadas por administración requieren un enlace válido de un solo uso', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/, 'Se requiere una base aislada');
    const originalFetch = globalThis.fetch;
    const originalEnv = { RESEND_API_KEY: process.env.RESEND_API_KEY, EMAIL_FROM: process.env.EMAIL_FROM, BACKEND_URL: process.env.BACKEND_URL };
    const messages = [];
    const responses = () => ({
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        cookie() { return this; },
        render(view, data) { this.view = view; this.data = data; return this; },
        send(data) { this.body = data; return this; },
        redirect(path) { this.redirected = path; return this; },
    });
    let specialty;
    try {
        process.env.RESEND_API_KEY = 'test-key';
        process.env.EMAIL_FROM = 'test@example.invalid';
        process.env.BACKEND_URL = 'https://example.invalid';
        globalThis.fetch = async (_, options) => { messages.push(JSON.parse(options.body)); return { ok: true }; };
        specialty = await Especialidad.create({ nombre: 'Especialidad confirmacion prueba' });
        for (const role of [1, 2, 3]) {
            const body = { rol_id: String(role), nombres: 'Prueba', apellidos: 'Confirmacion', tipo_documento: 'CC', numero_documento: `ADMINCONF${role}`, correo: `adminconf${role}@test.invalid`, especialidad_id: String(specialty.id_especialidad), cedula_profesional: `CONF-${role}` };
            const password = 'Prueba123!';
            const res = responses();
            await registrarUsuario({ body, usuario: {}, originalUrl: '/admin/usuarios/nuevo' }, res);
            assert.equal(res.statusCode, 200);
            assert.match(res.body, /confirmación al correo/);
            const user = await Usuario.findOne({ where: { correo: body.correo } });
            assert.equal(user.confirmado, false);
            const beforeLogin = responses();
            await login({ body: { correo: body.correo, password } }, beforeLogin);
            assert.ok(beforeLogin.data.error);
            if (role === 2) assert.ok(await Medico.findOne({ where: { usuario_id: user.id_usuario } }));
            if (role === 3) assert.ok(await Paciente.findOne({ where: { usuario_id: user.id_usuario } }));
            const match = messages.at(-1).html.match(/\/auth\/confirm-admin\/([a-f0-9]{64})/);
            assert.ok(match, 'El correo debe incluir el enlace de confirmación');
            const confirmation = responses();
            await confirmAdminCreatedAccount({ params: { token: match[1] } }, confirmation);
            assert.equal(confirmation.view, 'login/auth/set-admin-password');
            assert.equal((await user.reload()).confirmado, false);
            const invalid = responses();
            await setAdminAccountPassword({ params: { token: match[1] }, body: { password: 'weak', password_confirmation: 'weak' } }, invalid);
            assert.equal(invalid.statusCode, 400);
            assert.equal((await user.reload()).confirmado, false);
            const activated = responses();
            await setAdminAccountPassword({ params: { token: match[1] }, body: { password, password_confirmation: password } }, activated);
            assert.equal(activated.view, 'login/auth/login');
            assert.equal((await user.reload()).confirmado, true);
            const afterLogin = responses();
            await login({ body: { correo: body.correo, password } }, afterLogin);
            assert.equal(afterLogin.redirected, ({ 1: '/admin/dashboard', 2: '/medico/dashboard', 3: '/paciente/dashboard' })[role]);
            const repeated = responses();
            await confirmAdminCreatedAccount({ params: { token: match[1] } }, repeated);
            assert.equal(repeated.view, 'login/auth/confirmation');
            const repeatedPost = responses();
            await setAdminAccountPassword({ params: { token: match[1] }, body: { password, password_confirmation: password } }, repeatedPost);
            assert.equal(repeatedPost.view, 'login/auth/confirmation');
        }
        const failedBody = { rol_id: '1', nombres: 'Prueba', apellidos: 'Fallo', tipo_documento: 'CC', numero_documento: 'ADMINFAIL', correo: 'adminfail@test.invalid' };
        globalThis.fetch = async () => ({ ok: false, status: 500 });
        const failed = responses();
        await registrarUsuario({ body: failedBody, usuario: {}, originalUrl: '/admin/usuarios/nuevo' }, failed);
        assert.equal(failed.statusCode, 500);
        assert.equal(await Usuario.findOne({ where: { correo: failedBody.correo } }), null);
    } finally {
        globalThis.fetch = originalFetch;
        for (const [key, value] of Object.entries(originalEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
        for (const role of [1, 2, 3]) await Usuario.destroy({ where: { correo: `adminconf${role}@test.invalid` } });
        if (specialty) await specialty.destroy();
    }
});

test('permite reenviar un enlace vencido y desactiva el anterior', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/);
    const originalFetch = globalThis.fetch;
    const originalEnv = { RESEND_API_KEY: process.env.RESEND_API_KEY, EMAIL_FROM: process.env.EMAIL_FROM, BACKEND_URL: process.env.BACKEND_URL };
    const user = await Usuario.create({ rol_id: 1, nombres: 'Prueba', apellidos: 'Reenvio', correo: 'resend@test.invalid', numero_documento: 'RESEND-ADMIN', password: 'test', confirmado: false, estado: true });
    try {
        process.env.RESEND_API_KEY = 'test-key'; process.env.EMAIL_FROM = 'test@example.invalid'; process.env.BACKEND_URL = 'https://example.invalid';
        globalThis.fetch = async () => ({ ok: true });
        const expiredCode = 'a'.repeat(64);
        const old = await Token.create({ usuario_id: user.id_usuario, token: createHash('sha256').update(expiredCode).digest('hex'), tipo: 'CONFIRMAR_CUENTA_ADMIN', fecha_creacion: new Date(Date.now() - 120000), fecha_expiracion: new Date(Date.now() - 60000), usado: false });
        const expired = { render(view) { this.view = view; return this; } };
        await confirmAdminCreatedAccount({ params: { token: expiredCode } }, expired);
        assert.equal(expired.view, 'login/auth/confirmation');
        assert.equal((await user.reload()).confirmado, false);
        const res = { redirect(path) { this.path = path; }, status(code) { this.code = code; return this; }, send() {} };
        await reenviarConfirmacion({ params: { id: String(user.id_usuario) } }, res);
        assert.equal(res.path, '/admin/usuarios?confirmacion=reenviada');
        assert.equal((await old.reload()).usado, true);
        assert.equal(await Token.count({ where: { usuario_id: user.id_usuario, tipo: 'CONFIRMAR_CUENTA_ADMIN', usado: false } }), 1);
    } finally {
        globalThis.fetch = originalFetch;
        for (const [key, value] of Object.entries(originalEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
        await user.destroy();
    }
});
