# Thornton Techs website

A fast Cloudflare Worker site using Static Assets, with a Worker endpoint for contact-form delivery.

## Preview locally

From this directory, run any static server, for example:

```sh
python3 -m http.server 8080 --directory public
```

The contact form only runs through the Cloudflare Workers runtime. Preview the full site with Wrangler:

```sh
npx wrangler dev
```

## Deploy to Cloudflare Workers

1. Push this directory to a Git repository.
2. In **Workers & Pages**, choose **Create application**, import the repository, and use the project name `thorntontechs`.
3. Leave the build command empty and keep the deploy command as `npx wrangler deploy`.
4. Deploy and review the generated `thorntontechs.<account-subdomain>.workers.dev` site before changing DNS.
5. Add the custom domains `thorntontechs.com` and `www.thorntontechs.com`.
6. In **Settings → Variables and Secrets**, add:
   - `RESEND_API_KEY` — a Resend API key.
   - `CONTACT_TO_EMAIL` — the address that should receive inquiries.
   - `CONTACT_FROM_EMAIL` — optional; defaults to `Thornton Techs Website <website@thorntontechs.com>`.
7. Verify `thorntontechs.com` in Resend and publish the required DNS records through Cloudflare.

Deploy from the command line instead with:

```sh
npx wrangler deploy
```

## DNS cutover checklist

As checked on 2026-12-03, the domain still uses GoDaddy's `ns23.domaincontrol.com` and `ns24.domaincontrol.com` nameservers. Its apex points to GoDaddy forwarding addresses, `www` aliases the apex, and email uses Google Workspace MX records.

Before changing nameservers:

1. Export or screenshot the complete GoDaddy DNS zone, including any subdomains not visible from public apex lookups.
2. Add `thorntontechs.com` to Cloudflare and confirm that all existing mail records were imported. Preserve the five Google Workspace MX records exactly.
3. Add Resend's verification records without replacing the Google MX records.
4. Test the Workers preview and contact form.
5. At the registrar, replace the two GoDaddy nameservers with the two nameservers assigned by Cloudflare.
6. After Cloudflare marks the zone active, test the apex, `www`, mail delivery, redirects, HTTPS, and the contact form.

Do not disconnect the existing Weebly/GoDaddy destination until the Cloudflare preview and DNS zone have been verified.

## Optional Turnstile protection

The endpoint supports Cloudflare Turnstile when `TURNSTILE_SECRET_KEY` is present. If enabled, add the Turnstile widget to the form and submit its `cf-turnstile-response` token. The existing honeypot remains active either way.

## Branding

- Primary: `#07111F`
- Signal teal: `#49D8C8`
- Highlight: `#B8FFEA`
- Warm paper: `#F4F2EC`
- Display type: Manrope
- Technical accents: DM Mono

The custom monogram in `public/assets/logo-mark.svg` combines two Ts with a simple network diagram.

## Tests

```sh
node --test test/*.test.mjs
```

They cover the contact endpoint (invalid JSON, wrong field types, required fields, honeypot, JSON and form posts)
with the network stubbed: no email is sent.

## Suggested next steps

- Run the tests in a GitHub Action before Cloudflare deploys `main`.
- Add a Cloudflare rate-limiting rule for the contact endpoint; Turnstile alone does not limit repeated valid posts.
- Set a timeout on the Turnstile and Resend requests so a slow provider cannot hold the form open.
