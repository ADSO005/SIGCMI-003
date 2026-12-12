import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import db from '../../config/db.js';
import Usuario from '../../models/Usuario.js';
import Token from '../../models/Token.js';
import auth from '../../middleware/auth.js';
import { createSession } from '../../services/auth/sessionService.js';
import { logout } from '../../controllers/auth/login.js';

test('logout revoca solo la sesion actual y el cambio de password revoca las demas', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/);
    const user = await Usuario.create({ rol_id: 1, nombres: 'Sesion', apellidos: 'Prueba', correo: 'session@test.invalid', numero_documento: 'SESSION-TEST', password: 'old-hash', confirmado: true, estado: true });
    const response = () => ({ redirect(url) { this.url = url; return this; }, cookie() { return this; }, clearCookie() { return this; }, status(code) { this.code = code; return this; }, send() { return this; } });
    const allowed = async token => { let next = false; await auth({ cookies: { cookieLogin: token } }, response(), () => { next = true; }); return next; };
    try {
        const first = await createSession(user);
        const second = await createSession(user);
        assert.equal(await allowed(first), true);
        assert.equal(await allowed(second), true);
        await logout({ cookies: { cookieLogin: first } }, response());
        assert.equal(await allowed(first), false);
        assert.equal(await allowed(second), true);
        const reset = jwt.sign({ id: user.id_usuario, tipo: 'password-reset', jti: 'test' }, process.env.JWT_SECRET, { expiresIn: '10m' });
        assert.equal(await allowed(reset), false);
        await user.update({ password: 'new-hash' });
        assert.equal(await allowed(second), false);
        assert.equal(await allowed(await createSession(user)), true);
    } finally {
        await Token.destroy({ where: { usuario_id: user.id_usuario } });
        await user.destroy();
        await db.close();
    }
});
