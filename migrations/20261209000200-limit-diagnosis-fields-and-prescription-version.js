const columnasTexto = ["sintomas", "diagnostico", "tratamiento", "notas_adicionales"];

export default {
    async up(queryInterface) {
        const [textosLargos] = await queryInterface.sequelize.query(`
            SELECT COUNT(*) AS total
            FROM \`diagnosticos\`
            WHERE ${columnasTexto.map(columna => `CHAR_LENGTH(\`${columna}\`) > 250`).join(" OR ")}
        `);
        if (Number(textosLargos?.[0]?.total) > 0) {
            throw new Error("No se limitaron los campos del diagnóstico: hay textos que superan 250 caracteres y deben revisarse.");
        }

        const [versionesFueraDeRango] = await queryInterface.sequelize.query(`
            SELECT COUNT(*) AS total
            FROM \`diagnosticos\`
            WHERE \`version_prescripciones\` > 65535
        `);
        if (Number(versionesFueraDeRango?.[0]?.total) > 0) {
            throw new Error("No se cambió version_prescripciones: hay valores superiores al máximo de SMALLINT UNSIGNED (65535).");
        }

        await queryInterface.sequelize.query(`
            ALTER TABLE \`diagnosticos\`
                MODIFY COLUMN \`sintomas\` VARCHAR(250) NULL,
                MODIFY COLUMN \`diagnostico\` VARCHAR(250) NULL,
                MODIFY COLUMN \`tratamiento\` VARCHAR(250) NULL,
                MODIFY COLUMN \`notas_adicionales\` VARCHAR(250) NULL,
                MODIFY COLUMN \`version_prescripciones\` SMALLINT UNSIGNED NOT NULL DEFAULT 0
        `);
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE \`diagnosticos\`
                MODIFY COLUMN \`sintomas\` TEXT NULL,
                MODIFY COLUMN \`diagnostico\` TEXT NULL,
                MODIFY COLUMN \`tratamiento\` TEXT NULL,
                MODIFY COLUMN \`notas_adicionales\` TEXT NULL,
                MODIFY COLUMN \`version_prescripciones\` INT UNSIGNED NOT NULL DEFAULT 0
        `);
    },
};
