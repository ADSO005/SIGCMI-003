import { DataTypes } from 'sequelize';

export default {
    async up(queryInterface) {
        const columns = await queryInterface.describeTable('tokens');
        if (!columns.intentos) {
            await queryInterface.addColumn('tokens', 'intentos', {
                type: DataTypes.INTEGER,
                allowNull: false,
                defaultValue: 0,
            });
        }
        const indexes = await queryInterface.showIndex('tokens');
        if (!indexes.some(index => index.name === 'idx_tokens_usuario_fecha')) {
            await queryInterface.addIndex('tokens', ['usuario_id', 'fecha_creacion'], {
                name: 'idx_tokens_usuario_fecha',
            });
        }
    },
    async down() {
        throw new Error('No se revierten automáticamente los datos de verificación OTP.');
    },
};
