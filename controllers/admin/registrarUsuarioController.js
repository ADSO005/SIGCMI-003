import { capitalizarNombre, normalizarCorreo } from "../../utils/formatoTexto.js";
import db from "../../config/db.js";
import bcrypt from "bcrypt";
import { createHash } from "node:crypto";
import { Usuario, Paciente, Medico, Especialidad, Cita, Token } from "../../models/index.js";
import generateToken from "../../helpers/generateToken.js";
import { sendConfirmationEmail } from "../../services/notificaciones/emailService.js";


export const ROLES = {
    ADMIN: 1,
    MEDICO: 2,
    PACIENTE: 3
};

const NOMBRES_ROL = {
    [ROLES.ADMIN]: "Administrador",
    [ROLES.MEDICO]: "Médico",
    [ROLES.PACIENTE]: "Paciente"
};

const texto = (valor) => typeof valor === "string" ? valor.trim() : "";

// Fija el rol de la solicitud. Lo usan las rutas heredadas de /pacientes/nuevo.
export const fijarRol = (rol) => (req, res, next) => {
    req.rolFijo = rol;
    next();
};


const renderFormularioRegistro = async (req, res, valores, { error = null, status = 200 } = {}) => {
    const especialidades = await Especialidad.findAll({
        attributes: ["id_especialidad", "nombre"],
        order: [["nombre", "ASC"]]
    });

    return res.status(status).render("viewsAdmin/usuarios/registrar", {
        titulo: "Registrar Usuario",
        usuarios: req.usuario,
        especialidades,
        rolFijo: req.rolFijo ?? null,
        modoEdicion: false,
        accion: req.originalUrl.split("?")[0],
        volver: "usuarios",
        valores,
        error
    });
};

export const mostrarFormularioUsuario = async (req, res) => {
    try {
        const especialidades = await Especialidad.findAll({
            attributes: ["id_especialidad", "nombre"],
            order: [["nombre", "ASC"]]
        });

        return res.render("viewsAdmin/usuarios/registrar", {
            titulo: "Registrar Usuario",
            usuarios: req.usuario,
            especialidades,
            rolFijo: req.rolFijo ?? null,
            modoEdicion: false,
            accion: "/admin/usuarios/nuevo",
            volver: "usuarios",
            valores: {},
            error: null
        });
    } catch (error) {
        console.error("Error al mostrar el formulario de usuario:", error);
        return res.status(500).send("Error interno al cargar el formulario.");
    }
};


