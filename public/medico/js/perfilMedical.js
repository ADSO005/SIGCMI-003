document.addEventListener("DOMContentLoaded", () => {
    const telefono = document.querySelector("#telefono");
    if (!telefono) return;

    telefono.value = telefono.value.replace(/\D/g, "").slice(-10);

    telefono.addEventListener("input", () => {
        telefono.value = telefono.value.replace(/\D/g, "").slice(0, 10);
    });
});
