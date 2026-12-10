import { randomBytes } from 'node:crypto';
import { Op, QueryTypes } from 'sequelize';
import db from '../../config/db.js';
import { Cita, EstadoCita, Paciente, Usuario, Diagnostico } from '../../models/index.js';
import ConfiguracionNotificacion from '../../models/ConfiguracionNotificacion.js';
import { sendAppointmentNotificationEmail, sendDiagnosisNotificationEmail } from '../notificaciones/emailService.js';
import { appointmentReminderKey, reminderType } from './reminderType.js';

const EVENTOS = new Set(['recordatorio_24h', 'recordatorio_1h', 'nuevo_diagnostico']);
const MINUTO = 60_000;

// Registra el aviso y su trabajo de entrega en una sola fila de `notificaciones`.
export async function enqueueNotification({ clave, evento, citaId, usuarioId }, transaction) {
    if (!EVENTOS.has(evento)) throw new Error('Evento de notificacion no permitido.');

    const work = async (tx) => {
        await db.query(
            'INSERT IGNORE INTO notificaciones (usuario_id, canal, estado, clave_evento, evento, cita_id, intentos, fecha_programada, actualizado) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
            {
                replacements: [usuarioId, 'Correo', 'Pendiente', clave, evento, citaId, new Date(), new Date()],
                transaction: tx,
            }
        );

        const rows = await db.query(
            'SELECT id_notificacion FROM notificaciones WHERE cita_id = ? AND evento = ? AND clave_evento = ? FOR UPDATE',
            { replacements: [citaId, evento, clave], type: QueryTypes.SELECT, transaction: tx }
        );
        if (!rows.length) throw new Error('No se pudo registrar la notificacion.');
    };

    return transaction ? work(transaction) : db.transaction(work);
}

export async function processNotificationQueue() {
    const stale = new Date(Date.now() - 2 * MINUTO);

    // Cierra trabajos que agotaron sus intentos y quedaron bloqueados por un worker detenido.
    await db.query(
        "UPDATE notificaciones SET estado='Error', turno=NULL, actualizado=? WHERE evento IN ('recordatorio_24h','recordatorio_1h','nuevo_diagnostico') AND estado='Procesando' AND intentos>=5 AND actualizado < ?",
        { replacements: [new Date(), stale] }
    );

    const items = await db.query(
        "SELECT id_notificacion, clave_evento, evento, cita_id, usuario_id FROM notificaciones WHERE evento IN ('recordatorio_24h','recordatorio_1h','nuevo_diagnostico') AND fecha_programada <= ? AND intentos < 5 AND (estado='Pendiente' OR (estado='Procesando' AND actualizado < ?)) ORDER BY fecha_programada LIMIT 50",
        { replacements: [new Date(), stale], type: QueryTypes.SELECT }
    );

    for (const item of items) {
        const turno = randomBytes(8).toString('hex');
        const [, changed] = await db.query(
            "UPDATE notificaciones SET estado='Procesando', turno=?, actualizado=?, intentos=intentos+1 WHERE id_notificacion=? AND intentos<5 AND (estado='Pendiente' OR (estado='Procesando' AND actualizado < ?))",
            { replacements: [turno, new Date(), item.id_notificacion, stale] }
        );
        if (!changed?.affectedRows) continue;

        try {
            const diagnosis = item.evento === 'nuevo_diagnostico';
            const include = [
                { model: EstadoCita, as: 'Estado', required: true, where: { nombre: diagnosis ? 'Completada' : { [Op.in]: ['Pendiente', 'Confirmada'] } } },
                { model: Paciente, required: true, include: [{ model: Usuario, required: true, where: { id_usuario: item.usuario_id } }] },
            ];
            if (diagnosis) include.push({ model: Diagnostico, as: 'Diagnostico', required: true, attributes: ['id_diagnostico'] });

            const cita = await Cita.findOne({ where: { id_cita: item.cita_id }, include });
            const usuario = cita?.Paciente?.Usuario;
            const preferences = usuario && await ConfiguracionNotificacion.findOne({ where: { usuario_id: usuario.id_usuario } });
            const allowed = usuario?.correo && usuario.estado && (!preferences || preferences[item.evento]);
            const current = diagnosis || (cita && appointmentReminderKey(cita.fecha, cita.hora) === item.clave_evento && reminderType(cita.fecha, cita.hora) === item.evento);

            if (allowed && current) {
                if (diagnosis) await sendDiagnosisNotificationEmail(usuario, `diagnostico-${item.cita_id}`);
                else {
                    const emailKey = `cita-${item.cita_id}-${item.clave_evento}-${item.evento}`;
                    await sendAppointmentNotificationEmail(usuario, cita, item.evento, emailKey);
                }
            }

            await db.transaction(async (tx) => {
                await db.query(
                    'UPDATE notificaciones SET estado=?, turno=NULL, actualizado=? WHERE id_notificacion=? AND turno=?',
                    {
                        replacements: [allowed && current ? 'Enviada' : 'Omitida', new Date(), item.id_notificacion, turno],
                        transaction: tx,
                    }
                );
            });
        } catch (error) {
            await db.query(
                "UPDATE notificaciones SET estado=IF(intentos>=5,'Error','Pendiente'), turno=NULL, actualizado=? WHERE id_notificacion=? AND turno=?",
                {
                    replacements: [new Date(), item.id_notificacion, turno],
                }
            );
            console.error('No se pudo procesar una notificacion:', { code: error.code, message: error.message });
        }
    }
}

export { reminderType };
