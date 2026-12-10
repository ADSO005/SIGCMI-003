import { DataTypes } from "sequelize";

export default {
    async up(queryInterface) {
        await queryInterface.dropTable("solicitudes_whatsapp");
    },

    async down(queryInterface) {
        await queryInterface.createTable("solicitudes_whatsapp", {
            id_solicitud: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true,
                allowNull: false
            },
            nombre_paciente: {
                type: DataTypes.STRING(100),
                allowNull: true
            },
            telefono: {
                type: DataTypes.STRING(20),
                allowNull: false
            },
            mensaje: {
                type: DataTypes.TEXT,
                allowNull: false
            },
            estado: {
                type: DataTypes.ENUM("Pendiente", "En Proceso", "Atendida", "Cancelada"),
                defaultValue: "Pendiente"
            },
            usuario_asignado: {
                type: DataTypes.INTEGER,
                allowNull: true,
                references: {
                    model: "usuarios",
                    key: "id_usuario"
                },
                onDelete: "SET NULL",
                onUpdate: "CASCADE"
            },
            cita_id: {
                type: DataTypes.INTEGER,
                allowNull: true,
                references: {
                    model: "citas",
                    key: "id_cita"
                },
                onDelete: "SET NULL",
                onUpdate: "CASCADE"
            },
            fecha: {
                type: DataTypes.DATE,
                allowNull: true,
                defaultValue: DataTypes.NOW
            }
        });
    }
};
