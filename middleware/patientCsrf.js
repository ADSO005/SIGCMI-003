import { randomBytes, timingSafeEqual } from 'node:crypto'

const FORMATO_TOKEN = /^[a-f0-9]{64}$/

export function patientCsrf(req, res, next) {
    let token = req.cookies?.patientCsrf

    // Al abrir el formulario, se reutiliza el token o se crea uno nuevo.
    if (req.method === 'GET') {
        if (!FORMATO_TOKEN.test(token || '')) {
            token = randomBytes(32).toString('hex')
            res.cookie('patientCsrf', token, {
                httpOnly: true,
                sameSite: 'strict',
                secure: req.secure,
                path: '/paciente'
            })
        }
        res.locals.patientCsrf = token
        return next()
    }
    const tokenFormulario = req.body?._csrf
    const tokenCookieValido = typeof token === 'string' && FORMATO_TOKEN.test(token)
    const tokenFormularioValido = typeof tokenFormulario === 'string' && FORMATO_TOKEN.test(tokenFormulario)

    // Solo se comparan tokens con el formato y la longitud esperados.
    const tokensCoinciden = tokenCookieValido && tokenFormularioValido &&
        timingSafeEqual(Buffer.from(token), Buffer.from(tokenFormulario))

    if (!tokensCoinciden) {
        return res.status(403).send('La sesión del formulario ha vencido. Recarga la página e inténtalo nuevamente.')
    }

    res.locals.patientCsrf = token
    next()
}
