import { issueOTP, consumeOTP, invalidateOTP } from '../../services/auth/otpService.js'
import { Paciente, Cita, EstadoCita } from '../../models/index.js'
import { sendCancellationCodeEmail } from '../../services/notificaciones/emailService.js'
import { notifyPatientAppointment } from '../../services/paciente/appointmentNotifications.js'

const ESTADOS_CANCELABLES = ['Pendiente', 'Confirmada']

const obtenerCitaPaciente = async (idCita, usuarioId) => {
    if (!/^\d+$/.test(String(idCita))) return { paciente: null, cita: null }

    const paciente = await Paciente.findOne({ where: { usuario_id: usuarioId } })
    if (!paciente) return { paciente: null, cita: null }

    const cita = await Cita.findOne({
        where: { id_cita: idCita, paciente_id: paciente.id_paciente },
        include: [{ model: EstadoCita, as: 'Estado' }]
    })

    return { paciente, cita }
}

const renderCorreo = (res, cita, correo = '', error = null, status = 200) =>
    res.status(status).render('viewsPaciente/cancelAppointmentEmail', {
        tituloPagina: 'Confirmar identidad', cita, correo, error
    })

const renderCodigo = (res, cita, correo, error = null, status = 200) =>
    res.status(status).render('viewsPaciente/verifyAppointmentCancellation', {
        tituloPagina: 'Verificar código', cita, correo, error
    })

const mostrarFormularioCancelacion = async (req, res) => {
    try {
        const { cita } = await obtenerCitaPaciente(req.params.id, req.usuario.id_usuario)
        if (!cita) return res.status(404).send('No se encontró esta cita para tu cuenta.')

        if (!ESTADOS_CANCELABLES.includes(cita.Estado?.nombre)) {
            return res.status(400).send('Esta cita no se puede cancelar por su estado actual.')
        }

        return renderCorreo(res, cita)
    } catch (error) {
        console.error('Error al iniciar la cancelación de la cita:', error)
        return res.status(500).send('No fue posible iniciar la cancelación.')
    }
}

const solicitarCodigoCancelacion = async (req, res) => {
    let cita = null
    let correoIngresado = ''

    try {
        const resultado = await obtenerCitaPaciente(req.params.id, req.usuario.id_usuario)
        cita = resultado.cita
        if (!cita) return res.status(404).send('No se encontró esta cita para tu cuenta.')

        if (!ESTADOS_CANCELABLES.includes(cita.Estado?.nombre)) {
            return res.status(400).send('Esta cita no se puede cancelar por su estado actual.')
        }

        correoIngresado = String(req.body.correo || '').trim().toLowerCase()
        const correoRegistrado = String(req.usuario.correo || '').trim().toLowerCase()
        if (!correoIngresado || correoIngresado !== correoRegistrado) {
            return renderCorreo(
                res,
                cita,
                '',
                'El correo no coincide con el correo registrado en tu cuenta.',
                400
            )
        }

        const otp = await issueOTP(req.usuario.id_usuario, 'VERIFICACION', `cancelacion:${cita.id_cita}`)
        if (otp.error) return renderCorreo(res, cita, correoIngresado, otp.error, 429)
        try { await sendCancellationCodeEmail(req.usuario, otp.code, cita) }
        catch (error) { await invalidateOTP(req.usuario.id_usuario, otp.id); throw error }

        return renderCodigo(res, cita, correoIngresado)
    } catch (error) {
        console.error('Error al enviar el código de cancelación:', {
            code: error.code,
            command: error.command,
            responseCode: error.responseCode,
            message: error.message
        })

        if (!cita) return res.status(500).send('No fue posible procesar la solicitud.')

        const mensaje = 'No fue posible enviar el código. Inténtalo nuevamente más tarde.'

        return renderCorreo(res, cita, correoIngresado, mensaje, 503)
    }
}

const verificarCodigoCancelacion = async (req, res) => {
    try {
        const { cita } = await obtenerCitaPaciente(req.params.id, req.usuario.id_usuario)
        if (!cita) return res.status(404).send('No se encontró esta cita para tu cuenta.')
        const codigoIngresado = String(req.body.codigo || '').trim()
        const valido = await consumeOTP(req.usuario.id_usuario, 'VERIFICACION', `cancelacion:${cita.id_cita}`, codigoIngresado)
        if (!valido) return renderCodigo(res, cita, req.usuario.correo, 'El código no es válido o expiró. Solicita uno nuevo.', 400)

        if (!ESTADOS_CANCELABLES.includes(cita.Estado?.nombre)) {
            return res.status(400).send('Esta cita ya no se puede cancelar por su estado actual.')
        }

        const estadoCancelada = await EstadoCita.findOne({ where: { nombre: 'Cancelada' } })
        if (!estadoCancelada) return res.status(500).send("No está configurado el estado 'Cancelada'.")

        cita.estado_id = estadoCancelada.id_estado
        cita.cancelado_por = req.usuario.id_usuario
        cita.fecha_cancelacion = new Date()
        cita.motivo_cancelacion = 'Cancelación solicitada por el paciente y confirmada por correo.'
        await cita.save()

        await notifyPatientAppointment(req.usuario, cita, 'cancelacion_cita')
        return res.redirect('/paciente/dashboard')
    } catch (error) {
        console.error('Error al confirmar la cancelación de la cita:', error)
        return res.status(500).send('No fue posible confirmar la cancelación.')
    }
}

export {
    mostrarFormularioCancelacion,
    solicitarCodigoCancelacion,
    verificarCodigoCancelacion
}
