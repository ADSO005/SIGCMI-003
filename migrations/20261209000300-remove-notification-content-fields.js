import { DataTypes } from 'sequelize';

// Removes notification copy and sent-time columns that are not read by the application.
export default {
    async up(queryInterface) {
        const columns = await queryInterface.describeTable('notificaciones');
        for (const column of ['titulo', 'mensaje', 'fecha_envio']) {
            if (columns[column]) await queryInterface.removeColumn('notificaciones', column);
        }
    },

    async down(queryInterface) {
        const columns = await queryInterface.describeTable('notificaciones');
        if (!columns.titulo) {
            await queryInterface.addColumn('notificaciones', 'titulo', {
                type: DataTypes.STRING(150),
                allowNull: true,
            });
        }
        if (!columns.mensaje) {
            await queryInterface.addColumn('notificaciones', 'mensaje', {
                type: DataTypes.TEXT,
                allowNull: true,
            });
        }
        if (!columns.fecha_envio) {
            await queryInterface.addColumn('notificaciones', 'fecha_envio', {
                type: DataTypes.DATE,
                allowNull: true,
            });
        }
    },
};
