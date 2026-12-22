export interface Credentials {
  email: string;
  password: string;
}

function decodeApiKey(apiKey: string): Credentials | null {
  if (!apiKey) return null;

  try {
    const bytes = Uint8Array.from(atob(apiKey), c => c.charCodeAt(0));
    const jsonString = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const credentials = JSON.parse(jsonString) as Credentials;

    if (typeof credentials?.email !== 'string' || !credentials.email.trim() ||
        typeof credentials.password !== 'string' || !credentials.password) {
      return null;
    }

    return credentials as Credentials;
  } catch (_error) {
    return null;
  }
}

export default decodeApiKey;
