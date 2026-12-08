import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import db from '../../config/db.js'
import Usuario from '../../models/Usuario.js'
import Token from '../../models/Token.js'
import { verificarPasswordPaciente } from '../../middleware/patientPasswordLimit.js'

test('contador de contraseña: bloqueo, vencimiento, limpieza e independencia de OTP', async () => {
    const originalTransaction = db.transaction
    const transaction = await originalTransaction.call(db)
    // Todas las escrituras de esta prueba se revierten, incluso las del middleware.
    db.transaction = async callback => callback(transaction)
    try {
        const [roles] = await db.query('SELECT id_rol FROM roles LIMIT 1', { transaction })
        assert.ok(roles.length, 'Se necesita un rol para el usuario temporal')
        const suffix = randomBytes(6).toString('hex')
        const user = await Usuario.create({
            rol_id: roles[0].id_rol, nombres: 'Prueba', apellidos: 'Contador',
            correo: `password-${suffix}@test.invalid`, numero_documento: suffix,
            password: await bcrypt.hash('Prueba123!', 4)
        }, { transaction })
        const where = { usuario_id: user.id_usuario, tipo: 'VALIDAR_PASSWORD' }
        const otp = await Token.create({ usuario_id: user.id_usuario, tipo: 'VERIFICACION',
            token: suffix, intentos: 2, fecha_expiracion: new Date(Date.now() + 300000) }, { transaction })
        assert.equal(await verificarPasswordPaciente(user.id_usuario, 'incorrecta'), 'incorrecta')
        assert.equal((await Token.findOne({ where, transaction })).intentos, 1)
        assert.equal(await verificarPasswordPaciente(user.id_usuario, 'Prueba123!'), 'correcta')
        assert.equal(await Token.count({ where, transaction }), 0)
        for (let i = 0; i < 5; i++) {
            assert.equal(await verificarPasswordPaciente(user.id_usuario, 'incorrecta'), 'incorrecta')
        }
        assert.equal(await verificarPasswordPaciente(user.id_usuario, 'Prueba123!'), 'bloqueada')
        await Token.update({ fecha_expiracion: new Date(Date.now() - 1000) }, { where, transaction })
        assert.equal(await verificarPasswordPaciente(user.id_usuario, 'incorrecta'), 'incorrecta')
        assert.equal((await Token.findOne({ where, transaction })).intentos, 1)
        assert.equal(await verificarPasswordPaciente(user.id_usuario, 'Prueba123!'), 'correcta')
        assert.equal(await Token.count({ where, transaction }), 0)
        await otp.reload({ transaction })
        assert.equal(otp.intentos, 2)
        assert.equal(otp.usado, false)
    } finally {
        db.transaction = originalTransaction
        await transaction.rollback()
        await db.close()
    }
})
