import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import db from '../config/db.js'
import Usuario from '../models/Usuario.js'
import Token from '../models/Token.js'

const TIPO_TOKEN = 'VALIDAR_PASSWORD'
const MAXIMO_FALLOS = 5
const DURACION_VENTANA_MS = 15 * 60 * 1000

export async function verificarPasswordPaciente(usuarioId, password) {
    return db.transaction(async transaction => {
        // El bloqueo del usuario evita que dos solicitudes actualicen el contador a la vez.
        const usuario = await Usuario.findByPk(usuarioId, {
            transaction,
            lock: transaction.LOCK.UPDATE
        })
        if (!usuario) {
            return 'incorrecta'
        }

        const filtroContador = { usuario_id: usuarioId, tipo: TIPO_TOKEN }
        const registro = await Token.findOne({
            where: filtroContador,
            transaction,
            lock: transaction.LOCK.UPDATE
        })
        const ventanaActiva = registro && registro.fecha_expiracion.getTime() > Date.now()

        if (ventanaActiva && registro.intentos >= MAXIMO_FALLOS) {
            return 'bloqueada'
        }

        const passwordCorrecta = typeof password === 'string' && password &&
            await bcrypt.compare(password, usuario.password)

        if (passwordCorrecta) {
            await Token.destroy({ where: filtroContador, transaction })
            return 'correcta'
        }

        // Si el período venció, el fallo inicia una nueva ventana de 15 minutos.
        const datosContador = {
            intentos: ventanaActiva ? registro.intentos + 1 : 1,
            fecha_expiracion: ventanaActiva
                ? registro.fecha_expiracion
                : new Date(Date.now() + DURACION_VENTANA_MS),
            usado: false
        }

        if (registro) {
            await registro.update(datosContador, { transaction })
        } else {
            await Token.create({
                ...filtroContador,
                ...datosContador,
                token: randomBytes(32).toString('hex')
            }, { transaction })
        }

        return 'incorrecta'
    })
}
