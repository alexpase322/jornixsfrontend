/** Hands a file received from the API to the browser as a download. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  window.URL.revokeObjectURL(url);
  link.remove();
}

/**
 * The message the API sent with a failed request. File downloads ask for a Blob, so their
 * error body arrives as a Blob too and has to be read before it can be shown.
 */
export async function apiErrorMessage(err: any, fallback: string): Promise<string> {
  const body = err?.error;
  if (body instanceof Blob) {
    try {
      return JSON.parse(await body.text())?.message || fallback;
    } catch {
      return fallback;
    }
  }
  if (body && typeof body === 'object') {
    if (typeof body.message === 'string') {
      return body.message;
    }
    // Validation errors come back as { field: message }
    const first = Object.values(body).find(value => typeof value === 'string');
    if (first) {
      return first as string;
    }
  }
  return fallback;
}
