import RegistroPendiente from '../../models/RegistroPendiente.js';
import { sendConfirmationEmail } from '../../services/notificaciones/emailService.js';

// Limite local por proceso: no depende de nuevas columnas ni expone si existe un registro.
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX_KEYS = 10000;
const allowed = (key, limit, now) => {
    const previous = (attempts.get(key) || []).filter(time => now - time < WINDOW);
    if (previous.length >= limit) return false;
    if (!attempts.has(key) && attempts.size >= MAX_KEYS) return false;
    previous.push(now);
    attempts.set(key, previous);
    return true;
};

export const formResendRegistration = (req, res) => res.render('login/auth/resend-registration', { titulo: 'Reenviar confirmación' });

export const resendRegistration = async (req, res) => {
    const correo = typeof req.body?.correo === 'string' ? req.body.correo.trim().toLowerCase() : '';
    if (correo.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        return res.status(400).render('login/auth/resend-registration', { titulo: 'Reenviar confirmación', error: 'Ingresa un correo válido.' });
    }
    const now = Date.now();
    for (const [key, times] of attempts) if (now - times.at(-1) >= WINDOW) attempts.delete(key);
    if (!allowed(`ip:${req.ip}`, 20, now) || !allowed(`correo:${correo}`, 3, now)) {
        return res.status(429).render('login/auth/resend-registration', { titulo: 'Reenviar confirmación', error: 'Has realizado demasiadas solicitudes. Espera 15 minutos e inténtalo de nuevo.' });
    }
    try {
        const registration = await RegistroPendiente.findOne({ where: { correo } });
        if (registration && registration.token_expira > new Date()) await sendConfirmationEmail(registration);
    } catch (error) {
        console.error('No se pudo reenviar la confirmación:', error.message);
    }
    return res.render('login/auth/resend-registration', { titulo: 'Reenviar confirmación', mensaje: 'Si hay un registro pendiente vigente, recibirás un correo. Si tu enlace venció, regístrate nuevamente.' });
};
