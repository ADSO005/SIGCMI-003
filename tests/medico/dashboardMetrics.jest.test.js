import { test, expect } from '@jest/globals';

import {
    canStartAppointmentToday,
    consultaSupera24Horas,
    calculateDashboardMetrics
} from '../../services/medico/dashboardMetricsService.js';
// CP-001 | UH-041
// Verifica que una cita pueda iniciarse a su hora programada.
test('CP-001: permite iniciar una cita a la hora programada', () => {

    // Datos de la cita de prueba.
    const cita = {
        fecha: '2026-12-09',
        hora: '08:00:00'
    };

    // Simulamos las 8:00 a. m. en Colombia.
    const ahora = new Date('2026-12-09T08:00:00-05:00');

    // Ejecutamos la función que queremos comprobar.
    const resultado = canStartAppointmentToday(cita, ahora);

    // Verificamos que el resultado sea verdadero.
    expect(resultado).toBe(true);
});


// CP-002 | UH-041
// Verifica que una cita no pueda iniciarse antes de su hora.
test('CP-002: impide iniciar una cita antes de la hora programada', () => {

    // Datos de la cita de prueba.
    const cita = {
        fecha: '2026-12-09',
        hora: '08:00:00'
    };

    // Simulamos un segundo antes de la hora programada.
    const ahora = new Date('2026-12-09T07:59:59-05:00');

    // Ejecutamos la función que queremos comprobar.
    const resultado = canStartAppointmentToday(cita, ahora);

    // Verificamos que el resultado sea falso.
    expect(resultado).toBe(false);
});


// CP-003 | UH-051
// Verifica si una consulta supera las 24 horas de atención.
test('CP-003: detecta una consulta abierta por más de 24 horas', () => {

    // Simulamos una cita que se encuentra en curso.
    const cita = {
        Estado: {
            nombre: 'En Curso'
        },
        fecha_inicio_atencion: new Date(
            '2026-12-08T08:00:00-05:00'
        )
    };

    // Simulamos 24 horas y un segundo después.
    const ahora = new Date('2026-12-09T08:00:01-05:00');

    // Ejecutamos la función.
    const resultado = consultaSupera24Horas(cita, ahora);

    // Comprobamos que supera las 24 horas.
    expect(resultado).toBe(true);
});


// CP-004 | UH-044
// Verifica el cálculo de los indicadores del dashboard.
test('CP-004: calcula correctamente los indicadores del medico', () => {

    // Simulamos la fecha y hora actual.
    const ahora = new Date('2026-12-09T12:00:00-05:00');

    // Creamos cinco citas ficticias.
    const citas = [
        {
            id_cita: 1,
            medico_id: 1,
            paciente_id: 10,
            fecha: '2026-12-09',
            Estado: { nombre: 'Completada' },
            fecha_inicio_atencion: '2026-12-09T08:00:00-05:00',
            fecha_fin_atencion: '2026-12-09T08:20:00-05:00'
        },
        {
            id_cita: 2,
            medico_id: 1,
            paciente_id: 11,
            fecha: '2026-12-09',
            Estado: { nombre: 'Completada' },
            fecha_inicio_atencion: '2026-12-09T09:00:00-05:00',
            fecha_fin_atencion: '2026-12-09T09:30:00-05:00'
        },
        {
            id_cita: 3,
            medico_id: 1,
            paciente_id: 12,
            fecha: '2026-12-09',
            Estado: { nombre: 'Pendiente' }
        },
        {
            id_cita: 4,
            medico_id: 1,
            paciente_id: 13,
            fecha: '2026-12-09',
            Estado: { nombre: 'Cancelada' }
        },
        {
            id_cita: 5,
            medico_id: 2,
            paciente_id: 14,
            fecha: '2026-12-09',
            Estado: { nombre: 'Completada' }
        }
    ];

    // Calculamos los indicadores del medico con ID 1.
    const resultado = calculateDashboardMetrics(citas, 1, ahora);

    // Comprobamos los valores esperados.
    expect(resultado).toEqual({
        todayTotal: 3,
        todayCompleted: 2,
        todayRemaining: 1,
        progressPercent: 67,
        monthlyPatients: 2,
        weeklyAppointments: 3,
        averageMinutes: 25
    });
});