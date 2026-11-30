const dashboardsPorRol = new Map([
    [1, "/admin/dashboard"],
    [2, "/medico/dashboard"],
    [3, "/paciente/dashboard"]
]);

export function redirigirInicio(req, res) {
    return res.redirect(dashboardsPorRol.get(req.usuario?.rol_id) || "/");
}

function esSolicitudApi(req) {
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
