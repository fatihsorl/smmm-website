import dns from "node:dns";
import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import type Mail from "nodemailer/lib/mailer";

let cachedTransporter: Mail | null = null;
let cachedTransporterKey = "";

export function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  const configKey = `${host}:${port}:${user}`;
  if (cachedTransporter && cachedTransporterKey === configKey) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    requireTLS: port === 587,
    tls: {
      minVersion: "TLSv1.2",
    },
    lookup: (
      hostname: string,
      options: dns.LookupOptions,
      callback: (
        err: NodeJS.ErrnoException | null,
        address: string | dns.LookupAddress[],
        family?: number,
      ) => void,
    ) => {
      dns.lookup(hostname, { ...options, family: 4 }, callback);
    },
  } as SMTPTransport.Options);
  cachedTransporterKey = configKey;

  return cachedTransporter;
}
