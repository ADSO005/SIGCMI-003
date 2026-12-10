import { DataTypes } from 'sequelize';

const tables = ['registros_pendientes', 'usuarios'];

export default {
    async up(queryInterface) {
        for (const table of tables) {
            const columns = await queryInterface.describeTable(table);
            if (columns.terminos_condiciones) {
                await queryInterface.removeColumn(table, 'terminos_condiciones');
            }
        }
    },

    async down(queryInterface) {
        for (const table of tables) {
            const columns = await queryInterface.describeTable(table);
            if (!columns.terminos_condiciones) {
                await queryInterface.addColumn(table, 'terminos_condiciones', {
                    type: DataTypes.DATE,
                    allowNull: true,
                });
            }
        }
    },
};
