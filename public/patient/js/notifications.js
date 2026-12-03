const correoObligatorio = document.getElementById('correo-obligatorio');
const avisoCorreo = document.getElementById('aviso-correo');

correoObligatorio?.addEventListener('change', () => {
    if (!correoObligatorio.checked) {
        correoObligatorio.checked = true;
        avisoCorreo.hidden = false;
    }
});
