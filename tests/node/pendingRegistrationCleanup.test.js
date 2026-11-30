import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../../config/db.js';
import RegistroPendiente from '../../models/RegistroPendiente.js';
import Usuario from '../../models/Usuario.js';
import { deleteExpiredRegistrations } from '../../services/auth/pendingRegistrationCleanup.js';
import { confirmRegister } from '../../controllers/auth/confirmation.js';

test('limpia registros vencidos y permite confirmar los vigentes', async () => {
    assert.match(process.env.DB_NAME || '', /_test$/, 'Se requiere una base aislada');
    const now = new Date();
    const data = { nombres: 'Prueba', apellidos: 'Registro', password: 'test' };
    const expired = await RegistroPendiente.create({ ...data, correo: 'expired@test.invalid', numero_documento: 'EXPIRED-TEST', token: 'expired-test-token', token_expira: new Date(now.getTime() - 60000) });
    const valid = await RegistroPendiente.create({ ...data, correo: 'valid@test.invalid', numero_documento: 'VALID-TEST', token: 'valid-test-token', token_expira: new Date(now.getTime() + 600000) });
    try {
        await deleteExpiredRegistrations(now);
        assert.equal(await RegistroPendiente.findByPk(expired.id_registro), null);
        assert.ok(await RegistroPendiente.findByPk(valid.id_registro));
        let rendered;
        await confirmRegister({ params: { token: valid.token } }, { render(view) { rendered = view; } });
        assert.equal(rendered, 'login/auth/login');
        assert.equal(await RegistroPendiente.findByPk(valid.id_registro), null);
        assert.ok(await Usuario.findOne({ where: { correo: valid.correo } }));
    } finally {
        await RegistroPendiente.destroy({ where: { correo: [expired.correo, valid.correo] } });
        await Usuario.destroy({ where: { correo: valid.correo } });
        await db.close();
    }
});
