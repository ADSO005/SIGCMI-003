import { DataTypes } from 'sequelize'

export default {
    async up(queryInterface) {
        await queryInterface.changeColumn('tokens', 'tipo', {
            type: DataTypes.ENUM('VERIFICACION', 'RECUPERAR_PASSWORD', 'CONFIRMAR_CUENTA_ADMIN', 'SESION', 'CAMBIAR_PASSWORD', 'VALIDAR_PASSWORD'),
            allowNull: false
        })
        const tables = await queryInterface.showAllTables()
        if (!tables.includes('paciente_intentos_password')) return
        // Un identificador determinista permite reintentar sin duplicar registros.
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                INSERT INTO tokens (usuario_id, token, tipo, fecha_creacion, fecha_expiracion, usado, intentos)
                SELECT usuario_id, SHA2(CONCAT('patient-password-attempts:', usuario_id), 256),
                    'VALIDAR_PASSWORD', DATE_SUB(hasta, INTERVAL 15 MINUTE), hasta, 0, fallos
                FROM paciente_intentos_password
                ON DUPLICATE KEY UPDATE intentos = VALUES(intentos), fecha_expiracion = VALUES(fecha_expiracion)
            `, { transaction })
        })
        await queryInterface.dropTable('paciente_intentos_password')
    },
    async down() {
        throw new Error('Los contadores de seguridad migrados no se revierten automáticamente.')
    }
}
