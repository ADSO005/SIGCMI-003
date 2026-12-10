import { DataTypes } from "sequelize";

const columnasRetiradas = ["descanso_posterior_minutos", "fecha_actualizacion"];

export default {
    async up(queryInterface) {
        const columnas = await queryInterface.describeTable("citas");

        for (const nombre of columnasRetiradas) {
            if (columnas[nombre]) {
                await queryInterface.removeColumn("citas", nombre);
            }
        }
    },

    // Rollback recrea la estructura, pero no puede recuperar los valores eliminados.
    async down(queryInterface) {
        const columnas = await queryInterface.describeTable("citas");

        if (!columnas.descanso_posterior_minutos) {
            await queryInterface.addColumn("citas", "descanso_posterior_minutos", {
                type: DataTypes.INTEGER,
                allowNull: true,
                defaultValue: null,
            });
        }

        if (!columnas.fecha_actualizacion) {
            await queryInterface.addColumn("citas", "fecha_actualizacion", {
                type: DataTypes.DATE,
                allowNull: true,
            });
        }
    },
};
