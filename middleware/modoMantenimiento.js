import { esSolicitudApi } from "../controllers/errors/notFoundController.js";

export default function modoMantenimiento(req, res, next) {
    if (process.env.MODO_MANTENIMIENTO?.toLowerCase() !== "true") {
        return next();
    }

    // La portada sigue disponible para que el botón de regreso sea útil durante el mantenimiento.
    if (req.path === "/" || req.path === "/homepage") {
        return next();
    }

    res.set("Cache-Control", "no-store");

    if (esSolicitudApi(req)) {
        return res.status(503).json({
            mensaje: "El servicio no está disponible temporalmente. Inténtalo más tarde."
        });
    }

    return res.status(503).render("errors/503", {
        titulo: "503 · Servicio no disponible"
    });
}
