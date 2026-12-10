// Muestra la página pública de entrada al sistema.
const mostrarHomepage = (req, res) => {
    res.cookie("visitaHomepage", "1", { httpOnly: true, sameSite: "lax" });
    res.clearCookie("entradaAuth");
    if (req.query?.passwordActualizada === '1') {
        return res.render("homepage/homepage", { passwordActualizada: true });
    }
    return res.render("homepage/homepage");
};

export { mostrarHomepage };
