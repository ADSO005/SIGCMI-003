import { DataTypes } from 'sequelize';

// Moves queue processing fields into `notificaciones`, preserving existing jobs before dropping the queue table.
export default {
    async up(queryInterface) {
        let columns = await queryInterface.describeTable('notificaciones');
        if (!columns.intentos) await queryInterface.addColumn('notificaciones', 'intentos', { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 });
        if (!columns.fecha_programada) await queryInterface.addColumn('notificaciones', 'fecha_programada', { type: DataTypes.DATE, allowNull: true });
        if (!columns.lease_token) await queryInterface.addColumn('notificaciones', 'lease_token', { type: DataTypes.STRING(32), allowNull: true });
        if (!columns.actualizado) await queryInterface.addColumn('notificaciones', 'actualizado', { type: DataTypes.DATE, allowNull: true });

        columns = await queryInterface.describeTable('notificaciones');
        if (!String(columns.estado.type).toLowerCase().includes('procesando')) {
            await queryInterface.changeColumn('notificaciones', 'estado', {
                type: DataTypes.ENUM('Pendiente', 'Procesando', 'Enviada', 'Error', 'Omitida'),
                defaultValue: 'Pendiente',
            });
        }

        const tables = await queryInterface.showAllTables();
        const hasQueue = tables.some((table) => (typeof table === 'string' ? table : Object.values(table)[0]) === 'cola_notificaciones');
        if (hasQueue) {
            await queryInterface.sequelize.query(
                `UPDATE notificaciones AS n
                 INNER JOIN cola_notificaciones AS c ON c.notificacion_id = n.id_notificacion
                 SET n.estado = c.estado,
                     n.intentos = c.intentos,
                     n.fecha_programada = COALESCE(c.fecha_programada, NOW()),
                     n.fecha_envio = COALESCE(n.fecha_envio, c.fecha_proceso),
                     n.lease_token = c.lease_token,
                     n.actualizado = COALESCE(c.actualizado, c.fecha_proceso, NOW())`
            );
            await queryInterface.dropTable('cola_notificaciones');
        }

        const indexes = await queryInterface.showIndex('notificaciones');
        const indexNames = new Set(indexes.map((index) => index.name));
        if (!indexNames.has('idx_notificaciones_cola')) {
            await queryInterface.addIndex('notificaciones', ['evento', 'estado', 'fecha_programada'], { name: 'idx_notificaciones_cola' });
        }
        if (!indexNames.has('idx_notificaciones_lease')) {
            await queryInterface.addIndex('notificaciones', ['estado', 'actualizado'], { name: 'idx_notificaciones_lease' });
        }
    },

    async down() {
        throw new Error('La migracion unifica los registros de la cola y no se revierte automaticamente.');
    },
};
