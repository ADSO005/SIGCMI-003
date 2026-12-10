const columnasMotivo = [
    "motivo_consulta",
    "motivo_cancelacion",
    "motivo_reprogramacion",
    "motivo_cierre_sin_finalizar",
];

export default {
    async up(queryInterface) {
        const [motivosLargos] = await queryInterface.sequelize.query(`
            SELECT COUNT(*) AS total
            FROM \`citas\`
            WHERE ${columnasMotivo.map(columna => `CHAR_LENGTH(\`${columna}\`) > 100`).join(" OR ")}
        `);

        if (Number(motivosLargos?.[0]?.total) > 0) {
            throw new Error("No se limitaron los motivos de citas: hay registros que superan 100 caracteres y deben revisarse.");
        }

        await queryInterface.sequelize.query(`
            ALTER TABLE \`citas\`
                MODIFY COLUMN \`motivo_consulta\` VARCHAR(100) NULL,
                MODIFY COLUMN \`motivo_cancelacion\` VARCHAR(100) NULL,
                MODIFY COLUMN \`motivo_reprogramacion\` VARCHAR(100) NULL,
                MODIFY COLUMN \`motivo_cierre_sin_finalizar\` VARCHAR(100) NULL
        `);
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE \`citas\`
                MODIFY COLUMN \`motivo_consulta\` TEXT NULL,
                MODIFY COLUMN \`motivo_cancelacion\` TEXT NULL,
                MODIFY COLUMN \`motivo_reprogramacion\` TEXT NULL,
                MODIFY COLUMN \`motivo_cierre_sin_finalizar\` TEXT NULL
        `);
    },
};
