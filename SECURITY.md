# Security policy

## Reporting a vulnerability

**Use GitHub's private vulnerability reporting** on this repository: open the
**Security** tab and choose **Report a vulnerability**. That opens a private thread
visible only to the maintainers.

Please do not open a public issue for a security problem, and please do not post one
in a discussion thread.

There is deliberately no email address here. Private vulnerability reporting is
enabled on this repository, it notifies the maintainer directly, and it keeps the
report and the fix in one thread. A published address on a small project tends to
become an unmonitored inbox, which is worse than no address at all: it looks like a
channel and behaves like a bin.

If you genuinely cannot use GitHub, open a normal issue saying only that you have a
security report and no way to send it privately — no details — and you will be given
a way to make contact.

**What helps:** what you found, how to reproduce it, which mode you were running
(local-first or server), and what an attacker gains. A proof of concept is welcome but
not required.

**What to expect:** an acknowledgement, and an honest answer about whether it is
something we already know about — this document lists several things we do. If it is
new and real, you will be told when a fix lands, and credited unless you would rather
not be.

This is a project maintained in spare time. You will get a straight answer, not
a service-level agreement.

## Supported versions

| Version        | Supported                  |
| -------------- | -------------------------- |
| 2.x (latest)   | Yes. Fixes land on `main`. |
| Older than 2.0 | No. Please upgrade.        |

`package.json` reads `2.0.0`. Only the latest 2.x release and the current `main`
branch receive fixes; there are no backports.

---

## Two modes, two very different security models

This is the most important section in the document, and the thing most likely to be
misunderstood. Brassworth runs in two modes and they are not equivalent.

|                                           | Local-first (default)                            | Self-hosted server                   |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------ |
| Where data lives                          | Your browser                                     | SQLite on your server                |
| Is the sign-in screen a security boundary | **No**                                           | Yes                                  |
| Password storage                          | PBKDF2-SHA256, 600,000 iterations, per-user salt | scrypt at OWASP parameters           |
| Sign-in rate limiting                     | Yes, in the browser (clearable)                  | Yes, on the server (in memory)       |
| Authorisation                             | Decided by the page                              | Checked on the server, every request |
| Session                                   | Record in browser storage                        | Opaque token in an httpOnly cookie   |
| Suitable for                              | One person, on a machine they control            | Data that matters                    |

### Local-first mode is not a security boundary

Accounts, roles, memberships and the session are records in your browser's storage,
written by the page itself. **Anyone who can open devtools on that browser can read
them, change them, or grant themselves the administrator role.** The permission system
decides what the interface draws. It decides nothing about what is permitted, because
there is nothing on the other side to enforce it.

This is a deliberate design, not an oversight. Local-first mode exists so the
application can run with no server, no account and nothing uploaded anywhere — that is
a privacy property, and it is a real one. It is not a multi-user access-control
property, and it was never going to be, because there is no trusted party in the
architecture to be one.

**Treat local-first mode as a single-user application on a machine you control.**

Passwords are still hashed properly, and that is worth doing for a reason unrelated to
this app: people reuse passwords. PBKDF2 at 600,000 iterations with a per-user salt
protects the password itself against someone who reads browser storage. It does not
protect the application. Accounts hashed by older builds at 100,000 iterations still
sign in, and are rehashed at 600,000 on their next successful sign-in.

Link fields that come from stored data (gear profile manual, parts and product links,
wishlist and price-watch URLs) are only rendered or restored from a backup when they
are `http:` or `https:`; anything else, such as `javascript:` or `data:`, is dropped.

### Server mode enforces things

- **Passwords** are hashed with **scrypt** (N=2^17, r=8, p=1) and verified in constant
  time. Sign-in is timing-equalised for accounts that do not exist, so response time
  does not reveal which email addresses are registered.
- **Sessions** are opaque 256-bit random tokens. Only the SHA-256 of a token is stored,
  so a database disclosure does not hand over usable sessions. The cookie is
  `httpOnly`, `SameSite=Lax`, `Path=/`, and marked `Secure` when `COOKIE_SECURE=true`.
- **Every tenant-scoped request** goes through a single guard that looks up membership
  and role server-side. There is no path that trusts a role asserted by the client.
- **`organizationId` is read from the verified request path, never from the request
  body**, so a client cannot write into a property by naming a different one in a
  payload.
- **A non-member receives 404, not 403.** A 403 confirms that a property exists, which
  is information a stranger should not have. This is intentional; a 404 where you
  expected a 403 is not a bug.

