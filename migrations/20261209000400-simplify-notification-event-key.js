import { QueryTypes } from 'sequelize';

const SINGLE_KEY_INDEX = 'notificaciones_clave_evento_unica';
const COMPOSITE_KEY_INDEX = 'notificaciones_cita_evento_clave_unica';
const REMINDER_EVENTS = new Set(['recordatorio_24h', 'recordatorio_1h']);
const OLD_REMINDER_KEY = /^cita-(\d+)-(\d{4}-\d{2}-\d{2})-(\d{4})-(recordatorio_24h|recordatorio_1h)$/;
const SHORT_REMINDER_KEY = /^\d{4}-\d{2}-\d{2}-\d{4}$/;

function fieldsOf(index) {
    return (index.fields || []).map((field) => field.attribute || field.name || field.field);
}

function indexHasFields(index, fields) {
    const actual = fieldsOf(index);
    return actual.length === fields.length && fields.every((field, position) => actual[position] === field);
}

function normalizedKey(row) {
    if (REMINDER_EVENTS.has(row.evento)) {
        const oldKey = OLD_REMINDER_KEY.exec(row.clave_evento);
        if (oldKey) {
            if (oldKey[1] !== String(row.cita_id) || oldKey[4] !== row.evento) {
                throw new Error(`La clave del recordatorio ${row.id_notificacion} no coincide con su cita o evento.`);
            }
            return `${oldKey[2]}-${oldKey[3]}`;
        }
        if (SHORT_REMINDER_KEY.test(row.clave_evento)) return row.clave_evento;
        throw new Error(`Formato de clave no reconocido para la notificación ${row.id_notificacion}.`);
    }

    if (row.evento === 'nuevo_diagnostico') {
        if (row.clave_evento === `diagnostico-${row.cita_id}` || row.clave_evento === 'unico') return 'unico';
        throw new Error(`Formato de clave no reconocido para el diagnóstico ${row.id_notificacion}.`);
    }

    return row.clave_evento;
}

function assertUniqueComposite(rows, keyFor) {
    const seen = new Set();
    for (const row of rows) {
        if (row.cita_id == null || row.evento == null) continue;
        const signature = JSON.stringify([String(row.cita_id), String(row.evento), keyFor(row)]);
        if (seen.has(signature)) throw new Error('Hay claves repetidas para la misma cita y evento; revisa notificaciones antes de migrar.');
        seen.add(signature);
    }
}

export default {
    async up(queryInterface) {
        const rows = await queryInterface.sequelize.query(
            'SELECT id_notificacion, clave_evento, cita_id, evento FROM notificaciones WHERE clave_evento IS NOT NULL',
            { type: QueryTypes.SELECT }
        );
        assertUniqueComposite(rows, normalizedKey);

        const indexes = await queryInterface.showIndex('notificaciones');
        for (const index of indexes) {
            if (index.unique && indexHasFields(index, ['clave_evento'])) {
                await queryInterface.removeIndex('notificaciones', index.name);
            }
        }

        for (const row of rows) {
            const clave = normalizedKey(row);
            if (clave !== row.clave_evento) {
                await queryInterface.sequelize.query(
                    'UPDATE notificaciones SET clave_evento = ? WHERE id_notificacion = ?',
                    { replacements: [clave, row.id_notificacion] }
                );
            }
        }

        const currentIndexes = await queryInterface.showIndex('notificaciones');
        if (!currentIndexes.some((index) => index.unique && indexHasFields(index, ['cita_id', 'evento', 'clave_evento']))) {
            await queryInterface.addIndex('notificaciones', ['cita_id', 'evento', 'clave_evento'], {
                name: COMPOSITE_KEY_INDEX,
                unique: true,
            });
        }
    },

    async down(queryInterface) {
        const rows = await queryInterface.sequelize.query(
            'SELECT id_notificacion, clave_evento, cita_id, evento FROM notificaciones WHERE clave_evento IS NOT NULL',
            { type: QueryTypes.SELECT }
        );
        const restoreKey = (row) => {
            if (REMINDER_EVENTS.has(row.evento) && SHORT_REMINDER_KEY.test(row.clave_evento)) {
                return `cita-${row.cita_id}-${row.clave_evento.slice(0, 10)}-${row.clave_evento.slice(11)}-${row.evento}`;
            }
            if (row.evento === 'nuevo_diagnostico' && row.clave_evento === 'unico') {
                return `diagnostico-${row.cita_id}`;
            }
            return row.clave_evento;
        };
        const restored = rows.map((row) => ({ ...row, restoredKey: restoreKey(row) }));
        const seen = new Set();
        for (const row of restored) {
            if (seen.has(row.restoredKey)) throw new Error('No se puede revertir: la restauración generaría claves duplicadas.');
            seen.add(row.restoredKey);
        }

        const indexes = await queryInterface.showIndex('notificaciones');
        for (const index of indexes) {
            if (index.unique && indexHasFields(index, ['cita_id', 'evento', 'clave_evento'])) {
                await queryInterface.removeIndex('notificaciones', index.name);
            }
        }

        for (const row of restored) {
            if (row.restoredKey !== row.clave_evento) {
                await queryInterface.sequelize.query(
                    'UPDATE notificaciones SET clave_evento = ? WHERE id_notificacion = ?',
                    { replacements: [row.restoredKey, row.id_notificacion] }
                );
            }
        }

        const currentIndexes = await queryInterface.showIndex('notificaciones');
        if (!currentIndexes.some((index) => index.unique && indexHasFields(index, ['clave_evento']))) {
            await queryInterface.addIndex('notificaciones', ['clave_evento'], {
                name: SINGLE_KEY_INDEX,
                unique: true,
            });
        }
    },
};
