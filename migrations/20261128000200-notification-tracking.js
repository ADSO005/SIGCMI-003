import { DataTypes } from 'sequelize';

// Las columnas cita_id y evento también las crea 20261127000300; se comprueba antes de agregar.
export default {
  async up(queryInterface) {
    const columns = await queryInterface.describeTable('notificaciones');
    if (!columns.cita_id) await queryInterface.addColumn('notificaciones', 'cita_id', { type: DataTypes.INTEGER, allowNull: true });
    if (!columns.evento) await queryInterface.addColumn('notificaciones', 'evento', { type: DataTypes.STRING(40), allowNull: true });
    if (!columns.id_externo) await queryInterface.addColumn('notificaciones', 'id_externo', { type: DataTypes.STRING(120), allowNull: true });

    const indexes = await queryInterface.showIndex('notificaciones');
    const tiene = (nombre) => indexes.some((indice) => indice.name === nombre);
    if (!tiene('idx_notificaciones_cita_evento')) {
      await queryInterface.addIndex('notificaciones', ['cita_id', 'evento', 'canal'], { name: 'idx_notificaciones_cita_evento' });
    }
    if (!tiene('idx_notificaciones_id_externo')) {
      await queryInterface.addIndex('notificaciones', ['id_externo'], { name: 'idx_notificaciones_id_externo' });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('notificaciones');
    const tiene = (nombre) => indexes.some((indice) => indice.name === nombre);
    if (tiene('idx_notificaciones_id_externo')) await queryInterface.removeIndex('notificaciones', 'idx_notificaciones_id_externo');
    if (tiene('idx_notificaciones_cita_evento')) await queryInterface.removeIndex('notificaciones', 'idx_notificaciones_cita_evento');
    const columns = await queryInterface.describeTable('notificaciones');
    if (columns.id_externo) await queryInterface.removeColumn('notificaciones', 'id_externo');
    // cita_id y evento pertenecen también a 20261127000300: no se eliminan aquí.
  },
};
