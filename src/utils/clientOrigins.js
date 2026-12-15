export function parseClientOrigins(value) {
  return value.split(",").map((origin) => origin.trim()).filter(Boolean);
}
