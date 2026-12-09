document.addEventListener('DOMContentLoaded', () => {
    const filtros = document.querySelectorAll('[data-appointment-filter]')
    const citas = document.querySelectorAll('[data-appointment-category]')
    const aviso = document.querySelector('.patient-filter-empty')

    filtros.forEach(boton => {
        boton.addEventListener('click', () => {
            const categoria = boton.dataset.appointmentFilter
            let visibles = 0
            filtros.forEach(filtro => filtro.setAttribute('aria-pressed', String(filtro === boton)))
            citas.forEach(cita => {
                const visible = categoria === 'todas' || cita.dataset.appointmentCategory === categoria
                cita.hidden = !visible
                if (visible) visibles++
            })
            if (aviso) aviso.hidden = visibles > 0 || categoria === 'todas'
        })
    })
})
