import "dotenv/config";

import app from "./app.js";
import db from "./config/db.js";

import userRoutes from "./routes/auth/userRoutes.js";
import { mostrarHomepage } from "./controllers/auth/homepage.js";
import adminRoutes from "./routes/admin/adminRoutes.js";
import medicoRoutes from "./routes/medico/medicoRoutes.js";
import pacienteRoutes from "./routes/paciente/pacienteRoutes.js";

import asociarModelos from "./models/asociaciones.js";

import whatsappRoutes from "./routes/whatsapp/whatsappRoutes.js";
import { iniciarRecordatorios } from "./services/notificaciones/recordatorios.js";
// =====================================
// ASOCIACIONES DE SEQUELIZE
// =====================================

asociarModelos();




// =====================================
// RUTAS
// =====================================

app.use(modoMantenimiento);
app.get(["/", "/homepage"], mostrarHomepage);

app.use("/auth", userRoutes);
app.use("/admin", adminRoutes);
app.use("/whatsapp", whatsappRoutes);
app.use("/medico", medicoRoutes);
app.use("/paciente", pacienteRoutes);
app.get("/error/inicio", authConLogin, redirigirInicio);
app.use(mostrarPaginaNoEncontrada);
app.use(manejarErrorServidor);

// =====================================
// SERVIDOR
// =====================================

const PORT = process.env.PORT || 3000;

try {

    // Conectar con la base de datos
    await db.authenticate();

    console.log("✅ Base de datos conectada correctamente");

    app.listen(PORT, () => {
        console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
        iniciarRecordatorios();
    });

} catch (error) {
    console.error("Error al conectar la base de datos");
    console.error(error);
}
