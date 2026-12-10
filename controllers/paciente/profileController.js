import bcrypt from 'bcrypt'
import { Paciente } from '../../models/index.js'
import Usuario from '../../models/Usuario.js'
import { validarPerfil, validarUbicacion } from '../../helpers/patientProfileValidation.js'
import { getPasswordPolicyError } from '../../helpers/passwordPolicy.js'
import { issueOTP, consumeOTP, invalidateOTP } from '../../services/auth/otpService.js'
import { sendProfileEmailCode } from '../../services/notificaciones/emailService.js'
import { verificarPasswordPaciente } from '../../middleware/patientPasswordLimit.js'

export const obtenerOCrearPerfilPaciente = async (usuarioId) => {
    const [paciente] = await Paciente.findOrCreate({
        where: { usuario_id: usuarioId },
        defaults: { usuario_id: usuarioId }
    })

    return paciente
}

const obtenerDatosFormulario = (usuario, paciente, body = {}) => ({
    nombres: body.nombres ?? usuario.nombres ?? '',
    apellidos: body.apellidos ?? usuario.apellidos ?? '',
    correo: body.correo ?? usuario.correo ?? '',
    telefono: body.telefono ?? usuario.telefono ?? '',
    fechaNacimiento: paciente.fecha_nacimiento ?? '',
    tipoDocumento: usuario.tipo_documento ?? '',
    numeroDocumento: usuario.numero_documento ?? '',
    tipoSangre: body.tipoSangre ?? paciente.tipo_sangre ?? '',
    alergias: body.alergias ?? paciente.alergias ?? '',
    condicionesMedicas: body.condicionesMedicas ?? paciente.condiciones_medicas ?? '',
    direccion: body.direccion ?? paciente.direccion ?? '',
    departamento: body.departamento ?? paciente.departamento ?? '',
    ciudad: body.ciudad ?? paciente.ciudad ?? '',
    contactoEmergencia: {
        nombres: body.contactoNombres ?? paciente.contacto_emergencia_nombres ?? '',
        apellidos: body.contactoApellidos ?? paciente.contacto_emergencia_apellidos ?? '',
        telefono: body.contactoTelefono ?? paciente.contacto_emergencia_telefono ?? '',
        correo: body.contactoCorreo ?? paciente.contacto_emergencia_correo ?? ''
    }
})

const renderizarFormulario = (req, res, opciones = {}) => {
    const paciente = req.pacientePerfil
    res.render('viewsPaciente/editProfile', {
        pagina: 'Editar Perfil',
        paciente: obtenerDatosFormulario(req.usuario, paciente, opciones.formData),
        mensajeExito: opciones.mensajeExito || null,
        mensajePassword: opciones.mensajePassword || null,
        errorPassword: opciones.errorPassword || null,
        errorContrasena: opciones.errorContrasena || null,
        errores: opciones.errores || {},
        correoPendiente: opciones.correoPendiente || null,
        errorCorreo: opciones.errorCorreo || null,
        abrirModal: Boolean(opciones.abrirModal),
        abrirSeccionPassword: Boolean(opciones.abrirSeccionPassword)
    })
}

export const cambiarContrasenaPaciente = async (req, res) => {
    try {
        const paciente = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)
        req.pacientePerfil = paciente

        const renderizarErrorPassword = (status, errorPassword) => {
            res.status(status)
            return renderizarFormulario(req, res, { errorPassword, abrirSeccionPassword: true })
        }

        const passwordActual = String(req.body.passwordActual || '')
        const passwordNueva = String(req.body.passwordNueva || '')
        const confirmarPassword = String(req.body.confirmarPassword || '')

        if (!passwordActual || !passwordNueva || !confirmarPassword) {
            return renderizarErrorPassword(
                400,
                'Completa los tres campos para cambiar la contrase\u00f1a.'
            )
        }

        const verificacion = await verificarPasswordPaciente(req.usuario.id_usuario, passwordActual)
        if (verificacion === 'bloqueada')
            return renderizarErrorPassword(
                429,
                'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.'
            )
        if (verificacion !== 'correcta') {
            return renderizarErrorPassword(401, 'La contrase\u00f1a actual no es correcta.')
        }

        if (passwordNueva !== confirmarPassword) {
            return renderizarErrorPassword(
                400,
                'La nueva contrase\u00f1a y su confirmaci\u00f3n no coinciden.'
            )
        }

        const errorPolitica = getPasswordPolicyError(passwordNueva)
        if (errorPolitica) return renderizarErrorPassword(400, errorPolitica)

        if (await bcrypt.compare(passwordNueva, req.usuario.password)) {
            return renderizarErrorPassword(
                400,
                'La nueva contrase\u00f1a debe ser diferente a la actual.'
            )
        }

        const salt = await bcrypt.genSalt(10)
        const passwordHash = await bcrypt.hash(passwordNueva, salt)
        await req.usuario.update({ password: passwordHash })

        res.clearCookie('cookieLogin')
        return res.redirect('/?passwordActualizada=1')
    } catch (error) {
        console.error('Error al cambiar la contrase\u00f1a del paciente:', error)
        return res.status(500).send('No fue posible actualizar la contrase\u00f1a.')
    }
}
export const mostrarEdicionPerfil = async (req, res) => {
    try {
        const paciente = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)

        if (!paciente) return res.status(404).send('No se encontró el perfil del paciente.')

        req.pacientePerfil = paciente
        renderizarFormulario(req, res)
    } catch (error) {
        console.error('Error al cargar la edición del perfil:', error)
        res.status(500).send('Error al cargar el formulario de edición.')
    }
}

