import { DataTypes } from 'sequelize';

export default {
    async up(queryInterface) {
        await queryInterface.changeColumn('tokens', 'tipo', {
            type: DataTypes.ENUM('VERIFICACION', 'RECUPERAR_PASSWORD', 'CONFIRMAR_CUENTA_ADMIN'),
            allowNull: false,
        });
    },
    async down() {
        throw new Error('No se revierte automáticamente el tipo de confirmación de cuentas.');
    },
};
