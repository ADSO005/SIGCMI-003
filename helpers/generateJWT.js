import jwt from "jsonwebtoken";

const generateJWT = (usuario, sessionId) => {

    return jwt.sign(
        {
            id: usuario.id_usuario,
            tipo: "sesion",
            jti: sessionId
        },
        process.env.JWT_SECRET,
        {
            expiresIn: "1d"
        }
    );

};

export default generateJWT;
