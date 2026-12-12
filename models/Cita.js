import { DataTypes } from "sequelize";
import db from "../config/db.js";

const Cita = db.define(
    "Cita",
    {
        id_cita: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },

        paciente_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },

        medico_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },

        estado_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },

        creado_por: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },

        fecha: {
            type: DataTypes.DATEONLY,
            allowNull: false,
        },

        hora: {
            type: DataTypes.TIME,
            allowNull: false,
        },

        // Sin duración predeterminada: las citas antiguas pueden tener duración desconocida.
        duracion_minutos: {
            type: DataTypes.INTEGER, allowNull: true, defaultValue: null,
            validate: { isInt: true, min: 1, max: 1440 },
        },

        motivo_consulta: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },

        fecha_creacion: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },

        fecha_inicio_atencion: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        fecha_fin_atencion: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        fecha_cierre_sin_finalizar: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        motivo_cierre_sin_finalizar: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },

        cerrada_por_medico_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },

        motivo_cancelacion: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },

        cancelado_por: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },

        fecha_cancelacion: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        reprogramado_por: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },

        fecha_reprogramacion: {
            type: DataTypes.DATE,
            allowNull: true,
        },

        motivo_reprogramacion: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },
    },
    {
        tableName: "citas",
        timestamps: false,
        freezeTableName: true,
    }
);

export default Cita;
