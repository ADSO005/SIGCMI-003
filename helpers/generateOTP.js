import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

const generateOTP = ({ allowLeadingZero = false } = {}) =>
    String(randomInt(allowLeadingZero ? 0 : 100_000, 1_000_000)).padStart(6, "0");

const hashOTP = (context, code) => createHmac("sha256", process.env.JWT_SECRET)
    .update(`${context}:${code}`).digest("hex");

const matchesOTP = (context, code, expectedHash) => {
    if (!/^\d{6}$/.test(code) || !/^[0-9a-f]{64}$/i.test(expectedHash)) return false;
    return timingSafeEqual(Buffer.from(expectedHash, "hex"), Buffer.from(hashOTP(context, code), "hex"));
};

// Keep boundary choices explicit because existing flows differ at exact expiry.
const otpExpired = (expiresAt, now, inclusive = true) => inclusive ? expiresAt <= now : expiresAt < now;
const otpResendBlocked = (lastSentAt, now, waitMs) => now - lastSentAt < waitMs;
const otpLimitReached = (attempts, limit) => attempts >= limit;

export { hashOTP, matchesOTP, otpExpired, otpResendBlocked, otpLimitReached };
export default generateOTP;
