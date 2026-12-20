const { verifyToken } = require("../utils/jwt");

function authenticate(req, res, next) {
  const authorization = req.get("authorization");
  const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const payload = verifyToken(match[1]);

    if (!payload.sub) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    req.userId = payload.sub;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
}

module.exports = authenticate;
