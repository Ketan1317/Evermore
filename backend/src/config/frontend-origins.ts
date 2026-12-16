export function additionalFrontendOrigins() {
  return (process.env.FRONTEND_ALLOWED_ORIGINS ?? "").split(",").map(origin => origin.trim()).filter(Boolean);
}

export function frontendOrigins() {
  return [process.env.FRONTEND_URL, ...additionalFrontendOrigins()].filter((origin): origin is string => Boolean(origin));
}
