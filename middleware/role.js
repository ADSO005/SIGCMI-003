import { mostrarAccesoDenegado } from "../controllers/errors/notFoundController.js";

const role = (...rolesPermitidos) => {
    return (req, res, next) => {
        if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol_id)) {
            return mostrarAccesoDenegado(req, res);
        }

        return next();
    };
};

export default role;
