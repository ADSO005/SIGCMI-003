export default {
    async up(queryInterface) {
        const columns = await queryInterface.describeTable('notificaciones');

        if (columns.lease_token && columns.turno) {
            throw new Error('La tabla notificaciones tiene lease_token y turno; revisa los datos antes de continuar.');
        }
        if (columns.lease_token) {
            await queryInterface.renameColumn('notificaciones', 'lease_token', 'turno');
        } else if (!columns.turno) {
            throw new Error('No existe lease_token ni turno en la tabla notificaciones.');
        }
    },

    async down(queryInterface) {
        const columns = await queryInterface.describeTable('notificaciones');

        if (columns.turno && columns.lease_token) {
            throw new Error('La tabla notificaciones tiene turno y lease_token; revisa los datos antes de revertir.');
        }
        if (columns.turno) {
            await queryInterface.renameColumn('notificaciones', 'turno', 'lease_token');
        } else if (!columns.lease_token) {
            throw new Error('No existe turno ni lease_token en la tabla notificaciones.');
        }
    },
};
