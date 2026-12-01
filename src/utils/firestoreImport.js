export function decodeFirestore(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(decodeFirestore);
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeFirestore);
  if ("mapValue" in value) return decodeFirestore(value.mapValue.fields || {});
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeFirestore(item)]));
}
