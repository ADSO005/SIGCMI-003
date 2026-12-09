import bcrypt from "bcrypt";
import { Op } from "sequelize";
import Medico from "../../models/Medico.js";
import Especialidad from "../../models/Especialidad.js";
import Horario from "../../models/Horario.js";
import { getPasswordPolicyError } from "../../helpers/passwordPolicy.js";

const diasSemana = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];

const obtenerFechaActualBogota = () => {
    const partes = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Bogota",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());
    const fecha = Object.fromEntries(partes.map(parte => [parte.type, parte.value]));
    return `${fecha.year}-${fecha.month}-${fecha.day}`;
};

const buscarMedicoAutenticado = usuarioId => Medico.findOne({
    where: { usuario_id: usuarioId },
    attributes: ["id_medico", "especialidad_id", "cedula_profesional", "anios_experiencia"],
    include: [{ model: Especialidad, attributes: ["nombre"] }]
});

const datosUsuario = (usuario, formulario = {}) => ({
    nombres: usuario.nombres ?? "",
    apellidos: usuario.apellidos ?? "",
    correo: usuario.correo ?? "",
    telefono: formulario.telefono ?? usuario.telefono ?? "",
    tipoDocumento: usuario.tipo_documento || "No registrado",
    numeroDocumento: usuario.numero_documento || "No registrado"
});

const renderizarPerfil = async (req, res, opciones = {}) => {
    res.set("Cache-Control", "no-store");
    const medico = await buscarMedicoAutenticado(req.usuario.id_usuario);
    if (!medico) return res.status(404).send("No se encontró el perfil del médico.");

    const hoy = obtenerFechaActualBogota();
    const horariosActuales = await Horario.findAll({
        where: {
            medico_id: medico.id_medico,
            estado: "Aprobado",
            fecha_inicio: { [Op.lte]: hoy },
            fecha_fin: { [Op.gte]: hoy }
        },
        attributes: ["dia_semana", "hora_inicio", "hora_fin", "fecha_inicio", "fecha_fin"]
    });
    const horariosPorDia = horariosActuales.sort((a, b) => {
        const ordenDia = diasSemana.indexOf(a.dia_semana) - diasSemana.indexOf(b.dia_semana);
        return ordenDia || a.hora_inicio.localeCompare(b.hora_inicio);
    }).map(horario => ({
        dia: horario.dia_semana === "Miercoles" ? "Miércoles"
            : horario.dia_semana === "Sabado" ? "Sábado" : horario.dia_semana,
        horaInicio: horario.hora_inicio.slice(0, 5),
        horaFin: horario.hora_fin.slice(0, 5),
        fechaInicio: horario.fecha_inicio,
        fechaFin: horario.fecha_fin
    }));

    return res.status(opciones.status || 200).render("viewsMedico/perfil", {
        perfilActivo: true,
        modoEdicion: Boolean(opciones.modoEdicion),
        nombreMedico: [req.usuario.nombres, req.usuario.apellidos].filter(Boolean).join(" "),
        especialidadMedico: medico.Especialidad?.nombre?.trim() || "Especialidad no registrada",
        usuarioPerfil: datosUsuario(req.usuario, opciones.formulario),
        perfilProfesional: {
            especialidad: medico.Especialidad?.nombre || "Especialidad no registrada",
            cedulaProfesional: medico.cedula_profesional || "No registrada",
            aniosExperiencia: medico.anios_experiencia ?? null,
            horarios: horariosPorDia
        },
        mensajeExito: opciones.mensajeExito || null,
        errorPerfil: opciones.errorPerfil || null,
        errorPassword: opciones.errorPassword || null
    });
};

export const mostrarPerfilMedico = async (req, res) => {
    try {
        return await renderizarPerfil(req, res);
    } catch (error) {
        console.error("Error al cargar el perfil médico:", error?.name || "Error desconocido");
        return res.status(500).send("No fue posible cargar el perfil médico.");
    }
};

export const mostrarEdicionPerfilMedico = async (req, res) => {
    try {
        return await renderizarPerfil(req, res, { modoEdicion: true });
    } catch (error) {
        console.error("Error al cargar la edición del perfil médico:", error?.name || "Error desconocido");
        return res.status(500).send("No fue posible cargar la edición del perfil médico.");
    }
};

export const guardarPerfilMedico = async (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const formulario = {
        telefono: typeof body.telefono === "string" ? body.telefono.trim() : "",
        passwordActual: typeof body.passwordActual === "string" ? body.passwordActual : ""
    };

    try {
        if (!/^\d{10}$/.test(formulario.telefono)) {
            return await renderizarPerfil(req, res, {
                status: 400, modoEdicion: true, formulario,
                errorPerfil: "El teléfono debe contener exactamente 10 dígitos numéricos."
            });
        }

        if (!formulario.passwordActual
            || !await bcrypt.compare(formulario.passwordActual, req.usuario.password)) {
            return await renderizarPerfil(req, res, {
                status: 401, modoEdicion: true, formulario,
                errorPerfil: "La contraseña actual no es correcta."
            });
        }

        await req.usuario.update({ telefono: formulario.telefono || null });

        return await renderizarPerfil(req, res, {
            modoEdicion: false,
            mensajeExito: "El teléfono se actualizó correctamente."
        });
    } catch (error) {
        console.error("Error al guardar el perfil médico:", error?.name || "Error desconocido");
        return res.status(500).send("No fue posible guardar los cambios del perfil.");
    }
};

export const cambiarContrasenaMedico = async (req, res) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const passwordActual = typeof body.passwordActual === "string" ? body.passwordActual : "";
        const passwordNueva = typeof body.passwordNueva === "string" ? body.passwordNueva : "";
        const confirmarPassword = typeof body.confirmarPassword === "string" ? body.confirmarPassword : "";
        const passwordPolicyError = getPasswordPolicyError(passwordNueva);

        let errorPassword = "";
        if (!passwordActual || !passwordNueva || !confirmarPassword) {
            errorPassword = "Completa los tres campos para cambiar la contraseña.";
        } else if (!await bcrypt.compare(passwordActual, req.usuario.password)) {
            errorPassword = "La contraseña actual no es correcta.";
        } else if (passwordNueva !== confirmarPassword) {
            errorPassword = "La contraseña nueva y su confirmación no coinciden.";
        } else if (passwordPolicyError) {
            errorPassword = passwordPolicyError;
        } else if (await bcrypt.compare(passwordNueva, req.usuario.password)) {
            errorPassword = "La contraseña nueva debe ser diferente a la actual.";
        }

        if (errorPassword) {
            return await renderizarPerfil(req, res, { status: 400, errorPassword });
        }

        const passwordHash = await bcrypt.hash(passwordNueva, await bcrypt.genSalt(10));
        await req.usuario.update({ password: passwordHash });

        return await renderizarPerfil(req, res, {
            mensajeExito: "La contraseña se actualizó correctamente."
        });
    } catch (error) {
        console.error("Error al cambiar la contraseña médica:", error?.name || "Error desconocido");
        return res.status(500).send("No fue posible actualizar la contraseña.");
    }
};
