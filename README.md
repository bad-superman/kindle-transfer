# Kindle Transfer

Temporary browser-to-Kindle book transfer. A sender pairs with an 8-digit code, the Kindle approves the connection, then books move through a private Cloudflare R2 bucket. There is no account and no client install.

This repository is the local MVP. It is meant to run with Wrangler on this machine. It has not been deployed to a production Cloudflare account.

## Run locally

Requirements: Node.js 22+ and npm.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Then open:

- Sender: [http://127.0.0.1:8787/send](http://127.0.0.1:8787/send)
- Receiver: [http://127.0.0.1:8787/receiver](http://127.0.0.1:8787/receiver)

`TOKEN_PEPPER` in `.dev.vars.example` is a local placeholder, not a production secret. Production should set a real secret with Wrangler and keep it out of git.

Local HTTP omits the `Secure` cookie flag so browsers can keep `receiver_cap` and `sender_cap` on `http://127.0.0.1`. HTTPS responses keep `Secure`.

Hourly cleanup is configured as a Cron Trigger. Local Wrangler does not fire cron automatically. Trigger it with:

```bash
curl "http://127.0.0.1:8787/cdn-cgi/local/scheduled?cron=0+*+*+*+*"
```

## Tests

```bash
npm test
```

The suite covers pairing, sender/receiver auth isolation, upload, and download.

## How a transfer works

1. On the Kindle, open `/receiver` and create a receive session. The page shows an 8-digit code for 10 minutes.
2. On a phone or computer, open `/send` and enter that code.
3. On the Kindle, refresh, then approve the named sender.
4. Upload books from the sender. After approval, the Kindle lists READY files and downloads them with a normal link.

Receiver pages are server-rendered HTML with ordinary forms. They do not require JavaScript. Sender pages use modern HTML, CSS, and `fetch`.

## Limits

- 50 MB per file
- 10 files per session
- 200 MB per session
- Sessions and files last 24 hours
- Allowed extensions: `.mobi` `.azw` `.azw3` `.prc` `.pdf` `.txt` `.epub`

R2 stays private. Downloads always go through the Worker and the receiver cookie.

## P0 Kindle 5 / 6 checklist

These checks need a physical Kindle 5 or Kindle 6. They cannot be completed in this local environment.

1. Kindle 5 can open the Cloudflare HTTPS pages.
2. Kindle 6 can open the Cloudflare HTTPS pages.
3. Kindle can store and send cookies.
4. Kindle can submit POST forms.
5. Kindle can open the server-rendered file list.
6. Kindle can download a 1 MB MOBI file.
7. The downloaded MOBI opens in the Kindle library.
8. Kindle can download a file larger than 20 MB.
9. Refreshing the page keeps the receive session.

Do not turn off HTTPS or weaken public TLS to work around an old browser. If cookies fail on a real Kindle, add a compatibility fallback later instead of putting secrets in the URL.

A successful browser download is not the same as the book appearing in the Kindle library. Confirm both on the device.

## Deploy later

When a Cloudflare account is available:

1. Create D1 database `kindle-transfer-db` and put its real `database_id` in `wrangler.jsonc`.
2. Create private R2 bucket `kindle-books`.
3. Set `TOKEN_PEPPER` with `wrangler secret put TOKEN_PEPPER`.
4. Apply remote migrations, then deploy.

Do not commit `.dev.vars` or a production pepper.