export const guardarEdicionPerfil = async (req, res) => {
    try {
        const paciente = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)

        if (!paciente) return res.status(404).send('No se encontró el perfil del paciente.')

        req.pacientePerfil = paciente
        const { datos, errores } = validarPerfil(req.body)
        if (Object.keys(errores).length) {
            res.status(400)
            return renderizarFormulario(req, res, { errores, formData: req.body })
        }
        const cambioUbicacion =
            datos.departamento !== (paciente.departamento || '') ||
            datos.ciudad !== (paciente.ciudad || '')
        if (cambioUbicacion && datos.departamento && datos.ciudad) {
            try {
                if (!(await validarUbicacion(datos.departamento, datos.ciudad)))
                    errores.ciudad = 'La ciudad no corresponde al departamento indicado.'
            } catch {
                errores.ciudad =
                    'El servicio de ubicaciones no está disponible. Inténtalo más tarde o conserva la ubicación anterior para guardar los demás cambios.'
            }
            if (Object.keys(errores).length) {
                res.status(400)
                return renderizarFormulario(req, res, { errores, formData: req.body })
            }
        }
        const passwordConfirmacion = req.body.passwordConfirmacion || ''
        const verificacion = await verificarPasswordPaciente(
            req.usuario.id_usuario,
            passwordConfirmacion
        )
        if (verificacion === 'bloqueada') {
            res.status(429)
            return renderizarFormulario(req, res, {
                formData: req.body,
                errorContrasena: 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.',
                abrirModal: true
            })
        }
        if (verificacion !== 'correcta') {
            return res.status(401).render('viewsPaciente/editProfile', {
                pagina: 'Editar Perfil',
                paciente: obtenerDatosFormulario(req.usuario, paciente, req.body),
                mensajeExito: null,
                errorContrasena: 'La contraseña es incorrecta. Inténtalo nuevamente.',
                abrirModal: true
            })
        }

        const usuarioActualizado = {
            nombres: String(req.body.nombres || '').trim(),
            apellidos: String(req.body.apellidos || '').trim(),
            correo: req.usuario.correo,
            telefono: String(req.body.telefono || '').trim() || null
        }

        if (
            !usuarioActualizado.nombres ||
            !usuarioActualizado.apellidos ||
            !usuarioActualizado.correo
        ) {
            return res.status(400).render('viewsPaciente/editProfile', {
                pagina: 'Editar Perfil',
                paciente: obtenerDatosFormulario(req.usuario, paciente, req.body),
                mensajeExito: null,
                errorContrasena: 'Completa nombres, apellidos y correo para guardar los cambios.',
                abrirModal: true
            })
        }

        let correoPendiente = null
        if (datos.correo.toLowerCase() !== req.usuario.correo.toLowerCase()) {
            if (await Usuario.findOne({ where: { correo: datos.correo } })) {
                res.status(409)
                return renderizarFormulario(req, res, {
                    formData: req.body,
                    errores: { correo: 'Ese correo ya está registrado en otra cuenta.' }
                })
            }
            const otp = await issueOTP(
                req.usuario.id_usuario,
                'VERIFICACION',
                `cambio-correo:${datos.correo.toLowerCase()}`
            )
            if (otp.error) {
                res.status(429)
                return renderizarFormulario(req, res, {
                    formData: req.body,
                    errores: { correo: otp.error }
                })
            }
            try {
                await sendProfileEmailCode(datos.correo, otp.code)
            } catch (error) {
                await invalidateOTP(req.usuario.id_usuario, otp.id)
                console.error('No se pudo enviar el código de correo:', error.message)
                res.status(503)
                return renderizarFormulario(req, res, {
                    formData: req.body,
                    errores: { correo: 'No se pudo enviar el código. Inténtalo nuevamente.' }
                })
            }
            correoPendiente = datos.correo.toLowerCase()
        }
        await req.usuario.sequelize.transaction(async (transaction) => {
            await req.usuario.update(usuarioActualizado, { transaction })
            await paciente.update(
                {
                    tipo_sangre: datos.tipoSangre || null,
                    alergias: String(req.body.alergias || '').trim() || null,
                    condiciones_medicas: String(req.body.condicionesMedicas || '').trim() || null,
                    direccion: String(req.body.direccion || '').trim() || null,
                    departamento: String(req.body.departamento || '').trim() || null,
                    ciudad: String(req.body.ciudad || '').trim() || null,
                    contacto_emergencia_nombres:
                        String(req.body.contactoNombres || '').trim() || null,
                    contacto_emergencia_apellidos:
                        String(req.body.contactoApellidos || '').trim() || null,
                    contacto_emergencia_telefono:
                        String(req.body.contactoTelefono || '').trim() || null,
                    contacto_emergencia_correo: String(req.body.contactoCorreo || '').trim() || null
                },
                { transaction }
            )
        })

        const pacienteActualizado = await Paciente.findOne({
            where: { usuario_id: req.usuario.id_usuario }
        })
        req.pacientePerfil = pacienteActualizado
        Object.assign(req.usuario, usuarioActualizado)
        return renderizarFormulario(req, res, {
            mensajeExito: correoPendiente
                ? 'Los demás datos se guardaron. Confirma el código enviado a tu nuevo correo.'
                : 'La edición de tus datos se realizó correctamente.',
            correoPendiente
        })
    } catch (error) {
        console.error('Error al guardar la edición del perfil:', error)
        if (error.name === 'SequelizeUniqueConstraintError') {
            const paciente = await Paciente.findOne({
                where: { usuario_id: req.usuario.id_usuario }
            })
            return res.status(409).render('viewsPaciente/editProfile', {
                pagina: 'Editar Perfil',
                paciente: obtenerDatosFormulario(req.usuario, paciente, req.body),
                mensajeExito: null,
                errorContrasena: 'Ese correo ya está registrado en otra cuenta.',
                abrirModal: true
            })
        }
        res.status(500).send('No fue posible guardar los cambios del perfil.')
    }
}

