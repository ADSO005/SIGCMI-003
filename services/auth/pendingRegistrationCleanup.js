import { Op } from 'sequelize';
import RegistroPendiente from '../../models/RegistroPendiente.js';

export function deleteExpiredRegistrations(now = new Date()) {
    return RegistroPendiente.destroy({ where: { token_expira: { [Op.lte]: now } } });
}

export function startPendingRegistrationCleanup() {
    let running = false;
    const run = async () => {
        if (running) return;
        running = true;
        try {
            await deleteExpiredRegistrations();
        } catch (error) {
            console.error('No se pudieron limpiar los registros pendientes vencidos:', error.message);
        } finally {
            running = false;
        }
    };
    void run();
    const timer = setInterval(run, 5 * 60 * 1000);
    timer.unref();
    return timer;
}
