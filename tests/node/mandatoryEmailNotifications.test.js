import test from 'node:test';
import assert from 'node:assert/strict';
import ConfiguracionNotificacion from '../../models/ConfiguracionNotificacion.js';
import { listarConfiguracionNotificaciones, actualizarConfiguracionNotificaciones } from '../../controllers/paciente/controller.js';

test('el correo permanece activo y las demás preferencias se pueden cambiar', async () => {
    const original = ConfiguracionNotificacion.findOrCreate;
    const config = {
        correo: false,
        async update(values) { Object.assign(this, values); }
    };
    ConfiguracionNotificacion.findOrCreate = async () => [config];
    const usuario = { id_usuario: 1, nombres: 'Ana', apellidos: 'Pérez' };
    try {
        let vista;
        await listarConfiguracionNotificaciones({ usuario, query: {} }, { render: (_, data) => { vista = data; } });
        assert.equal(config.correo, true);
        assert.equal(vista.correo, true);

        let destino;
        await actualizarConfiguracionNotificaciones(
            { usuario, body: { whatsapp: 'on', recordatorio_24h: 'on' } },
            { redirect: url => { destino = url; } }
        );
        assert.equal(config.correo, true);
        assert.equal(config.whatsapp, true);
        assert.equal(config.sms, false);
        assert.equal(config.recordatorio_24h, true);
        assert.equal(config.recordatorio_1h, false);
        assert.match(destino, /correoObligatorio=1/);
    } finally {
        ConfiguracionNotificacion.findOrCreate = original;
    }
});
