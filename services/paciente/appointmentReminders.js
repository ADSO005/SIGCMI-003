import { Op } from 'sequelize';
import { Cita, EstadoCita, Paciente, Usuario } from '../../models/index.js';
import ConfiguracionNotificacion from '../../models/ConfiguracionNotificacion.js';
import { enqueueNotification, processNotificationQueue } from './notificationQueue.js';
import { appointmentReminderKey, reminderType } from './reminderType.js';

const MINUTO = 60_000;
export { reminderType };

export async function processAppointmentReminders(ahora = new Date()) {
    const inicio = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
    const fin = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ahora.getTime() + 24 * 60 * MINUTO));
    const citas = await Cita.findAll({
        where: { fecha: { [Op.between]: [inicio, fin] } },
        include: [
            { model: EstadoCita, as: 'Estado', required: true, where: { nombre: { [Op.in]: ['Pendiente', 'Confirmada'] } } },
            { model: Paciente, required: true, include: [{ model: Usuario, required: true }] }
        ]
    });
    for (const cita of citas) {
        const tipo = reminderType(cita.fecha, cita.hora, ahora);
        const usuario = cita.Paciente?.Usuario;
        if (!tipo || !usuario?.correo) continue;
        const preferencias = await ConfiguracionNotificacion.findOne({ where: { usuario_id: usuario.id_usuario } });
        if (preferencias && !preferencias[tipo]) continue;

        const clave = appointmentReminderKey(cita.fecha, cita.hora);
        await enqueueNotification({ clave, evento: tipo, citaId: cita.id_cita, usuarioId: usuario.id_usuario });
    }
}

export function startAppointmentReminders() {
    let ejecutando = false;
    const ejecutar = async () => {
        if (ejecutando) return;
        ejecutando = true;
        try {
            await processAppointmentReminders();
            await processNotificationQueue();
        }
        catch (error) { console.error('No se pudieron procesar notificaciones:', { message: error.message }); }
        finally { ejecutando = false; }
    };
    void ejecutar();
    const timer = setInterval(ejecutar, 5 * MINUTO);
    timer.unref();
    return timer;
}
