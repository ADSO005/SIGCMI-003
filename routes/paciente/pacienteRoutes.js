import express from "express";
import auth from '../../middleware/auth.js'
import role from '../../middleware/role.js'

import {
    obtenerHistorialDiagnosticos,
    listarConfiguracionNotificaciones,
    actualizarConfiguracionNotificaciones
} from "../../controllers/paciente/controller.js";
import { Usuario, Cita, Medico, Especialidad, EstadoCita } from '../../models/index.js'
import { mostrarFormularioCancelacion, solicitarCodigoCancelacion, verificarCodigoCancelacion } from '../../controllers/paciente/cancelAppointment.js'
import { solicitarCodigoCitaPaciente, verificarCodigoCitaPaciente, cancelarCodigoCitaPaciente, listarHorasDisponiblesCitaPaciente, listarDiasDisponiblesCitaPaciente } from '../../controllers/paciente/appointmentIdentityController.js'
import { mostrarEdicionPerfil, guardarEdicionPerfil, cambiarContrasenaPaciente, confirmarCorreoPaciente, obtenerOCrearPerfilPaciente } from '../../controllers/paciente/profileController.js'
import { patientCsrf } from '../../middleware/patientCsrf.js'
import { obtenerFechaActualBogota, obtenerEstadoCitaPaciente } from '../../helpers/patientAppointmentStatus.js'


const router = express.Router()
// ======================================================
// VISTA: PERFIL DEL PACIENTE (GET /paciente/perfil)
// ======================================================
router.get('/perfil', auth, role(3), async (req, res) => {
    try {
        const pacienteDB = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)

        if (!pacienteDB) {
            return res.status(404).send('No se encontró el perfil del paciente.')
        }

        const pacienteVista = {
            id: pacienteDB.id_paciente,
            nombres: req.usuario.nombres,
            apellidos: req.usuario.apellidos,
            nombre: `${req.usuario.nombres} ${req.usuario.apellidos}`,
            correo: req.usuario.correo,
            telefono: req.usuario.telefono,
            fechaNacimiento: pacienteDB.fecha_nacimiento,
            tipoDocumento: req.usuario.tipo_documento,
            numeroDocumento: req.usuario.numero_documento,
            tipoSangre: pacienteDB.tipo_sangre,
            alergias: pacienteDB.alergias,
            condicionesMedicas: pacienteDB.condiciones_medicas,
            direccion: pacienteDB.direccion,
            departamento: pacienteDB.departamento,
            ciudad: pacienteDB.ciudad,
            contactoEmergencia: {
                nombres: pacienteDB.contacto_emergencia_nombres,
                apellidos: pacienteDB.contacto_emergencia_apellidos,
                telefono: pacienteDB.contacto_emergencia_telefono,
                correo: pacienteDB.contacto_emergencia_correo
            }
        }
        res.render('viewsPaciente/profile', {
            tituloPagina: 'Mi Perfil',
            fechaActual: new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date()),
            paciente: pacienteVista
        })
    } catch (error) {
        console.error('Error al renderizar la vista de perfil:', error)
        res.status(500).send('Error al cargar la vista del perfil.')
    }
})

// ======================================================
// VISTA: EDITAR PERFIL (GET /paciente/perfil/editar)
// ======================================================
router.get('/perfil/editar', auth, role(3), patientCsrf, mostrarEdicionPerfil)
router.post('/perfil/editar', auth, role(3), patientCsrf, guardarEdicionPerfil)
router.post('/perfil/cambiar-password', auth, role(3), patientCsrf, cambiarContrasenaPaciente)
router.post('/perfil/confirmar-correo', auth, role(3), patientCsrf, confirmarCorreoPaciente)

