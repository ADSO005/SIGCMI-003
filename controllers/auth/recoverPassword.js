import Usuario from "../../models/Usuario.js";
import { issueOTP, invalidateOTP } from "../../services/auth/otpService.js";
import { sendRecoveryEmail } from "../../services/notificaciones/emailService.js";

const formRecoverPassword = (req, res) => {
    res.render("login/auth/recover-password", {
        titulo: "Recuperar contraseña"
    });
};

// Genera un código temporal y limita reenvíos por cuenta.
const recoverPassword = async (req, res) => {
    const correo = typeof req.body.correo === "string" ? req.body.correo.trim() : "";
    const mensaje = "Si existe una cuenta asociada a ese correo, recibirás un código de verificación. Revisa tu bandeja de entrada.";
    try {
        const usuario = await Usuario.findOne({ where: { correo } });
        if (usuario) {
            const otp = await issueOTP(usuario.id_usuario, 'RECUPERAR_PASSWORD');
            if (!otp.error) {
                try { await sendRecoveryEmail(usuario, otp.code); }
                catch (error) {
                    await invalidateOTP(usuario.id_usuario, otp.id);
                    console.error('No se pudo enviar el correo de recuperacion:', error.message);
                }
            }
        }
    } catch (error) {
        console.error('No se pudo procesar la recuperación:', error.message);
    }

    return res.render("login/auth/verify-otp", {
        titulo: "Verificar c\u00f3digo",
        correo,
        mensaje
    });

};

export { formRecoverPassword, recoverPassword };