export const registrarUsuario = async (req, res) => {

    const body = req.body;

    const rol = req.rolFijo ?? Number(body.rol_id);

    const nombres = capitalizarNombre(body.nombres);
    const apellidos = capitalizarNombre(body.apellidos);
    const tipoDocumento = texto(body.tipo_documento);
    const numeroDocumento = texto(body.numero_documento);
    const correo = normalizarCorreo(body.correo);
    const telefono = texto(body.telefono);

    const fallar = (mensaje, status = 400) =>
        renderFormularioRegistro(req, res, { ...body, password: "", confirmPassword: "" }, { error: mensaje, status });

    try {

        if (!Object.values(ROLES).includes(rol)) {
            return fallar("Selecciona un rol válido.");
        }

        if (!nombres || !apellidos || !tipoDocumento || !numeroDocumento || !correo) {
            return fallar("Todos los campos obligatorios deben estar completos.");
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            return fallar("El correo electrónico no es válido.");
        }

        if (!/^[0-9A-Za-z-]+$/.test(numeroDocumento)) {
            return fallar("El número de documento contiene caracteres no permitidos.");
        }

        let datosMedico = null;

        if (rol === ROLES.MEDICO) {
            const especialidadId = Number(body.especialidad_id);
            const cedula = texto(body.cedula_profesional);
            const aniosExperiencia = body.anios_experiencia === "" || body.anios_experiencia === undefined
                ? null
                : Number(body.anios_experiencia);

            if (!Number.isInteger(especialidadId) || especialidadId <= 0) {
                return fallar("Selecciona una especialidad.");
            }

            if (!cedula) {
                return fallar("La tarjeta o cédula profesional es obligatoria.");
            }

            if (aniosExperiencia !== null && (!Number.isInteger(aniosExperiencia) || aniosExperiencia < 0 || aniosExperiencia > 60)) {
                return fallar("Los años de experiencia deben ser un número entre 0 y 60.");
            }

            const especialidad = await Especialidad.findByPk(especialidadId);
            if (!especialidad) {
                return fallar("La especialidad seleccionada no existe.");
            }

            if (await Medico.findOne({ where: { cedula_profesional: cedula } })) {
                return fallar("Ya existe un médico registrado con esa cédula profesional.", 409);
            }

            datosMedico = {
                especialidad_id: especialidadId,
                cedula_profesional: cedula,
                anios_experiencia: aniosExperiencia
            };
        }

        if (await Usuario.findOne({ where: { correo } })) {
            return fallar("Ya existe un usuario registrado con ese correo.", 409);
        }

        if (await Usuario.findOne({ where: { numero_documento: numeroDocumento } })) {
            return fallar("Ya existe un usuario registrado con ese número de documento.", 409);
        }

        const passwordHash = await bcrypt.hash(generateToken(), 10);
        const token = generateToken();
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const transaction = await db.transaction();

        try {
            const usuario = await Usuario.create(
                {
                    rol_id: rol,
                    nombres,
                    apellidos,
                    correo,
                    telefono: telefono || null,
                    tipo_documento: tipoDocumento,
                    numero_documento: numeroDocumento,
                    password: passwordHash,
                    confirmado: false,
                    estado: true
                },
                { transaction }
            );

            if (rol === ROLES.PACIENTE) {
                await Paciente.create(
                    {
                        usuario_id: usuario.id_usuario,
                        fecha_nacimiento: body.fecha_nacimiento || null,
                        tipo_sangre: body.tipo_sangre || null,
                        alergias: texto(body.alergias) || null,
                        condiciones_medicas: texto(body.condiciones_medicas) || null,
                        direccion: texto(body.direccion) || null,
                        departamento: texto(body.departamento) || null,
                        ciudad: texto(body.ciudad) || null
                    },
                    { transaction }
                );
            }

            if (rol === ROLES.MEDICO) {
                await Medico.create(
                    {
                        usuario_id: usuario.id_usuario,
                        ...datosMedico
                    },
                    { transaction }
                );
            }

            await Token.create({
                usuario_id: usuario.id_usuario,
                token: tokenHash,
                tipo: 'CONFIRMAR_CUENTA_ADMIN',
                fecha_expiracion: new Date(Date.now() + 15 * 60 * 1000),
                usado: false,
            }, { transaction });
            await sendConfirmationEmail({ nombres, apellidos, correo, token }, { adminCreated: true });
            await transaction.commit();

        } catch (error) {
            await transaction.rollback();
            throw error;
        }

        return res.send(paginaExito(rol));

    } catch (error) {
        console.error("Error al registrar usuario:", error);
        return fallar("Error interno al registrar el usuario.", 500);
    }
};

