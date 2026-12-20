const dns = require("node:dns/promises");
const net = require("node:net");
const ipaddr = require("ipaddr.js");

const BLOCKED_PORTS = new Set([
  21, 22, 23, 25, 53, 110, 111, 135, 137, 138, 139, 445, 2049, 3306, 5432,
  6379, 11211, 27017,
]);
const BLOCKED_HOSTS = new Set([
  "metadata",
  "metadata.google.internal",
  "metadata.google",
  "metadata.azure.com",
  "instance-data",
  "instance-data.ec2.internal",
]);
const BLOCKED_ADDRESSES = new Set(["168.63.129.16"]);

class UrlSecurityError extends Error {
  constructor(message, code = "UNSAFE_TARGET") {
    super(message);
    this.name = "UrlSecurityError";
    this.status = 400;
    this.code = code;
  }
}

function isPublicAddress(address) {
  try {
    const parsed = ipaddr.parse(address);
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
}

function assertSafeAddress(address) {
  if (BLOCKED_ADDRESSES.has(address) || !isPublicAddress(address)) {
    throw new UrlSecurityError("URL must resolve only to public IP addresses");
  }
}

async function resolvePublicAddress(value, { lookup = dns.lookup } = {}) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) {
    throw new UrlSecurityError("A valid URL is required");
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new UrlSecurityError("A valid URL is required");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new UrlSecurityError("URL protocol must be HTTP or HTTPS");
  }
  if (url.username || url.password || url.hash) {
    throw new UrlSecurityError("URL must not contain credentials or a fragment");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    BLOCKED_HOSTS.has(hostname)
  ) {
    throw new UrlSecurityError("Local and metadata URLs are not allowed");
  }

  if (url.port && BLOCKED_PORTS.has(Number(url.port))) {
    throw new UrlSecurityError("URL port is not allowed");
  }

  if (net.isIP(hostname)) {
    assertSafeAddress(hostname);
    return {
      url,
      hostname,
      address: hostname,
      family: net.isIP(hostname),
    };
  }

  let records;
  try {
    records = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UrlSecurityError("URL hostname could not be resolved safely", "DNS_FAILURE");
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new UrlSecurityError("URL hostname could not be resolved safely", "DNS_FAILURE");
  }

  for (const record of records) {
    assertSafeAddress(record.address);
  }

  const selected = records[0];
  return {
    url,
    hostname,
    address: selected.address,
    family: selected.family || net.isIP(selected.address),
  };
}

async function validateUrl(value, options) {
  const resolved = await resolvePublicAddress(value, options);
  return resolved.url.toString();
}

module.exports = {
  UrlSecurityError,
  isPublicAddress,
  resolvePublicAddress,
  validateUrl,
};
