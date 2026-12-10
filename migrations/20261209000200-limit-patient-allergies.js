import { DataTypes } from 'sequelize'

export default {
    async up(queryInterface) {
        const [filas] = await queryInterface.sequelize.query(
            'SELECT COUNT(*) AS total FROM `pacientes` WHERE CHAR_LENGTH(`alergias`) > 250'
        )
        if (Number(filas[0]?.total || 0) > 0) {
            throw new Error('No se puede limitar alergias: existen registros de más de 250 caracteres.')
        }
        await queryInterface.changeColumn('pacientes', 'alergias', {
            type: DataTypes.STRING(250), allowNull: true
        })
    },
    async down(queryInterface) {
        await queryInterface.changeColumn('pacientes', 'alergias', {
            type: DataTypes.TEXT, allowNull: true
        })
    }
}
