import { DataTypes } from "sequelize";
import db from "../config/db.js";

const Notificacion = db.define(
    "Notificacion",
    {
        id_notificacion: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },

        usuario_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },

        clave_evento: { type: DataTypes.STRING(100), allowNull: true },
        evento: { type: DataTypes.STRING(40), allowNull: true },
        cita_id: { type: DataTypes.INTEGER, allowNull: true },

        canal: {
            type: DataTypes.ENUM(
                "Correo",
                "WhatsApp",
                "Sistema"
            ),
            allowNull: false,
        },

        estado: {
            type: DataTypes.ENUM(
                "Pendiente",
                "Procesando",
                "Enviada",
                "Error",
                "Omitida"
            ),
            defaultValue: "Pendiente",
        },

        // Campos operativos para procesar la cola dentro de esta misma fila.
        intentos: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },

        fecha_programada: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        // Identifica temporalmente qué proceso tiene reservada esta notificación.
        turno: {
            type: DataTypes.STRING(32),
            allowNull: true,
        },

        actualizado: {
            type: DataTypes.DATE,
            allowNull: true,
        },

    },
    {
        tableName: "notificaciones",
        timestamps: false,
        freezeTableName: true,
    }
);

export default Notificacion;
