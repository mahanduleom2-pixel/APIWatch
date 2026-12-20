const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { createToken } = require("../utils/jwt");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

function validateCredentials(body, { registration = false } = {}) {
  const errors = {};

  if (registration) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      errors.name = "Name is required";
    } else if (body.name.trim().length > 80) {
      errors.name = "Name must be 80 characters or fewer";
    }
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_PATTERN.test(email)) {
    errors.email = "A valid email is required";
  }

  if (typeof body.password !== "string" || !body.password) {
    errors.password = "Password is required";
  } else if (registration && body.password.length < 8) {
    errors.password = "Password must be at least 8 characters";
  } else if (Buffer.byteLength(body.password, "utf8") > MAX_PASSWORD_BYTES) {
    errors.password = "Password must be no more than 72 UTF-8 bytes";
  }

  return { errors, email };
}

function safeProfile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function validationError(errors) {
  const error = new Error("Invalid input");
  error.status = 400;
  error.details = errors;
  return error;
}

async function register(req, res, next) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { errors, email } = validateCredentials(body, { registration: true });

  if (Object.keys(errors).length) {
    return next(validationError(errors));
  }

  try {
    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await User.create({
      name: body.name.trim(),
      email,
      passwordHash,
    });

    return res.status(201).json({
      success: true,
      token: createToken(user.id),
      user: safeProfile(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }
    return next(error);
  }
}

async function login(req, res, next) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { errors, email } = validateCredentials(body);

  if (Object.keys(errors).length) {
    return next(validationError(errors));
  }

  try {
    const user = await User.findOne({ email }).select("+passwordHash");
    const passwordMatches = user
      ? await bcrypt.compare(body.password, user.passwordHash)
      : false;

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    return res.status(200).json({
      success: true,
      token: createToken(user.id),
      user: safeProfile(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    return res.status(200).json({
      success: true,
      user: safeProfile(user),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { register, login, getCurrentUser };
