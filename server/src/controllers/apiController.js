const mongoose = require("mongoose");
const MonitoredApi = require("../models/MonitoredApi");
const { validateUrl } = require("../utils/urlSecurity");

const ALLOWED_METHODS = new Set(["GET", "HEAD"]);
const ALLOWED_FIELDS = new Set(["name", "url", "method", "description", "isActive"]);

function badRequest(message, details) {
  const error = new Error(message);
  error.status = 400;
  if (details) error.details = details;
  return error;
}

function validateBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw badRequest("Request body must be a JSON object");
  }

  const unknownFields = Object.keys(body).filter((field) => !ALLOWED_FIELDS.has(field));
  if (unknownFields.length) {
    throw badRequest("Request contains unsupported fields", { fields: unknownFields });
  }

  const errors = {};
  if (typeof body.name !== "string" || !body.name.trim()) {
    errors.name = "Name is required";
  } else if (body.name.trim().length > 100) {
    errors.name = "Name must be 100 characters or fewer";
  }

  if (typeof body.url !== "string" || !body.url.trim()) {
    errors.url = "URL is required";
  } else if (body.url.trim().length > 2048) {
    errors.url = "URL must be 2048 characters or fewer";
  }

  let method = "GET";
  if (body.method !== undefined) {
    if (typeof body.method !== "string" || !ALLOWED_METHODS.has(body.method.toUpperCase())) {
      errors.method = "Method is not supported";
    } else {
      method = body.method.toUpperCase();
    }
  }

  let description = "";
  if (body.description !== undefined) {
    if (typeof body.description !== "string" || body.description.trim().length > 500) {
      errors.description = "Description must be a string of 500 characters or fewer";
    } else {
      description = body.description.trim();
    }
  }

  let isActive;
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      errors.isActive = "isActive must be a boolean";
    } else {
      isActive = body.isActive;
    }
  }

  if (Object.keys(errors).length) {
    throw badRequest("Invalid API details", errors);
  }

  const data = {
    name: body.name.trim(),
    url: body.url.trim(),
    method,
    description,
  };
  if (isActive !== undefined) data.isActive = isActive;
  return data;
}

function serializeApi(api) {
  return {
    id: api.id,
    name: api.name,
    url: api.url,
    method: api.method,
    description: api.description,
    isActive: api.isActive !== false,
    createdAt: api.createdAt,
    updatedAt: api.updatedAt,
  };
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

async function createApi(req, res, next) {
  try {
    const data = validateBody(req.body);
    data.url = await validateUrl(data.url);
    if (data.isActive === undefined) data.isActive = true;
    const api = await MonitoredApi.create({ ...data, user: req.userId });

    return res.status(201).json({
      success: true,
      message: "API added",
      data: serializeApi(api),
    });
  } catch (error) {
    return next(error);
  }
}

async function listApis(req, res, next) {
  try {
    const apis = await MonitoredApi.find({ user: req.userId }).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: apis.map(serializeApi),
    });
  } catch (error) {
    return next(error);
  }
}

async function getApi(req, res, next) {
  if (!validId(req.params.id)) {
    return res.status(404).json({ success: false, message: "API not found" });
  }

  try {
    const api = await MonitoredApi.findOne({ _id: req.params.id, user: req.userId });
    if (!api) {
      return res.status(404).json({ success: false, message: "API not found" });
    }

    return res.status(200).json({ success: true, data: serializeApi(api) });
  } catch (error) {
    return next(error);
  }
}

async function updateApi(req, res, next) {
  if (!validId(req.params.id)) {
    return res.status(404).json({ success: false, message: "API not found" });
  }

  try {
    const data = validateBody(req.body);
    data.url = await validateUrl(data.url);
    if (data.isActive === undefined) {
      const current = await MonitoredApi.findOne({
        _id: req.params.id,
        user: req.userId,
      });
      if (!current) {
        return res.status(404).json({ success: false, message: "API not found" });
      }
      data.isActive = current.isActive !== false;
    }
    const api = await MonitoredApi.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      data,
      { returnDocument: "after", runValidators: true },
    );

    if (!api) {
      return res.status(404).json({ success: false, message: "API not found" });
    }

    return res.status(200).json({
      success: true,
      message: "API updated",
      data: serializeApi(api),
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteApi(req, res, next) {
  if (!validId(req.params.id)) {
    return res.status(404).json({ success: false, message: "API not found" });
  }

  try {
    const api = await MonitoredApi.findOneAndDelete({
      _id: req.params.id,
      user: req.userId,
    });
    if (!api) {
      return res.status(404).json({ success: false, message: "API not found" });
    }

    return res.status(200).json({ success: true, message: "API deleted" });
  } catch (error) {
    return next(error);
  }
}

module.exports = { createApi, listApis, getApi, updateApi, deleteApi };
