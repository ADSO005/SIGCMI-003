import { createHash } from 'node:crypto';
import { Op } from 'sequelize';
import db from '../../config/db.js';
import Usuario from '../../models/Usuario.js';
import Token from '../../models/Token.js';

const digest = jti => createHash('sha256').update(jti).digest('hex');
const criteria = (userId, jti) => ({ usuario_id: userId, tipo: 'CAMBIAR_PASSWORD', token: digest(jti), usado: false, fecha_expiracion: { [Op.gt]: new Date() } });

export async function issuePasswordReset(userId, jti, expiration, transaction) {
    await Token.update({ usado: true }, { where: { usuario_id: userId, tipo: 'CAMBIAR_PASSWORD', usado: false }, transaction });
    await Token.create({ usuario_id: userId, tipo: 'CAMBIAR_PASSWORD', token: digest(jti), fecha_expiracion: expiration, usado: false }, { transaction });
}

export async function passwordResetIsActive(userId, jti) {
    if (typeof jti !== 'string' || !jti) return false;
    return Boolean(await Token.findOne({ where: criteria(userId, jti) }));
}

export async function consumePasswordReset(userId, jti, passwordHash) {
    if (typeof jti !== 'string' || !jti) return false;
    return db.transaction(async transaction => {
        const user = await Usuario.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!user) return false;
        const record = await Token.findOne({ where: criteria(userId, jti), transaction, lock: transaction.LOCK.UPDATE });
        if (!record) return false;
        await user.update({ password: passwordHash }, { transaction });
        await record.update({ usado: true }, { transaction });
        return true;
    });
}
