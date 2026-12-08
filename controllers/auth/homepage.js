// Muestra la página pública de entrada al sistema.
const mostrarHomepage = (req, res) => {
    res.cookie("visitaHomepage", "1", { httpOnly: true, sameSite: "lax" });
    res.clearCookie("entradaAuth");
    res.render("homepage/homepage", { passwordActualizada: req.query?.passwordActualizada === '1' });
};

export { mostrarHomepage };
