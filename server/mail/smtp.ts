/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Minimal SMTP client (server only, no extra dependency): implicit TLS to
 * smtp.gmail.com:465, AUTH LOGIN with a Gmail app password, one message per
 * connection. The password never leaves the server.
 *
 * SMTP_HOST / SMTP_PORT override the server (default smtp.gmail.com:465).
 * SMTP_PLAIN=1 connects without TLS — only for the local test mail server
 * used by the end-to-end tests; never set it on the live server.
 */

import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

export interface MailAuth {
  user: string;
  pass: string;
  fromName?: string;
}
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}

const host = () => (process.env.SMTP_HOST || '').trim() || 'smtp.gmail.com';
const port = () => Number(process.env.SMTP_PORT || '') || 465;
const plain = () => process.env.SMTP_PLAIN === '1';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const wrap = (s: string) => s.replace(/.{1,76}/g, '$&\r\n');
const encWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const addr = (s: string) => s.replace(/[\r\n<>]/g, '').trim();

export function buildMessage(from: MailAuth, m: MailMessage): string {
  const boundary = `bb_${crypto.randomBytes(9).toString('hex')}`;
  const name = (from.fromName || 'Convengers Bahay Build').replace(/[\r\n"]/g, '');
  const headers = [
    `From: "${encWord(name)}" <${addr(from.user)}>`,
    `To: <${addr(m.to)}>`,
    ...(m.replyTo ? [`Reply-To: <${addr(m.replyTo)}>`] : []),
    `Subject: ${encWord(m.subject.replace(/[\r\n]+/g, ' '))}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${addr(from.user).split('@')[1] || 'localhost'}>`,
    'MIME-Version: 1.0',
  ];
  const part = (type: string, body: string) => [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, 'Content-Transfer-Encoding: base64', '', wrap(b64(body))].join('\r\n');
  const body = m.html
    ? [`Content-Type: multipart/alternative; boundary="${boundary}"`, '', part('text/plain', m.text), part('text/html', m.html), `--${boundary}--`, ''].join('\r\n')
    : ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(m.text))].join('\r\n');
  return `${headers.join('\r\n')}\r\n${body}`;
}

/** Sends one message. Throws an Error whose message is safe to show (never contains the password). */
export async function sendMail(auth: MailAuth, m: MailMessage, timeoutMs = 20000): Promise<void> {
  const h = host();
  const p = port();
  const sock: net.Socket = plain() ? net.connect({ host: h, port: p }) : tls.connect({ host: h, port: p, servername: h });
  sock.setTimeout(timeoutMs);
  let buf = '';
  const waiters: ((line: { code: number; text: string } | Error) => void)[] = [];
  const pending: ({ code: number; text: string } | Error)[] = [];
  const deliver = (v: { code: number; text: string } | Error) => {
    const w = waiters.shift();
    if (w) w(v);
    else pending.push(v);
  };
  let lines: string[] = [];
  sock.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      lines.push(line);
      if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) {
        deliver({ code: Number(line.slice(0, 3)), text: lines.join('\n') });
        lines = [];
      }
    }
  });
  sock.on('timeout', () => {
    deliver(new Error(`The mail server ${h} did not answer in time.`));
    sock.destroy();
  });
  sock.on('error', (e: any) => deliver(new Error(`Could not reach the mail server ${h}:${p} (${e?.code || e?.message || 'connection error'}).`)));
  sock.on('close', () => deliver(new Error('The mail server closed the connection.')));
  const reply = () =>
    new Promise<{ code: number; text: string }>((resolve, reject) => {
      const take = (v: { code: number; text: string } | Error) => (v instanceof Error ? reject(v) : resolve(v));
      const v = pending.shift();
      if (v) take(v);
      else waiters.push(take);
    });
  const expect = async (codes: number[], what: string) => {
    const r = await reply();
    if (!codes.includes(r.code)) {
      const detail = r.text.split('\n').pop()!.slice(4, 200);
      if (r.code === 535 || r.code === 534)
        throw new Error('Gmail did not accept the sign-in. Check the Gmail address and the 16-character app password (2-Step Verification must be on).');
      throw new Error(`The mail server refused ${what} (${r.code} ${detail}).`);
    }
    return r;
  };
  const cmd = (line: string) => sock.write(`${line}\r\n`);
  try {
    await expect([220], 'the connection');
    cmd('EHLO convengers.local');
    await expect([250], 'the greeting');
    cmd('AUTH LOGIN');
    await expect([334], 'sign-in');
    cmd(b64(auth.user));
    await expect([334], 'sign-in');
    cmd(b64(auth.pass.replace(/\s+/g, '')));
    await expect([235], 'sign-in');
    cmd(`MAIL FROM:<${addr(auth.user)}>`);
    await expect([250], 'the sender');
    cmd(`RCPT TO:<${addr(m.to)}>`);
    await expect([250, 251], `the recipient ${m.to}`);
    cmd('DATA');
    await expect([354], 'the message');
    const data = buildMessage(auth, m)
      .split('\r\n')
      .map((l) => (l.startsWith('.') ? `.${l}` : l))
      .join('\r\n');
    sock.write(`${data}\r\n.\r\n`);
    await expect([250], 'the message');
    cmd('QUIT');
  } finally {
    setTimeout(() => sock.destroy(), 200).unref?.();
  }
}
