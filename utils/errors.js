// A shared HTTP error helper can also be used by services and standalone tests.
export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
