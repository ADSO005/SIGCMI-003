const emailValido = value => {
    if (value.length < 6 || value.length > 150) return false
    const partes = value.split('@')
    if (partes.length !== 2 || partes[0].length > 64) return false
    const [local, dominio] = partes
    return /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local) &&
        dominio.split('.').length >= 2 && dominio.split('.').every(etiqueta => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(etiqueta))
}
const nombreValido = value => value.length >= 2 && value.length <= 100 && /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(value)
const texto = value => typeof value === 'string' ? value.trim() : ''

export function validarPerfil(body) {
    const campos = ['nombres', 'apellidos', 'correo', 'telefono', 'tipoSangre', 'alergias', 'condicionesMedicas', 'direccion', 'departamento', 'ciudad', 'contactoNombres', 'contactoApellidos', 'contactoTelefono', 'contactoCorreo']
    const datos = Object.fromEntries(campos.map(campo => [campo, texto(body[campo])]))
    const errores = {}
    for (const campo of campos) {
        if (body[campo] != null && typeof body[campo] !== 'string') errores[campo] = 'Ingresa un valor de texto válido.'
        else if ([...datos[campo]].some(caracter => caracter.codePointAt(0) < 32 || caracter.codePointAt(0) === 127)) errores[campo] = 'No se permiten caracteres de control.'
    }
    for (const campo of ['nombres', 'apellidos']) if (!nombreValido(datos[campo])) errores[campo] = 'Ingresa entre 2 y 100 letras; se permiten espacios, guiones y apóstrofos.'
    for (const campo of ['contactoNombres', 'contactoApellidos']) if (datos[campo] && !nombreValido(datos[campo])) errores[campo] = 'Ingresa entre 2 y 100 letras; se permiten espacios, guiones y apóstrofos.'
    if (!emailValido(datos.correo)) errores.correo = 'Ingresa un correo válido de 6 a 150 caracteres.'
    if (datos.contactoCorreo && !emailValido(datos.contactoCorreo)) errores.contactoCorreo = 'Ingresa un correo válido de 6 a 150 caracteres.'
    for (const campo of ['telefono', 'contactoTelefono']) if (datos[campo] && !/^\d{10}$/.test(datos[campo])) errores[campo] = 'Ingresa 10 dígitos, por ejemplo 3001234567.'
    if ([datos.contactoNombres, datos.contactoApellidos, datos.contactoTelefono, datos.contactoCorreo].some(Boolean)) {
        if (!datos.contactoNombres) errores.contactoNombres = 'Ingresa el nombre del contacto de emergencia.'
        if (!datos.contactoTelefono && !datos.contactoCorreo) errores.contactoTelefono = 'Ingresa al menos un teléfono o correo de contacto.'
    }
    for (const [campo, max] of Object.entries({ direccion: 150, departamento: 100, ciudad: 100, alergias: 65535, condicionesMedicas: 65535 })) if (datos[campo].length > max) errores[campo] = `Máximo ${max} caracteres.`
    if (datos.tipoSangre && !['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(datos.tipoSangre)) errores.tipoSangre = 'Selecciona un tipo de sangre válido.'
    if (datos.ciudad && !datos.departamento) errores.departamento = 'Indica el departamento de la ciudad.'
    if (datos.departamento && !datos.ciudad) errores.ciudad = 'Indica la ciudad o municipio.'
    return { datos, errores }
}

const normalizarLugar = value => value.trim().normalize('NFC').toLocaleLowerCase('es-CO')
export async function validarUbicacion(departamento, ciudad) {
    if (!departamento && !ciudad) return true
    const obtener = async url => {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw new Error('No se pudo consultar el catálogo de ubicaciones.')
        return response.json()
    }
    if (normalizarLugar(departamento) === normalizarLugar('Bogotá, D.C.')) return normalizarLugar(ciudad) === normalizarLugar('Bogotá, D.C.')
    const departamentos = await obtener('https://api-colombia.com/api/v1/Department')
    const elegido = departamentos.find(item => typeof item.name === 'string' && normalizarLugar(item.name) === normalizarLugar(departamento))
    if (!elegido || !Number.isInteger(Number(elegido.id))) return false
    const ciudades = await obtener(`https://api-colombia.com/api/v1/Department/${encodeURIComponent(elegido.id)}/cities`)
    return ciudades.some(item => typeof item.name === 'string' && normalizarLugar(item.name) === normalizarLugar(ciudad))
}
