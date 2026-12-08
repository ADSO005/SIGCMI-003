import { DataTypes } from "sequelize";

const tablas = ["registros_pendientes", "usuarios"];
const columnas = {
    terminos_condiciones: DataTypes.DATE,
    terminos_version: DataTypes.STRING(50),
};

export default {
    async up(queryInterface) {
        for (const tabla of tablas) {
            const existentes = await queryInterface.describeTable(tabla);
            for (const [nombre, type] of Object.entries(columnas)) {
                if (!existentes[nombre]) {
                    await queryInterface.addColumn(tabla, nombre, { type, allowNull: true });
                }
            }
        }
    },
};