- **Sign-in, sign-up and password changes are rate limited** on the server: 5 failed
  sign-ins per address and email in 15 minutes, 10 sign-ups per address an hour, 5 wrong
  current passwords per account in 15 minutes. Counters live in memory and reset on restart.
- **The server sends security headers itself** (a content security policy without
  `unsafe-eval`, `X-Frame-Options: DENY`, `nosniff`, a `Referrer-Policy`, and HSTS when
  `COOKIE_SECURE=true`), rejects cross-site form posts, and caps request bodies.

> **Set `COOKIE_SECURE=true` when you serve over HTTPS.** It is what marks the session
> cookie `Secure`. Without it you are serving cookies over HTTPS that are not flagged as
> HTTPS-only.

### scrypt rather than Argon2id

Argon2id would be the first choice on the OWASP list. Every Node binding for it is a
native module, and easy self-hosting is a value of this project — a native module means
build toolchains, architecture-specific images, and installation failures on the exact
machines this is meant to run on. scrypt is OWASP's named second choice, ships in the
Node standard library, and is used here at their recommended parameters.

### Opaque tokens rather than JWTs

A JWT cannot be revoked without a denylist, and a denylist is a session table with
extra steps and a worse failure mode. Sessions are rows. Signing out deletes one.

### OIDC links on subject, never on email

When optional OIDC sign-in is configured, an external account is linked to a local one
by the provider's `subject` claim. **Never by email address alone.** An unverified email
from a provider is an account-takeover path: register at the provider with someone
else's address, sign in here, land in their account. Linking on subject closes it.

OIDC uses PKCE, a nonce, and single-use state. All four of `OIDC_ISSUER`,
`OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `OIDC_REDIRECT_URI` are required together —
with any one missing, the route reports itself unavailable rather than half-enabling.

---

## Known gaps

Stated plainly, because a security document that lists only strengths is marketing.

- **Rate limits are per process and in memory.** They reset when the server restarts
  and are not shared between instances. Behind a proxy, set `TRUST_PROXY=true` or every
  visitor shares the proxy's address. With it set, only the rightmost `X-Forwarded-For`
  entry (the one your proxy adds) is trusted, and only a single proxy hop is supported.
- **No self-service password reset.** There is no email. The operator resets a
  password from a shell on the server (`docker exec brassworth npm run reset-password -- someone@example.com`); there is deliberately no HTTP
  route for it.
- **No encryption at rest.** The SQLite file is not encrypted, and neither is browser
  storage. Use disk encryption on the host.
- **Multi-user sharing is not usable in server mode.** There is no route to add a
  second member to a property, and inviting reports itself unavailable. This is a
  functionality gap rather than a vulnerability, but it means server mode is
  effectively single-user today.
- **Sign-up is open by default.** Set `ALLOW_SIGNUP=false` on an internet-facing
  instance once your own account exists.
- **Photos are stored as data URLs.** In local-first mode they share the browser's
  storage quota, so a large catalogue can fail to save. That is a reliability problem
  rather than a security one, but losing data is losing data.

## Out of scope

- Anything requiring an attacker to already have access to the browser or the machine
  running local-first mode. That is not a boundary, and this document says so above.
- Denial of service against an instance you host yourself.
- Vulnerabilities in dependencies that are already publicly known and listed here.
- Social engineering.

## If you self-host

- Terminate TLS in front of the container and set `COOKIE_SECURE=true`. Behind a proxy,
  also set `TRUST_PROXY=true`. See [SELF_HOSTING.md](./docs/SELF_HOSTING.md).
- Set `ALLOW_SIGNUP=false` once your account exists, if the instance is reachable from
  the internet.
- The shipped compose files publish the app on `127.0.0.1` only (set `BIND_ADDRESS=0.0.0.0`
  for LAN access), drop all Linux capabilities, set `no-new-privileges`, and cap memory
  and process counts. Base images are pinned by digest.
- The app's Content-Security-Policy allows exactly the jsDelivr package paths OCR and QR
  scanning load (tesseract.js worker and core, English language data, the zxing-wasm
  reader), not the whole CDN, and no remote images.
- Keep the container updated, and take backups — see [BACKUP.md](./docs/BACKUP.md).
- Do not expose an instance to the internet expecting it to be hardened against a
  determined attacker. It has not been audited.

## See also

- [Architecture](./docs/ARCHITECTURE.md) — how authentication and isolation are built
- [Data model](./docs/DATA_MODEL.md) — the permission matrix
- [Self-hosting](./docs/SELF_HOSTING.md) — configuration, TLS and headers
