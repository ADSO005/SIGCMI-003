const dashboardsPorRol = new Map([
    [1, "/admin/dashboard"],
    [2, "/medico/dashboard"],
    [3, "/paciente/dashboard"]
]);

export function redirigirInicio(req, res) {
    return res.redirect(dashboardsPorRol.get(req.usuario?.rol_id) || "/");
}

export function esSolicitudApi(req) {
    const acepta = req.get("accept") || "";
    const destino = req.get("sec-fetch-dest");
    const modo = req.get("sec-fetch-mode");

    return req.path.startsWith("/api/")
        || acepta.includes("application/json")
        || req.get("x-requested-with")?.toLowerCase() === "xmlhttprequest"
        || destino === "empty"
        || (modo && modo !== "navigate");
}

export function mostrarPaginaNoEncontrada(req, res) {
    if (esSolicitudApi(req)) {
        return res.status(404).json({ mensaje: "Recurso no encontrado." });
    }

    return res.status(404).render("errors/404", {
        titulo: "404 · Página no encontrada"
    });
}

export function mostrarAccesoDenegado(req, res) {
    if (esSolicitudApi(req)) {
        return res.status(403).json({
            mensaje: "No tienes permisos para acceder a este recurso."
        });
    }

    return res.status(403).render("errors/403", {
        titulo: "403 · Acceso denegado"
    });
}

export function manejarErrorServidor(error, req, res, next) {
    if (res.headersSent) return next(error);

    // El detalle se conserva en los registros del servidor, nunca en la respuesta pública.
    console.error("Error interno del servidor:", error);

    if (esSolicitudApi(req)) {
        return res.status(500).json({
            mensaje: "Ocurrió un problema interno. Inténtalo de nuevo más tarde."
        });
    }

    return res.status(500).render("errors/500", {
        titulo: "500 · Error del servidor"
    });
}