export const reenviarConfirmacion = async (req, res) => {
    if (!/^[1-9]\d*$/.test(req.params.id)) return res.status(400).send('Usuario no válido.');
    try {
        const result = await db.transaction(async transaction => {
            const user = await Usuario.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!user || user.confirmado || !user.estado) return 'not-eligible';
            const previous = await Token.findOne({ where: { usuario_id: user.id_usuario, tipo: 'CONFIRMAR_CUENTA_ADMIN' }, order: [['id_token', 'DESC']], transaction });
            if (!previous) return 'not-eligible';
            if (Date.now() - new Date(previous.fecha_creacion).getTime() < 60000) return 'rate-limit';
            await Token.update({ usado: true }, { where: { usuario_id: user.id_usuario, tipo: 'CONFIRMAR_CUENTA_ADMIN', usado: false }, transaction });
            const token = generateToken();
            await Token.create({ usuario_id: user.id_usuario, token: createHash('sha256').update(token).digest('hex'), tipo: 'CONFIRMAR_CUENTA_ADMIN', fecha_expiracion: new Date(Date.now() + 15 * 60 * 1000), usado: false }, { transaction });
            await sendConfirmationEmail({ nombres: user.nombres, apellidos: user.apellidos, correo: user.correo, token }, { adminCreated: true });
            return 'sent';
        });
        if (result === 'rate-limit') return res.status(429).send('Espera un minuto antes de reenviar el enlace.');
        if (result !== 'sent') return res.status(404).send('La cuenta no permite reenviar este enlace.');
        return res.redirect('/admin/usuarios?confirmacion=reenviada');
    } catch (error) {
        console.error('No se pudo reenviar el enlace de confirmación:', error.message);
        return res.status(503).send('No fue posible reenviar el enlace. Inténtalo de nuevo.');
    }
};


const esPasswordSegura = (password) =>
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password);


const TIPOS_DOCUMENTO = ["CC", "TI", "CE", "PP"];

const valoresDesdeRegistro = (usuario, paciente, medico) => ({
    nombres: usuario.nombres,
    apellidos: usuario.apellidos,
    tipo_documento: usuario.tipo_documento,
    numero_documento: usuario.numero_documento,
    correo: usuario.correo,
    telefono: usuario.telefono || "",
    rol_id: String(usuario.rol_id),
    fecha_nacimiento: paciente?.fecha_nacimiento || "",
    tipo_sangre: paciente?.tipo_sangre || "",
    departamento: paciente?.departamento || "",
    ciudad: paciente?.ciudad || "",
    direccion: paciente?.direccion || "",
    alergias: paciente?.alergias || "",
    condiciones_medicas: paciente?.condiciones_medicas || "",
    especialidad_id: medico ? String(medico.especialidad_id) : "",
    cedula_profesional: medico?.cedula_profesional || "",
    anios_experiencia: medico?.anios_experiencia ?? ""
});

const destinoVolver = (valor) =>
    ["usuarios", "pacientes", "medicos"].includes(valor) ? valor : "usuarios";

const renderFormularioEdicion = async (req, res, id, valores, { error = null, status = 200, volver = "usuarios" } = {}) => {
    const especialidades = await Especialidad.findAll({
        attributes: ["id_especialidad", "nombre"],
        order: [["nombre", "ASC"]]
    });

    return res.status(status).render("viewsAdmin/usuarios/registrar", {
        titulo: "Editar Usuario",
        usuarios: req.usuario,
        especialidades,
        rolFijo: null,
        modoEdicion: true,
        accion: `/admin/usuarios/${id}/editar`,
        volver,
        valores,
        error
    });
};

const guardarPerfil = async (Modelo, usuarioId, datos, transaction) => {
    const existente = await Modelo.findOne({
        where: { usuario_id: usuarioId },
        transaction
    });

    if (existente) {
        return existente.update(datos, { transaction });
    }

    return Modelo.create({ usuario_id: usuarioId, ...datos }, { transaction });
};

export const mostrarFormularioEditarUsuario = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(String(id))) {
            return res.status(400).send("El ID del usuario no es válido.");
        }

        const usuario = await Usuario.findByPk(id);

        if (!usuario) {
            return res.status(404).send("Usuario no encontrado.");
        }

        const paciente = await Paciente.findOne({ where: { usuario_id: usuario.id_usuario } });
        const medico = await Medico.findOne({ where: { usuario_id: usuario.id_usuario } });

        return await renderFormularioEdicion(
            req,
            res,
            usuario.id_usuario,
            valoresDesdeRegistro(usuario, paciente, medico),
            { volver: destinoVolver(req.query.volver) }
        );
    } catch (error) {
        console.error("Error al mostrar el formulario de edición:", error);
        return res.status(500).send("Error interno al cargar el formulario de edición.");
    }
};