/* PORTAL DEL PACIENTE: GET /paciente/dashboard */
router.get('/dashboard', auth, role(3), async (req, res) => {
    try {
        const paciente = await obtenerOCrearPerfilPaciente(req.usuario.id_usuario)

        if (!paciente) {
            return res.status(404).send('No se encontró el perfil del paciente.')
        }

        const citasDB = await Cita.findAll({
            where: { paciente_id: paciente.id_paciente },
            // El panel solo necesita los datos básicos de la cita.
            attributes: ['id_cita', 'paciente_id', 'medico_id', 'estado_id', 'fecha', 'hora'],
            include: [
                {
                    model: Medico,
                    include: [
                        { model: Usuario, attributes: ['nombres', 'apellidos'] },
                        { model: Especialidad, attributes: ['nombre'] }
                    ]
                },
                { model: EstadoCita, as: 'Estado', attributes: ['nombre'] }
            ],
            order: [['fecha', 'ASC'], ['hora', 'ASC']]
        })

        const formatearFecha = (fecha) => new Intl.DateTimeFormat('es-CO', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }).format(new Date(`${fecha}T12:00:00`))

        const fechaActualBogota = obtenerFechaActualBogota()
        const citas = citasDB.map((cita) => ({
            id: cita.id_cita,
            medicoId: cita.medico_id,
            especialidadId: cita.Medico?.especialidad_id,
            fecha: formatearFecha(cita.fecha),
            hora: String(cita.hora).slice(0, 5),
            consultorio: cita.Medico?.Especialidad?.nombre || 'Consulta médica',
            doctor: cita.Medico?.Usuario
                ? `Dr. ${cita.Medico.Usuario.nombres} ${cita.Medico.Usuario.apellidos}`
                : 'Médico asignado',
            estado: obtenerEstadoCitaPaciente(cita.fecha, cita.Estado?.nombre, fechaActualBogota)
        }))

        const proximaCita = citasDB.find((cita) =>
            cita.fecha >= fechaActualBogota && ['Pendiente', 'Confirmada'].includes(cita.Estado?.nombre)
        )
        const proximaCitaVista = proximaCita ? {
            fecha: formatearFecha(proximaCita.fecha),
            hora: String(proximaCita.hora).slice(0, 5),
            doctor: proximaCita.Medico?.Usuario
                ? `Dr. ${proximaCita.Medico.Usuario.nombres} ${proximaCita.Medico.Usuario.apellidos}`
                : 'Médico asignado',
            consultorio: proximaCita.Medico?.Especialidad?.nombre || 'Consulta médica'
        } : null

        const [especialidadesDB, medicosDB] = await Promise.all([
            Especialidad.findAll({ order: [['nombre', 'ASC']] }),
            Medico.findAll({
                include: [
                    { model: Usuario, attributes: ['nombres', 'apellidos'] },
                    { model: Especialidad, attributes: ['id_especialidad', 'nombre'] }
                ],
                order: [[Usuario, 'nombres', 'ASC']]
            })
        ])

        res.render('viewsPaciente/dashboard', {
            tituloPagina: 'Portal del Paciente',
            fechaActual: new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date()),
            paciente: {
                nombre: `${req.usuario.nombres} ${req.usuario.apellidos}`,
                rol: 'Paciente'
            },
            activeSection: 'citas',
            citas,
            proximaCita: proximaCitaVista,
            especialidades: especialidadesDB.map((especialidad) => ({
                id: especialidad.id_especialidad,
                nombre: especialidad.nombre
            })),
            medicos: medicosDB.map((medico) => ({
                id: medico.id_medico,
                especialidadId: medico.especialidad_id,
                nombre: medico.Usuario
                    ? `Dr. ${medico.Usuario.nombres} ${medico.Usuario.apellidos}`
                    : 'Médico'
            }))
        })
    } catch (error) {
        console.error('Error al cargar el dashboard del paciente:', error)
        res.status(500).send('Error al cargar el dashboard del paciente.')
    }
})

// ======================================================
// HISTORIAL DE DIAGNÓSTICOS DEL PACIENTE
// ======================================================

router.get(
    "/historial-diagnosticos",
    auth,
    role(3),
    obtenerHistorialDiagnosticos
);

router.get('/notificaciones', auth, role(3), patientCsrf, listarConfiguracionNotificaciones);
router.post('/notificacion', auth, role(3), patientCsrf, actualizarConfiguracionNotificaciones);
router.post('/citas/codigo/solicitar', auth, role(3), solicitarCodigoCitaPaciente);
router.post('/citas/codigo/verificar', auth, role(3), verificarCodigoCitaPaciente);
router.post('/citas/codigo/cancelar', auth, role(3), cancelarCodigoCitaPaciente);
router.get('/citas/horarios-disponibles', auth, role(3), listarHorasDisponiblesCitaPaciente);
router.get('/citas/dias-disponibles', auth, role(3), listarDiasDisponiblesCitaPaciente);

// Verificación de identidad antes de cancelar una cita.
router.get('/citas/:id/cancelar', auth, role(3), mostrarFormularioCancelacion)
router.post('/citas/:id/cancelar', auth, role(3), solicitarCodigoCancelacion)
router.post('/citas/:id/cancelar/verificar', auth, role(3), verificarCodigoCancelacion)
export default router