export const confirmarCorreoPaciente = async (req, res) => {
    try {
        req.pacientePerfil = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)
        const correo =
            typeof req.body.correoPendiente === 'string'
                ? req.body.correoPendiente.trim().toLowerCase()
                : ''
        const codigo = typeof req.body.codigo === 'string' ? req.body.codigo.trim() : ''
        if (!/^\d{6}$/.test(codigo) || !correo || correo.length > 150) {
            res.status(400)
            return renderizarFormulario(req, res, {
                correoPendiente: correo,
                errorCorreo: 'Ingresa el código de 6 dígitos.'
            })
        }
        const correcto = await consumeOTP(
            req.usuario.id_usuario,
            'VERIFICACION',
            `cambio-correo:${correo}`,
            codigo,
            async (usuario, transaction) => {
                await usuario.update({ correo }, { transaction })
            }
        )
        if (!correcto) {
            res.status(400)
            return renderizarFormulario(req, res, {
                correoPendiente: correo,
                errorCorreo: 'Código incorrecto o vencido. Solicita uno nuevo editando el correo.'
            })
        }
        req.usuario.correo = correo
        return renderizarFormulario(req, res, {
            mensajeExito: 'Tu nuevo correo fue confirmado y actualizado.'
        })
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            res.status(409)
            return renderizarFormulario(req, res, {
                errores: { correo: 'Ese correo ya está registrado en otra cuenta.' }
            })
        }
        console.error('No se pudo confirmar el correo:', error.message)
        return res.status(500).send('No fue posible confirmar el correo.')
    }
}