export const actualizarUsuarioCompleto = async (req, res) => {
    const { id } = req.params;
    const body = req.body;

    if (!/^\d+$/.test(String(id))) {
        return res.status(400).send("El ID del usuario no es válido.");
    }

    const volver = destinoVolver(body.volver);

    const fallar = (mensaje, status = 400) =>
        renderFormularioEdicion(req, res, id, { ...body }, { error: mensaje, status, volver });

    try {
        const usuario = await Usuario.findByPk(id);

        if (!usuario) {
            return res.status(404).send("Usuario no encontrado.");
        }

        const rol = Number(body.rol_id);
        const nombres = capitalizarNombre(body.nombres);
        const apellidos = capitalizarNombre(body.apellidos);
        const tipoDocumento = texto(body.tipo_documento);
        const numeroDocumento = texto(body.numero_documento);
        const correo = normalizarCorreo(body.correo);
        const telefono = texto(body.telefono);
        const password = typeof body.password === "string" ? body.password : "";
        const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";
        const cambiarPassword = password !== "" || confirmPassword !== "";

        if (!Object.values(ROLES).includes(rol)) {
            return fallar("Selecciona un rol válido.");
        }

        if (!nombres || !apellidos || !tipoDocumento || !numeroDocumento || !correo) {
            return fallar("Todos los campos obligatorios deben estar completos.");
        }

        if (!TIPOS_DOCUMENTO.includes(tipoDocumento)) {
            return fallar("El tipo de documento seleccionado no es válido.");
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            return fallar("El correo electrónico no es válido.");
        }

        if (!/^[0-9A-Za-z-]+$/.test(numeroDocumento)) {
            return fallar("El número de documento contiene caracteres no permitidos.");
        }

        if (cambiarPassword) {
            if (password !== confirmPassword) {
                return fallar("Las contraseñas no coinciden.");
            }

            if (!esPasswordSegura(password)) {
                return fallar("La contraseña debe tener mínimo 8 caracteres, una mayúscula, una minúscula, un número y un carácter especial.");
            }
        }

        let datosMedico = null;

        if (rol === ROLES.MEDICO) {
            const especialidadId = Number(body.especialidad_id);
            const cedula = texto(body.cedula_profesional);
            const aniosExperiencia = body.anios_experiencia === "" || body.anios_experiencia === undefined
                ? null
                : Number(body.anios_experiencia);

            if (!Number.isInteger(especialidadId) || especialidadId <= 0) {
                return fallar("Selecciona una especialidad.");
            }

            if (!cedula) {
                return fallar("La tarjeta o cédula profesional es obligatoria.");
            }

            if (aniosExperiencia !== null && (!Number.isInteger(aniosExperiencia) || aniosExperiencia < 0 || aniosExperiencia > 60)) {
                return fallar("Los años de experiencia deben ser un número entre 0 y 60.");
            }

            if (!(await Especialidad.findByPk(especialidadId))) {
                return fallar("La especialidad seleccionada no existe.");
            }

            const medicoConCedula = await Medico.findOne({ where: { cedula_profesional: cedula } });

            if (medicoConCedula && medicoConCedula.usuario_id !== usuario.id_usuario) {
                return fallar("Ya existe un médico registrado con esa cédula profesional.", 409);
            }

            datosMedico = {
                especialidad_id: especialidadId,
                cedula_profesional: cedula,
                anios_experiencia: aniosExperiencia
            };
        }

        const correoExiste = await Usuario.findOne({ where: { correo } });

        if (correoExiste && correoExiste.id_usuario !== usuario.id_usuario) {
            return fallar("Ya existe un usuario registrado con ese correo.", 409);
        }

        const documentoExiste = await Usuario.findOne({ where: { numero_documento: numeroDocumento } });

        if (documentoExiste && documentoExiste.id_usuario !== usuario.id_usuario) {
            return fallar("Ya existe un usuario registrado con ese número de documento.", 409);
        }

        // 4b. Un perfil con citas no se elimina: la BD borraría sus citas en cascada
        const pacienteActual = await Paciente.findOne({ where: { usuario_id: usuario.id_usuario } });

        if (pacienteActual && rol !== ROLES.PACIENTE) {
            const citas = await Cita.count({ where: { paciente_id: pacienteActual.id_paciente } });

            if (citas > 0) {
                return fallar(`No se puede cambiar el rol: el paciente tiene ${citas} cita(s) en su historial y se perderían al eliminar su perfil.`, 409);
            }
        }

        const medicoActual = await Medico.findOne({ where: { usuario_id: usuario.id_usuario } });

        if (medicoActual && rol !== ROLES.MEDICO) {
            const citas = await Cita.count({ where: { medico_id: medicoActual.id_medico } });

            if (citas > 0) {
                return fallar(`No se puede cambiar el rol: el médico tiene ${citas} cita(s) en su historial y se perderían al eliminar su perfil.`, 409);
            }
        }

        const campos = {
            rol_id: rol,
            nombres,
            apellidos,
            correo,
            telefono: telefono || null,
            tipo_documento: tipoDocumento,
            numero_documento: numeroDocumento
        };

        if (cambiarPassword) {
            campos.password = await bcrypt.hash(password, 10);
        }

        const transaction = await db.transaction();

        try {
            await usuario.update(campos, { transaction });

            // Quitar los perfiles que ya no corresponden al nuevo rol (sin citas, verificado arriba)
            if (rol !== ROLES.PACIENTE) {
                await Paciente.destroy({ where: { usuario_id: usuario.id_usuario }, transaction });
            }

            if (rol !== ROLES.MEDICO) {
                await Medico.destroy({ where: { usuario_id: usuario.id_usuario }, transaction });
            }

            if (rol === ROLES.PACIENTE) {
                await guardarPerfil(Paciente, usuario.id_usuario, {
                    fecha_nacimiento: body.fecha_nacimiento || null,
                    tipo_sangre: body.tipo_sangre || null,
                    alergias: texto(body.alergias) || null,
                    condiciones_medicas: texto(body.condiciones_medicas) || null,
                    direccion: texto(body.direccion) || null,
                    departamento: texto(body.departamento) || null,
                    ciudad: texto(body.ciudad) || null
                }, transaction);
            }

            if (rol === ROLES.MEDICO) {
                await guardarPerfil(Medico, usuario.id_usuario, datosMedico, transaction);
            }

            await transaction.commit();

        } catch (error) {
            await transaction.rollback();
            throw error;
        }

        return res.redirect(`/admin/${volver}`);

    } catch (error) {
        console.error("Error al actualizar usuario:", error);
        return res.status(500).send("Error interno al actualizar el usuario.");
    }
};


