const legacyColumns = [
    'token', 'codigo', 'codigo_expira', 'codigo_intentos',
    'codigo_ultimo_envio', 'codigo_solicitudes', 'codigo_ventana_inicio',
];

export default {
    async up(queryInterface) {
        const tokenColumns = await queryInterface.describeTable('tokens');
        if (!tokenColumns.intentos) throw new Error('Primero debe aplicarse la migración OTP de tokens.');
        const columns = await queryInterface.describeTable('usuarios');
        for (const column of legacyColumns) {
            if (columns[column]) await queryInterface.removeColumn('usuarios', column);
        }
    },
    async down() {
        throw new Error('No se pueden restaurar automáticamente los datos eliminados de usuarios.');
    },
};
