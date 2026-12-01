import { DataTypes } from 'sequelize';

export default {
    async up(queryInterface) {
        const tokenColumns = await queryInterface.describeTable('tokens');
        if (tokenColumns.cookieLogin && !tokenColumns.token) {
            await queryInterface.renameColumn('tokens', 'cookieLogin', 'token');
        } else if (tokenColumns.cookieLogin || !tokenColumns.token) {
            throw new Error('Estructura inesperada en tokens.');
        }
        await queryInterface.changeColumn('tokens', 'tipo', {
            type: DataTypes.ENUM('VERIFICACION', 'RECUPERAR_PASSWORD', 'CONFIRMAR_CUENTA_ADMIN', 'SESION', 'CAMBIAR_PASSWORD'),
            allowNull: false,
        });
        const users = await queryInterface.describeTable('usuarios');
        if (users.cookiePassword) {
            await queryInterface.sequelize.query(`INSERT INTO tokens (usuario_id, token, tipo, fecha_creacion, fecha_expiracion, usado, intentos)
                SELECT u.id_usuario, SHA2(u.cookiePassword, 256), 'CAMBIAR_PASSWORD', NOW(), DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0, 0
                FROM usuarios u WHERE u.cookiePassword IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM tokens t WHERE t.usuario_id = u.id_usuario AND t.tipo = 'CAMBIAR_PASSWORD' AND t.token = SHA2(u.cookiePassword, 256))`);
            await queryInterface.removeColumn('usuarios', 'cookiePassword');
        }
    },
    async down() {
        throw new Error('La centralizacion de recuperacion no se revierte automaticamente.');
    },
};
