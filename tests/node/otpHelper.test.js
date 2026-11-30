import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import generateOTP, { hashOTP, matchesOTP, otpExpired, otpResendBlocked, otpLimitReached } from '../../helpers/generateOTP.js';

test('preserva los formatos de código de recuperación y de citas', () => {
    for (let i = 0; i < 100; i++) {
        assert.match(generateOTP(), /^[1-9]\d{5}$/);
        assert.match(generateOTP({ allowLeadingZero: true }), /^\d{6}$/);
    }
});

test('conserva los límites de vencimiento, reenvío e intentos', () => {
    assert.equal(otpExpired(1000, 999), false);
    assert.equal(otpExpired(1000, 1000), true);
    assert.equal(otpExpired(new Date(1000), new Date(1000), false), false);
    assert.equal(otpExpired(new Date(1000), new Date(1001), false), true);
    assert.equal(otpResendBlocked(1000, 60999, 60000), true);
    assert.equal(otpResendBlocked(1000, 61000, 60000), false);
    assert.equal(otpLimitReached(4, 5), false);
    assert.equal(otpLimitReached(5, 5), true);
    assert.equal(otpLimitReached(3, 3), true);
});

test('verifica códigos de citas existentes y los vincula a su contexto', () => {
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'test-only-secret';
    try {
        const previousHash = createHmac('sha256', process.env.JWT_SECRET).update('7:nueva:012345').digest('hex');
        assert.equal(hashOTP('7:nueva', '012345'), previousHash);
        assert.equal(matchesOTP('7:nueva', '012345', previousHash), true);
        assert.equal(matchesOTP('7:reprogramacion', '012345', previousHash), false);
        assert.equal(matchesOTP('7:nueva', '012346', previousHash), false);
        assert.equal(matchesOTP('7:nueva', '12345', previousHash), false);
        assert.equal(matchesOTP('7:nueva', '012345', 'invalido'), false);
    } finally {
        if (original === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = original;
    }
});
