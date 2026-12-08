import { ESTADOS_CITA_ACTIVA } from '../services/estadosCita.js'

export function obtenerFechaActualBogota(ahora = new Date()) {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(ahora)
    const fecha = Object.fromEntries(partes.map(({ type, value }) => [type, value]))
    return `${fecha.year}-${fecha.month}-${fecha.day}`
}

// Es una etiqueta de presentación: no altera el estado clínico guardado.
export function obtenerEstadoCitaPaciente(fecha, estado, fechaActual) {
    if (fecha < fechaActual && ESTADOS_CITA_ACTIVA.includes(estado)) {
        return 'Cita no completada'
    }
    return estado || 'Estado no disponible'
}
