import Usuario from "../../models/Usuario.js";
import Paciente from "../../models/Paciente.js";
import RegistroPendiente from "../../models/RegistroPendiente.js";
import db from "../../config/db.js";
import { createHash } from "node:crypto";
import Token from "../../models/Token.js";
import bcrypt from "bcrypt";
import { getPasswordPolicyError } from "../../helpers/passwordPolicy.js";
import { contieneLenguajeInapropiado } from "../../utils/filtroLenguaje.js";

// Valida el token de confirmación y crea el usuario junto con su perfil de paciente.
const confirmRegister = async (req, res) => {
  try {
    const { token } = req.params;
    const result = await db.transaction(async (transaction) => {
      const registration = await RegistroPendiente.findOne({
        where: { token }, transaction, lock: transaction.LOCK.UPDATE
      });
      if (!registration) return 'invalid';
      if (registration.token_expira <= new Date()) {
        await registration.destroy({ transaction });
        return 'expired';
      }
      const user = await Usuario.create({
        rol_id: 3,
        nombres: registration.nombres,
        apellidos: registration.apellidos,
        correo: registration.correo,
        telefono: registration.telefono,
        tipo_documento: registration.tipo_documento,
        numero_documento: registration.numero_documento,
        password: registration.password,
        terminos_condiciones: registration.terminos_condiciones,
        confirmado: true,
        estado: true
      }, { transaction });

      await Paciente.create({
        usuario_id: user.id_usuario,
        fecha_nacimiento: registration.fecha_nacimiento,
        departamento: registration.departamento,
        ciudad: registration.ciudad
      }, { transaction });

      await registration.destroy({ transaction });
      return 'confirmed';
    });
    if (result !== 'confirmed') {
      return res.render("login/auth/confirmation", {
        titulo: "Confirmación de cuenta",
        error: result === 'expired'
          ? "El enlace de confirmación ha expirado. Debes realizar el registro nuevamente."
          : "El enlace de confirmación no es válido."
      });
    }

    return res.render("login/auth/login", {
      titulo: "Iniciar Sesión",
      mensaje: "¡Cuenta confirmada correctamente! Ya puedes iniciar sesión."
    });
  } catch (error) {
    console.error("Error al confirmar registro:");
    console.error(error);
    return res.render("login/auth/confirmation", {
      titulo: "Confirmación de cuenta",
      error: "No fue posible confirmar la cuenta."
    });
  }
};

const invalidAdminLink = (res) => res.render('login/auth/confirmation', {
  titulo: 'Confirmación de cuenta',
  error: 'El enlace no es válido o ha expirado. Contacta al administrador.'
});

const adminTokenHash = token => /^[a-f0-9]{64}$/i.test(token || '')
  ? createHash('sha256').update(token).digest('hex') : null;

const confirmAdminCreatedAccount = async (req, res) => {
  try {
    const token = req.params.token;
    const hash = adminTokenHash(token);
    if (!hash) return invalidAdminLink(res);
    const record = await Token.findOne({ where: { token: hash, tipo: 'CONFIRMAR_CUENTA_ADMIN', usado: false } });
    if (!record || record.fecha_expiracion <= new Date()) return invalidAdminLink(res);
    const user = await Usuario.findByPk(record.usuario_id);
    if (!user || user.confirmado || !user.estado) return invalidAdminLink(res);
    res.set?.('Cache-Control', 'no-store');
    res.set?.('Referrer-Policy', 'no-referrer');
    return res.render('login/auth/set-admin-password', { titulo: 'Activar cuenta', token });
  } catch (error) {
    console.error('Error al confirmar cuenta creada por administrador:', error.message);
    return res.status(500).render('login/auth/confirmation', { titulo: 'Confirmación de cuenta', error: 'No fue posible confirmar la cuenta.' });
  }
};

const setAdminAccountPassword = async (req, res) => {
  const token = req.params.token;
  const hash = adminTokenHash(token);
  if (!hash) return invalidAdminLink(res);
  const { password, password_confirmation } = req.body || {};
  const error = getPasswordPolicyError(password) ||
    (contieneLenguajeInapropiado(password) ? 'La contraseña contiene lenguaje no permitido.' : null) ||
    (password !== password_confirmation ? 'Las contraseñas no coinciden.' : null);
  if (error) return res.status(400).render('login/auth/set-admin-password', { titulo: 'Activar cuenta', token, error });
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const confirmed = await db.transaction(async transaction => {
      const record = await Token.findOne({ where: { token: hash, tipo: 'CONFIRMAR_CUENTA_ADMIN', usado: false }, transaction, lock: transaction.LOCK.UPDATE });
      if (!record || record.fecha_expiracion <= new Date()) return false;
      const user = await Usuario.findByPk(record.usuario_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user || user.confirmado || !user.estado) return false;
      await user.update({ password: passwordHash, confirmado: true }, { transaction });
      await record.update({ usado: true }, { transaction });
      return true;
    });
    if (!confirmed) return invalidAdminLink(res);
    return res.render('login/auth/login', { titulo: 'Iniciar Sesión', mensaje: '¡Cuenta activada correctamente! Ya puedes iniciar sesión.' });
  } catch (error) {
    console.error('Error al activar cuenta creada por administrador:', error.message);
    return res.status(500).render('login/auth/confirmation', { titulo: 'Confirmación de cuenta', error: 'No fue posible activar la cuenta.' });
  }
};

export { confirmRegister, confirmAdminCreatedAccount, setAdminAccountPassword };
