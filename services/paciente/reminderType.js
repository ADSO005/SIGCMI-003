const MINUTO = 60_000;

export function appointmentReminderKey(fecha, hora) {
    const fechaNormalizada = String(fecha).slice(0, 10);
    const horaNormalizada = String(hora).slice(0, 5).replace(':', '');
    return `${fechaNormalizada}-${horaNormalizada}`;
}

export function reminderType(fecha, hora, ahora = new Date()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha)) || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(String(hora))) return null;
    const instante = Date.parse(`${fecha}T${String(hora).slice(0, 5)}:00-05:00`);
    const restante = instante - ahora.getTime();
    if (restante <= 0 || restante > 24 * 60 * MINUTO) return null;
    return restante <= 60 * MINUTO ? 'recordatorio_1h' : 'recordatorio_24h';
}
