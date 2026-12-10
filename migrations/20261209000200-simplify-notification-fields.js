import { DataTypes, QueryTypes } from 'sequelize';

// Removes unused callback fields and appointment date/time snapshots from notifications.
export default {
    async up(queryInterface) {
        const constraints = await queryInterface.sequelize.query(
            `SELECT CONSTRAINT_NAME AS name
             FROM information_schema.KEY_COLUMN_USAGE
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'notificaciones'
               AND COLUMN_NAME = 'enviado_por'
               AND REFERENCED_TABLE_NAME IS NOT NULL`,
            { type: QueryTypes.SELECT }
        );

        for (const constraint of constraints) {
            await queryInterface.removeConstraint('notificaciones', constraint.name);
        }

        const indexes = await queryInterface.showIndex('notificaciones');
        if (indexes.some((index) => index.name === 'idx_notificaciones_id_externo')) {
            await queryInterface.removeIndex('notificaciones', 'idx_notificaciones_id_externo');
        }

        const columns = await queryInterface.describeTable('notificaciones');
        for (const column of ['enviado_por', 'tipo', 'fecha_entrega', 'error_envio', 'id_externo', 'fecha_cita', 'hora_cita']) {
            if (columns[column]) await queryInterface.removeColumn('notificaciones', column);
        }
    },

    async down(queryInterface) {
        let columns = await queryInterface.describeTable('notificaciones');
        if (!columns.enviado_por) {
            await queryInterface.addColumn('notificaciones', 'enviado_por', {
                type: DataTypes.INTEGER,
                allowNull: true,
            });
            await queryInterface.addConstraint('notificaciones', {
                fields: ['enviado_por'],
                type: 'foreign key',
                name: 'fk_notificaciones_enviado_por',
                references: { table: 'usuarios', field: 'id_usuario' },
                onDelete: 'SET NULL',
                onUpdate: 'CASCADE',
            });
        }
        if (!columns.tipo) {
            await queryInterface.addColumn('notificaciones', 'tipo', {
                type: DataTypes.ENUM('Automatica', 'Manual'),
                defaultValue: 'Automatica',
            });
        }
        if (!columns.fecha_entrega) {
            await queryInterface.addColumn('notificaciones', 'fecha_entrega', {
                type: DataTypes.DATE,
                allowNull: true,
            });
        }
        if (!columns.error_envio) {
            await queryInterface.addColumn('notificaciones', 'error_envio', {
                type: DataTypes.TEXT,
                allowNull: true,
            });
        }
        if (!columns.id_externo) {
            await queryInterface.addColumn('notificaciones', 'id_externo', {
                type: DataTypes.STRING(120),
                allowNull: true,
            });
        }
        if (!columns.fecha_cita) {
            await queryInterface.addColumn('notificaciones', 'fecha_cita', {
                type: DataTypes.DATEONLY,
                allowNull: true,
            });
        }
        if (!columns.hora_cita) {
            await queryInterface.addColumn('notificaciones', 'hora_cita', {
                type: DataTypes.TIME,
                allowNull: true,
            });
        }

        const indexes = await queryInterface.showIndex('notificaciones');
        if (!indexes.some((index) => index.name === 'idx_notificaciones_id_externo')) {
            await queryInterface.addIndex('notificaciones', ['id_externo'], { name: 'idx_notificaciones_id_externo' });
        }
    },
};
