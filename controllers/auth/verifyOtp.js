import Usuario from "../../models/Usuario.js";
import { randomUUID } from "node:crypto";
import generateResetToken from "../../helpers/generateResetToken.js";
import { consumeOTP } from "../../services/auth/otpService.js";

// Comprueba el código y habilita el paso de restablecimiento de contraseña.
const verifyOTP = async (req, res) => {

    const correo = typeof req.body.correo === "string" ? req.body.correo.trim() : "";
    const codigo = typeof req.body.codigo === "string" ? req.body.codigo.trim() : "";
    const datosVista = { titulo: "Verificar código", correo };

    if (!correo || !/^\d{6}$/.test(codigo)) {
        return res.status(400).render("login/auth/verify-otp", {
            ...datosVista,
            error: "Ingresa el correo asociado y un código válido de seis dígitos."
        });
    }

    const usuario = await Usuario.findOne({ where: { correo } });

    if (!usuario) {

        return res.status(400).render("login/auth/verify-otp", {
            ...datosVista,
            error: "El código no es válido o expiró. Solicita uno nuevo."
        });

    }

    const tokenReset = randomUUID();
    const codigoConsumido = await consumeOTP(usuario.id_usuario, 'RECUPERAR_PASSWORD', '', codigo, async (lockedUser, transaction) => {
        await lockedUser.update({ token_reset: tokenReset }, { transaction });
    });
    if (!codigoConsumido) {
        return res.status(400).render("login/auth/verify-otp", {
            ...datosVista,
            error: "El código no es válido o expiró. Solicita uno nuevo."
        });
    }
    const resetToken = generateResetToken(usuario, tokenReset);

    res.cookie("_reset_token", resetToken, {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 10 * 60 * 1000
    });

    return res.redirect("/auth/reset-password");

};

// Muestra el formulario para ingresar el código recibido por correo.
const formVerifyOTP = (req, res) => {
    return res.redirect("/auth/recover-password");
};

/* funcion correo para el cambio de contraseña */

export { verifyOTP, formVerifyOTP };
