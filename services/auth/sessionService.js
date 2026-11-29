import { createHash, randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import jwt from 'jsonwebtoken';
import Token from '../../models/Token.js';
import generateJWT from '../../helpers/generateJWT.js';

const sessionKey = (id, passwordHash) => createHash('sha256').update(`${id}:${passwordHash}`).digest('hex');

export async function createSession(user) {
    await Token.destroy({ where: { usuario_id: user.id_usuario, tipo: 'SESION', fecha_expiracion: { [Op.lte]: new Date() } } });
    const id = randomUUID();
    const token = generateJWT(user, id);
    const { exp } = jwt.decode(token);
    await Token.create({ usuario_id: user.id_usuario, tipo: 'SESION', token: sessionKey(id, user.password), fecha_expiracion: new Date(exp * 1000), usado: false });
    return token;
}

export async function sessionIsActive(user, decoded) {
    if (decoded.tipo !== 'sesion' || typeof decoded.jti !== 'string') return false;
    return Boolean(await Token.findOne({ where: { usuario_id: user.id_usuario, tipo: 'SESION', token: sessionKey(decoded.jti, user.password), usado: false, fecha_expiracion: { [Op.gt]: new Date() } } }));
}

export async function revokeSession(userId, decoded, passwordHash) {
    if (decoded.tipo !== 'sesion' || typeof decoded.jti !== 'string') return;
    await Token.update({ usado: true }, { where: { usuario_id: userId, tipo: 'SESION', token: sessionKey(decoded.jti, passwordHash), usado: false } });
}
