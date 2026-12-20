const jwt = require("jsonwebtoken");

function getJwtConfig() {
  const { JWT_SECRET, JWT_EXPIRES_IN } = process.env;

  if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters");
  }

  if (!JWT_EXPIRES_IN) {
    throw new Error("JWT_EXPIRES_IN must be set");
  }

  return { secret: JWT_SECRET, expiresIn: JWT_EXPIRES_IN };
}

function createToken(userId) {
  const { secret, expiresIn } = getJwtConfig();

  return jwt.sign({}, secret, {
    algorithm: "HS256",
    expiresIn,
    subject: userId.toString(),
  });
}

function verifyToken(token) {
  const { secret } = getJwtConfig();

  return jwt.verify(token, secret, {
    algorithms: ["HS256"],
  });
}

module.exports = { createToken, verifyToken };
