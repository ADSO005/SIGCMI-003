import express from "express";
import { formRegister, register } from "../../controllers/auth/register.js";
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
router.get("/login", formLogin); // Muestra el formulario de inicio de sesión.
router.post("/login", login); // Procesa las credenciales y crea la sesión.

// ===============================
// Registro
// ===============================

router.get("/register", formRegister);
router.post("/register", register);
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
