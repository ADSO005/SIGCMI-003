import { QueryTypes } from 'sequelize';

export default {
    async up(queryInterface) {
        const tables = await queryInterface.showAllTables();
        const exists = tables.some(table => (typeof table === 'string' ? table : Object.values(table)[0]) === 'plantillas_notificaciones');
        const columns = await queryInterface.describeTable('notificaciones');
        if (exists) {
            const [row] = await queryInterface.sequelize.query('SELECT COUNT(*) AS total FROM plantillas_notificaciones', { type: QueryTypes.SELECT });
            if (Number(row.total) > 0) throw new Error('No se eliminó plantillas_notificaciones: contiene registros que deben revisarse.');
        }
        if (columns.plantilla_id) {
            const [row] = await queryInterface.sequelize.query('SELECT COUNT(*) AS total FROM notificaciones WHERE plantilla_id IS NOT NULL', { type: QueryTypes.SELECT });
            if (Number(row.total) > 0) throw new Error('No se eliminó plantilla_id: existen notificaciones vinculadas a plantillas.');
            await queryInterface.removeColumn('notificaciones', 'plantilla_id');
        }
        if (exists) await queryInterface.dropTable('plantillas_notificaciones');
    },
    async down() {
        throw new Error('La eliminación de plantillas no se revierte automáticamente.');
    },
};
