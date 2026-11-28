import { randomBytes } from 'node:crypto';
import { Op } from 'sequelize';
import db from '../../config/db.js';
import Usuario from '../../models/Usuario.js';
import Token from '../../models/Token.js';
import generateOTP, { hashOTP, matchesOTP } from '../../helpers/generateOTP.js';

const TYPES = new Set(['RECUPERAR_PASSWORD', 'VERIFICACION']);
const WINDOW = 15 * 60 * 1000;
const EXPIRY = 5 * 60 * 1000;
const RESEND = 60 * 1000;

export async function issueOTP(usuarioId, tipo, context = '') {
    if (!TYPES.has(tipo)) throw new Error('Tipo OTP inválido.');
    return db.transaction(async transaction => {
        const usuario = await Usuario.findByPk(usuarioId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!usuario) throw new Error('Usuario no encontrado.');
        const now = new Date();
        const recent = await Token.findAll({ where: { usuario_id: usuarioId, tipo: { [Op.in]: [...TYPES] }, fecha_creacion: { [Op.gt]: new Date(now.getTime() - WINDOW) } }, order: [['fecha_creacion', 'DESC']], transaction });
        if (recent.length && now - recent[0].fecha_creacion < RESEND) return { error: 'Espera un minuto antes de solicitar otro código.' };
        if (recent.length >= 3) return { error: 'Alcanzaste el límite de códigos. Inténtalo de nuevo en 15 minutos.' };
        await Token.update({ usado: true }, { where: { usuario_id: usuarioId, tipo: { [Op.in]: [...TYPES] }, usado: false }, transaction });
        const code = generateOTP({ allowLeadingZero: true });
        const salt = randomBytes(16).toString('hex');
        const digest = hashOTP(`${usuarioId}:${tipo}:${context}:${salt}`, code);
        const row = await Token.create({ usuario_id: usuarioId, tipo, token: `${salt}:${digest}`, fecha_creacion: now, fecha_expiracion: new Date(now.getTime() + EXPIRY), usado: false, intentos: 0 }, { transaction });
        return { code, id: row.id_token };
    });
}

export async function invalidateOTP(usuarioId, id) {
    await Token.update({ usado: true }, { where: { id_token: id, usuario_id: usuarioId, usado: false } });
}

export async function consumeOTP(usuarioId, tipo, context, code, onSuccess) {
    if (!TYPES.has(tipo)) throw new Error('Tipo OTP inválido.');
    return db.transaction(async transaction => {
        const usuario = await Usuario.findByPk(usuarioId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!usuario) return false;
        const row = await Token.findOne({ where: { usuario_id: usuarioId, tipo, usado: false }, order: [['id_token', 'DESC']], transaction, lock: transaction.LOCK.UPDATE });
        if (!row) return false;
        if (row.fecha_expiracion <= new Date() || row.intentos >= 5) {
            await row.update({ usado: true }, { transaction });
            return false;
        }
        const [salt, digest] = String(row.token).split(':');
        if (!salt || !matchesOTP(`${usuarioId}:${tipo}:${context}:${salt}`, code, digest)) {
            const intentos = row.intentos + 1;
            await row.update({ intentos, usado: intentos >= 5 }, { transaction });
            return false;
        }
        await row.update({ usado: true }, { transaction });
        if (onSuccess) await onSuccess(usuario, transaction);
        return true;
    });
}
