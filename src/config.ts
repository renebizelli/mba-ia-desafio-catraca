export interface Config {
  databaseUrl: string;
  partnerApiKey: string;
  port: number;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function loadConfig(): Config {
  return {
    databaseUrl: required('DATABASE_URL'),
    partnerApiKey: required('PARTNER_API_KEY'),
    port: Number(process.env.PORT ?? 3000),
  };
}
