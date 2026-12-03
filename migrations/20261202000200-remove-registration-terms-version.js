const tablas = ["registros_pendientes", "usuarios"];

export default {
    async up(queryInterface) {
        for (const tabla of tablas) {
            const columnas = await queryInterface.describeTable(tabla);
            if (columnas.terminos_version) {
                await queryInterface.removeColumn(tabla, "terminos_version");
            }
        }
    },
};
