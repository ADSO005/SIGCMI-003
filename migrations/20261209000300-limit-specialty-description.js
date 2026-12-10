export default {
    async up(queryInterface) {
        const [descripcionesFueraDeLimite] = await queryInterface.sequelize.query(`
            SELECT COUNT(*) AS total
            FROM \`especialidades\`
            WHERE CHAR_LENGTH(\`descripcion\`) > 250
        `);

        if (Number(descripcionesFueraDeLimite?.[0]?.total) > 0) {
            throw new Error("No se cambio descripcion: hay especialidades con descripciones que superan 250 caracteres.");
        }

        await queryInterface.sequelize.query(`
            ALTER TABLE \`especialidades\`
                MODIFY COLUMN \`descripcion\` VARCHAR(250) NULL
        `);
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE \`especialidades\`
                MODIFY COLUMN \`descripcion\` TEXT NULL
        `);
    },
};
