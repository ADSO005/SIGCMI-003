import { DataTypes } from 'sequelize';

export default {
    async up(queryInterface) {
        await queryInterface.changeColumn('tokens', 'tipo', {
            type: DataTypes.ENUM('VERIFICACION', 'RECUPERAR_PASSWORD', 'CONFIRMAR_CUENTA_ADMIN', 'SESION'),
            allowNull: false,
        });
    },
    async down() {
        throw new Error('No se revierte automaticamente mientras existan tokens de sesion.');
    },
};
