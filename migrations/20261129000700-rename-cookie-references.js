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
        await renameColumn(queryInterface, 'tokens', 'valor_token', 'cookieLogin');
        await renameColumn(queryInterface, 'usuarios', 'referencia_recuperacion', 'cookiePassword');
    },
    async down(queryInterface) {
        await renameColumn(queryInterface, 'usuarios', 'cookiePassword', 'referencia_recuperacion');
        await renameColumn(queryInterface, 'tokens', 'cookieLogin', 'valor_token');
    },
};
