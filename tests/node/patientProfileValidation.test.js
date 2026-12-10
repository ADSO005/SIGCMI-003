import test from 'node:test'
import assert from 'node:assert/strict'
import { validarPerfil, validarUbicacion } from '../../helpers/patientProfileValidation.js'
import { patientCsrf } from '../../middleware/patientCsrf.js'

const valido = { nombres: 'María José', apellidos: "O'Connor-Pérez", correo: 'maria@example.com', telefono: '3001234567' }

test('limita las condiciones médicas a 250 caracteres', () => {
    assert.equal(validarPerfil({ ...valido, condicionesMedicas: 'á'.repeat(250) }).errores.condicionesMedicas, undefined)
    assert.ok(validarPerfil({ ...valido, condicionesMedicas: 'á'.repeat(251) }).errores.condicionesMedicas)
})

test('limita las alergias a 250 caracteres', () => {
    assert.equal(validarPerfil({ ...valido, alergias: 'á'.repeat(250) }).errores.alergias, undefined)
    assert.ok(validarPerfil({ ...valido, alergias: 'á'.repeat(251) }).errores.alergias)
})

test('valida datos del perfil y conserva campos opcionales', () => {
    assert.deepEqual(validarPerfil(valido).errores, {})
    const { errores } = validarPerfil({ ...valido, correo: 'incorrecto', telefono: '123', tipoSangre: 'X', contactoNombres: 'Ana', direccion: 'x'.repeat(151) })
    for (const campo of ['correo', 'telefono', 'tipoSangre', 'contactoTelefono', 'direccion']) assert.ok(errores[campo], campo)
    assert.ok(validarPerfil({ ...valido, contactoCorreo: 'incorrecto' }).errores.contactoCorreo)
    assert.ok(validarPerfil({ ...valido, nombres: '1' }).errores.nombres)
})

test('rechaza tipos inesperados, caracteres de control y correos mal formados', () => {
    for (const correo of ['a..b@example.com', 'a@-example.com', 'a@example..com', 'a@example.c om']) {
        assert.ok(validarPerfil({ ...valido, correo }).errores.correo, correo)
    }
    const { errores } = validarPerfil({ ...valido, telefono: ['3001234567'], alergias: { texto: 'polen' }, direccion: 'Calle\u0000 10' })
    for (const campo of ['telefono', 'alergias', 'direccion']) assert.ok(errores[campo], campo)
    assert.equal(validarPerfil({ ...valido, correo: "nombre+etiqueta@example.co" }).errores.correo, undefined)
})

test('comprueba la ciudad frente al catálogo', async () => {
    const original = globalThis.fetch
    globalThis.fetch = async url => ({ ok: true, json: async () => url.endsWith('/cities') ? [{ name: 'Medellín' }] : [{ id: 1, name: 'Antioquia' }] })
    try {
        assert.equal(await validarUbicacion('Antioquia', 'Medellín'), true)
        assert.equal(await validarUbicacion('Antioquia', 'Cali'), false)
        assert.equal(await validarUbicacion('Bogotá, D.C.', 'Bogotá, D.C.'), true)
    } finally { globalThis.fetch = original }
})

test('protege los formularios con un token CSRF', () => {
    const token = 'a'.repeat(64)
    let next = false
    const res = { locals: {}, status(code) { this.code = code; return this }, send(message) { this.message = message } }
    patientCsrf({ method: 'POST', cookies: { patientCsrf: token }, body: { _csrf: token } }, res, () => { next = true })
    assert.equal(next, true)
    next = false
    patientCsrf({ method: 'POST', cookies: { patientCsrf: token }, body: { _csrf: 'b'.repeat(64) } }, res, () => { next = true })
    assert.equal(next, false)
    assert.equal(res.code, 403)
})
