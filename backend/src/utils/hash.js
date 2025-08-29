// backend/src/utils/hash.js
import bcrypt from 'bcryptjs';

// Use higher rounds for production for better security
const ROUNDS = process.env.NODE_ENV === 'production' ? 12 : 10;

export async function hashPassword(plain) {
  const salt = await bcrypt.genSalt(ROUNDS);
  return bcrypt.hash(plain, salt);
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}
