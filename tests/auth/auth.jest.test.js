import { jest, test, expect, beforeEach } from '@jest/globals';

const Usuario = { findOne: jest.fn() };
const RegistroPendiente = { findOne: jest.fn(), create: jest.fn(), destroy: jest.fn() };
const bcrypt = { compare: jest.fn(), hash: jest.fn(), genSalt: jest.fn() };
const createSession = jest.fn();
const issueOTP = jest.fn();
const invalidateOTP = jest.fn();
const sendRecoveryEmail = jest.fn();
const sendConfirmationEmail = jest.fn();

jest.unstable_mockModule('../../models/Usuario.js', () => ({ default: Usuario }));
jest.unstable_mockModule('../../models/RegistroPendiente.js', () => ({ default: RegistroPendiente }));
jest.unstable_mockModule('bcrypt', () => ({ default: bcrypt }));
jest.unstable_mockModule('../../services/auth/sessionService.js', () => ({ createSession, revokeSession: jest.fn() }));
jest.unstable_mockModule('../../services/auth/otpService.js', () => ({ issueOTP, invalidateOTP }));
jest.unstable_mockModule('../../services/auth/pendingRegistrationCleanup.js', () => ({ deleteExpiredRegistrations: jest.fn() }));
jest.unstable_mockModule('../../services/notificaciones/emailService.js', () => ({ sendRecoveryEmail, sendConfirmationEmail }));

const { mostrarHomepage } = await import('../../controllers/auth/homepage.js');
const { login } = await import('../../controllers/auth/login.js');
const { register } = await import('../../controllers/auth/register.js');
const { recoverPassword } = await import('../../controllers/auth/recoverPassword.js');

const response = () => ({ status: jest.fn().mockReturnThis(), render: jest.fn().mockReturnThis(), cookie: jest.fn().mockReturnThis(), clearCookie: jest.fn().mockReturnThis(), redirect: jest.fn().mockReturnThis() });

beforeEach(() => jest.clearAllMocks());

test('homepage muestra la pagina publica', () => {
    const res = response();
    mostrarHomepage({}, res);
    expect(res.clearCookie).toHaveBeenCalledWith('entradaAuth');
    expect(res.render).toHaveBeenCalledWith('homepage/homepage');
});

test('login permite entrar a una cuenta confirmada con credenciales correctas', async () => {
    const user = { id_usuario: 3, estado: true, confirmado: true, rol_id: 3, password: 'hash', save: jest.fn() };
    Usuario.findOne.mockResolvedValue(user);
    bcrypt.compare.mockResolvedValue(true);
    createSession.mockResolvedValue('session-test');
    const res = response();
    await login({ body: { correo: 'test@example.invalid', password: 'example' } }, res);
    expect(res.cookie).toHaveBeenCalledWith('cookieLogin', 'session-test', expect.objectContaining({ httpOnly: true }));
    expect(res.redirect).toHaveBeenCalledWith('/paciente/dashboard');
});

test('login rechaza una contraseña incorrecta', async () => {
    Usuario.findOne.mockResolvedValue({ password: 'hash' });
    bcrypt.compare.mockResolvedValue(false);
    const res = response();
    await login({ body: { correo: 'test@example.invalid', password: 'incorrecta' } }, res);
    expect(res.render).toHaveBeenCalledWith('login/auth/login', expect.objectContaining({ error: expect.any(String) }));
    expect(createSession).not.toHaveBeenCalled();
});

test.each([
    [{ estado: false, confirmado: true }, 'inactiva'],
    [{ estado: true, confirmado: false }, 'confirmar'],
])('login rechaza cuentas inactivas o sin confirmar', async (state, message) => {
    Usuario.findOne.mockResolvedValue({ ...state, password: 'hash' });
    bcrypt.compare.mockResolvedValue(true);
    const res = response();
    await login({ body: { correo: 'test@example.invalid', password: 'example' } }, res);
    expect(res.render).toHaveBeenCalledWith('login/auth/login', expect.objectContaining({ error: expect.stringContaining(message) }));
    expect(createSession).not.toHaveBeenCalled();
});

test('registro rechaza campos invalidos sin crear una cuenta', async () => {
    const res = response();
    await register({ body: {} }, res);
    expect(res.render).toHaveBeenCalledWith('login/auth/register', expect.objectContaining({ errors: expect.any(Object) }));
    expect(RegistroPendiente.create).not.toHaveBeenCalled();
});

test('recuperacion solicita un OTP y usa el correo registrado', async () => {
    const user = { id_usuario: 4, correo: 'test@example.invalid' };
    Usuario.findOne.mockResolvedValue(user);
    issueOTP.mockResolvedValue({ id: 1, code: '123456' });
    const res = response();
    await recoverPassword({ body: { correo: user.correo } }, res);
    expect(issueOTP).toHaveBeenCalledWith(user.id_usuario, 'RECUPERAR_PASSWORD');
    expect(sendRecoveryEmail).toHaveBeenCalledWith(user, '123456');
    expect(res.render).toHaveBeenCalledWith('login/auth/verify-otp', expect.objectContaining({ mensaje: expect.any(String) }));
});

test('recuperacion no revela si el correo existe', async () => {
    Usuario.findOne.mockResolvedValue(null);
    const res = response();
    await recoverPassword({ body: { correo: 'missing@example.invalid' } }, res);
    expect(sendRecoveryEmail).not.toHaveBeenCalled();
    expect(res.render).toHaveBeenCalledWith('login/auth/verify-otp', expect.objectContaining({ mensaje: expect.stringContaining('Si existe') }));
});
