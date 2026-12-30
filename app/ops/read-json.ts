/** The outcome of one read. Status 0 means that no answer arrived. */
export type Read<T> = { status: number; data: T | null };

export async function readJson<T>(url: string, signal: AbortSignal): Promise<Read<T>> {
  let status = 0;
  try {
    const response = await fetch(url, { signal });
    status = response.status;
    return { status, data: response.ok ? await response.json() : null };
  } catch {
    return { status, data: null };
  }
}
