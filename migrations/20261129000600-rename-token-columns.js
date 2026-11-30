async function renameColumn(queryInterface, table, oldName, newName) {
    const columns = await queryInterface.describeTable(table);
    if (columns[oldName] && !columns[newName]) {
        await queryInterface.renameColumn(table, oldName, newName);
    } else if (columns[oldName] || !columns[newName]) {
        throw new Error(`No se pudo renombrar ${table}.${oldName}: estructura inesperada.`);
    }
}

export default {
    async up(queryInterface) {
        await renameColumn(queryInterface, 'tokens', 'token', 'valor_token');
        await renameColumn(queryInterface, 'usuarios', 'token_reset', 'referencia_recuperacion');
    },
    async down(queryInterface) {
        await renameColumn(queryInterface, 'usuarios', 'referencia_recuperacion', 'token_reset');
        await renameColumn(queryInterface, 'tokens', 'valor_token', 'token');
    },
};
