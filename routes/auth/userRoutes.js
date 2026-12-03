import express from "express";
import { cargarTerminosRegistro, formRegister, register } from "../../controllers/auth/register.js";
import { formResendRegistration, resendRegistration } from "../../controllers/auth/resendRegistration.js";
import { confirmRegister, confirmAdminCreatedAccount, setAdminAccountPassword } from "../../controllers/auth/confirmation.js";
import { formRecoverPassword, recoverPassword } from "../../controllers/auth/recoverPassword.js";
import { formVerifyOTP, verifyOTP } from "../../controllers/auth/verifyOtp.js";
import { formResetPassword, resetPassword } from "../../controllers/auth/resetPassword.js";
import { mostrarHomepage } from "../../controllers/auth/homepage.js";

import {
    formLogin,
    login,
    logout
} from "../../controllers/auth/login.js";

const router = express.Router();

// ===============================
// Login
// ===============================

router.get("/homepage", mostrarHomepage); // Muestra la página pública de entrada.
router.get("/entrada/:destino", (req, res) => {
    const { destino } = req.params;
    if (req.cookies.visitaHomepage !== "1" || !["login", "register"].includes(destino)) {
        return res.redirect("/");
    }
    res.cookie("entradaAuth", destino, { httpOnly: true, sameSite: "lax" });
    return res.redirect(`/auth/${destino}`);
});

const desdeHomepage = (destino) => (req, res, next) => {
    if (req.cookies.visitaHomepage !== "1" || req.cookies.entradaAuth !== destino) {
        return res.redirect("/");
    }
    next();
};

router.get("/login", desdeHomepage("login"), formLogin);
router.post("/login", desdeHomepage("login"), login);

// ===============================
// Registro
// ===============================

router.get("/register", desdeHomepage("register"), cargarTerminosRegistro, formRegister);
router.get("/terminos-y-condiciones", (req, res) => {
    return res.render("login/auth/terminos", { titulo: "Términos y condiciones de SIGCMI" });
});
router.post("/register", desdeHomepage("register"), cargarTerminosRegistro, register);
router.get("/resend-registration", formResendRegistration);
router.post("/resend-registration", resendRegistration);
router.get("/confirm-register/:token", confirmRegister);
router.get("/confirm-admin/:token", confirmAdminCreatedAccount);
router.post("/confirm-admin/:token", setAdminAccountPassword);

// ===============================
// Cerrar sesión
// ===============================

router.post("/logout", logout); // Cierra la sesión del usuario.

// ===============================
// Recuperar contraseña
// ===============================

router.get("/recover-password", formRecoverPassword);
router.post("/recover-password", recoverPassword);

// ===============================
// Verificar código OTP
// ===============================

router.get("/verify-otp", formVerifyOTP);
router.post("/verify-otp", verifyOTP);

// ===============================
// Cambiar contraseña
// ===============================

router.get("/reset-password", formResetPassword);
router.post("/reset-password", resetPassword);

export default router;
