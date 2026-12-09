import { DataTypes } from 'sequelize'

export default {
    async up(queryInterface) {
        await queryInterface.createTable('paciente_intentos_password', {
            usuario_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false, references: { model: 'usuarios', key: 'id_usuario' }, onDelete: 'CASCADE' },
            fallos: { type: DataTypes.INTEGER, allowNull: false },
            hasta: { type: DataTypes.DATE, allowNull: false }
        })
    },
    async down() { throw new Error('No se revierten automáticamente los intentos de seguridad.') }
}
