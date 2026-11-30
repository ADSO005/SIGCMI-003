import Usuario from "../models/Usuario.js";
import jwt from "jsonwebtoken";
import { sessionIsActive } from "../services/auth/sessionService.js";

const crearAuth = redirigirSinSesion => async (req, res, next) => {
    const token = req.cookies.cookieLogin;
    if (!token) return redirigirSinSesion(req, res);

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const usuario = await Usuario.findByPk(decoded.id);
        if (!usuario || !usuario.estado || !usuario.confirmado
            || !await sessionIsActive(usuario, decoded)) {
            return redirigirSinSesion(req, res);
        }

        req.usuario = usuario;
        return next();
    } catch {
        return redirigirSinSesion(req, res);
    }
};

const auth = crearAuth((_req, res) => res.redirect("/"));

// La página 404 usa la misma validación, pero envía sesiones inválidas al acceso.
export const authConLogin = crearAuth((_req, res) => {
    res.cookie("visitaHomepage", "1", { httpOnly: true, sameSite: "lax" });
    return res.redirect("/auth/entrada/login");
});

export default auth;
