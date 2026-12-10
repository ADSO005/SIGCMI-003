import test from 'node:test'
import assert from 'node:assert/strict'
import { obtenerFechaActualBogota, obtenerEstadoCitaPaciente } from '../../helpers/patientAppointmentStatus.js'

test('las citas activas de días pasados se muestran como no completadas', () => {
    for (const estado of ['Pendiente', 'Confirmada', 'En Curso']) {
        assert.equal(obtenerEstadoCitaPaciente('2026-11-13', estado, '2026-12-07'), 'Cita no completada')
    }
})

test('conserva los estados de citas de hoy o futuras y los estados finales', () => {
    for (const fecha of ['2026-12-07', '2026-12-08']) {
        assert.equal(obtenerEstadoCitaPaciente(fecha, 'Pendiente', '2026-12-07'), 'Pendiente')
    }
    for (const estado of ['Completada', 'Cancelada', 'Cerrada sin finalizar']) {
        assert.equal(obtenerEstadoCitaPaciente('2026-11-13', estado, '2026-12-07'), estado)
    }
})

test('el cambio de día usa la zona horaria de Bogotá', () => {
    assert.equal(obtenerFechaActualBogota(new Date('2026-12-08T04:59:59Z')), '2026-12-07')
    assert.equal(obtenerFechaActualBogota(new Date('2026-12-08T05:00:00Z')), '2026-12-08')
})
