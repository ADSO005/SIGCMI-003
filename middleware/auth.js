import Usuario from "../models/Usuario.js";
import jwt from "jsonwebtoken";
import { sessionIsActive } from "../services/auth/sessionService.js";

const auth = async (req, res, next) => {

    const token = req.cookies.cookieLogin;

    if (!token) {
        return res.redirect("/auth/login");
    }

    try {

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const usuario = await Usuario.findByPk(decoded.id);

        if (!usuario) {

            return res.redirect("/auth/login");

        }

        if (!usuario.estado || !usuario.confirmado || !await sessionIsActive(usuario, decoded)) {

            return res.redirect("/auth/login");

        }

        req.usuario = usuario;

        next();

    } catch {

        return res.redirect("/auth/login");

    }

};

export default auth;
