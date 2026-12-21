export function sendSuccess(res, data, statusCode = 200, extra = undefined) {
  const payload = {
    success: true,
    data,
    ...(extra ? extra : {}),
  };
  return res.status(statusCode).json(payload);
}

export function sendError(res, statusCode, code, message) {
  return res.status(statusCode).json({
    success: false,
    code,
    message,
  });
}