const paginaExito = (rol) => `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SIGCMI - Registro exitoso</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css">
</head>
<body class="bg-slate-100 min-h-screen flex items-center justify-center">
    <div class="w-full max-w-lg px-6">
        <div class="bg-white rounded-3xl shadow-xl p-8 text-center">
            <div class="mx-auto mb-6 w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
                <div class="w-14 h-14 rounded-full bg-emerald-500 flex items-center justify-center">
                    <i class="fa-solid fa-check text-white text-2xl"></i>
                </div>
            </div>
            <h1 class="text-3xl font-bold text-slate-800 mb-3">¡${NOMBRES_ROL[rol]} registrado!</h1>
            <p class="text-slate-500 text-lg mb-8">
                Se envió un enlace de confirmación al correo del usuario para que establezca su contraseña y active su cuenta.
            </p>
            <div class="flex flex-col sm:flex-row gap-3">
                <a href="/admin/dashboard" class="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-5 rounded-xl transition">
                    <i class="fa-solid fa-house mr-2"></i>Ir al dashboard
                </a>
                <a href="/admin/usuarios" class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-5 rounded-xl transition">
                    <i class="fa-solid fa-users mr-2"></i>Ver usuarios
                </a>
            </div>
        </div>
        <p class="text-center text-slate-400 text-sm mt-6">SIGCMI · Sistema Integral de Gestión de Citas Médicas</p>
    </div>
</body>
</html>
`;
