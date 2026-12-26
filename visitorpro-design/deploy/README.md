# Putting VisitorPro online

Everything runs on one server with Docker: Caddy (HTTPS from Let's Encrypt), the marketing site, the web console, the API
and its worker, PostgreSQL, Redis, the private file store and nightly database backups. The target is
an Oracle Cloud **Always Free** Arm server, so hosting costs nothing; any Linux server with Docker
works the same way.

| Name | What answers there |
| --- | --- |
| `visitorpro.halyxtechnologies.com` | the marketing site, and the Android test app under `/download/` |
| `visitorpro-console.halyxtechnologies.com` | the web console |
| `visitorpro-api.halyxtechnologies.com` | the API (`/v1`), its WebSocket and the pass-card pages |
| `visitorpro-files.halyxtechnologies.com` | the file store; only 60-second signed links work |

Only ports 80 and 443 are open. The database, Redis and the file store are reachable only inside
Docker.

## 1. The server (Oracle Cloud, once)

1. Make an Oracle Cloud account (cloud.oracle.com). It asks for a card to check identity but does not
   charge on Always Free. Choose the **home region** with care: it cannot be changed, and Always Free
   Arm servers can only be made there. Pick one near Pakistan, such as UAE East (Dubai) or Saudi
   Arabia West (Jeddah). If it says it is "out of capacity" for Arm, try again later or another
   availability domain.
2. **Compute > Instances > Create instance:**
   - Image: **Ubuntu 24.04** (Canonical).
   - Shape: **Ampere (VM.Standard.A1.Flex)**, 2 OCPUs and 12 GB memory (inside the Always Free limit).
   - Networking: a new virtual cloud network with a public subnet; **assign a public IPv4 address**.
   - SSH keys: upload your public key (or let it make a pair and keep the private key safe).
   - Boot volume: 100 GB (Always Free covers 200 GB in total).
3. Make the address permanent: **Networking > IP management > Reserved public IPs**, reserve one and
   attach it to the server's network card. Otherwise the address can change and DNS would break.
4. Open the firewall in two places:
   - **Oracle:** the subnet's security list, add ingress rules from `0.0.0.0/0`: TCP 80, TCP 443 and
     UDP 443.
   - **Ubuntu** (Oracle's images block everything but SSH in iptables):

     ```sh
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```

5. **Keep it from being reclaimed.** Oracle may stop an Always Free server that looks idle for a week
   (low CPU, network and memory use). A visitor system used every day usually is not idle, but the
   sure way is to upgrade the account to **Pay As You Go**: Always Free resources stay free, and idle
   reclaiming no longer applies. Set a budget alert of $1 so any charge would be noticed at once.

## 2. DNS at Spaceship (once)

In Spaceship, for `halyxtechnologies.com`, add four **A** records pointing at the reserved IP:
`visitorpro`, `visitorpro-console`, `visitorpro-api` and `visitorpro-files`. Do not change any other record: the company
website and its email stay as they are.

## 3. Email (once)

Pass emails and password resets go through Resend, from a domain verified there:

1. In Resend, **Domains > Add domain**: `halyxtechnologies.com`.
2. Add the records Resend shows in Spaceship: a TXT record at `resend._domainkey` (DKIM), and an MX
   and a TXT (SPF) record at `send`. They sit on their own names, so the website's mail is not
   touched.
3. When Resend shows the domain as verified, make an API key with **sending access** to it only.
   `MAIL_FROM` is then `VisitorPro <visitorpro@halyxtechnologies.com>`.

## 4. Install and start (on the server)

```sh
# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker

# The code
git clone https://github.com/<owner>/visitor-pro-official.git
cd visitor-pro-official/visitorpro-design/deploy

# Settings and secrets
./init-env.sh            # writes .env with fresh secrets
nano .env                # fill in ACME_EMAIL, RESEND_API_KEY and MAIL_FROM

docker compose up -d --build
docker compose ps        # everything "running"; db-init "exited (0)"
curl https://visitorpro-api.halyxtechnologies.com/v1/health
```

The first build takes about ten minutes on the Arm server. Caddy gets the certificates in the first
minute after DNS points at the server.

**Keep a copy of `.env` somewhere safe and offline** (a password manager is good). `MASTER_KEY`
encrypts every stored ID number: if it is lost, they cannot be read again; if it leaks, they can be.

There is no sample data. Make the first account in the app (Create account), then the organization;
its creator is its admin.

## 5. The mobile app

Builds for the stores point at the public API:

```sh
EXPO_PUBLIC_API_URL=https://visitorpro-api.halyxtechnologies.com/v1
```

Production app builds refuse a plain `http://` address.

### The Android test app

Until the app is on Google Play, people can install a test build from the marketing site.

1. On GitHub, run the workflow **Android test app** (Actions, or `gh workflow run android-apk.yml`). It
   builds the APK against the public API and starts it once in an emulator.
2. Put the file on the server: `gh run download <run id> -n visitorpro-apk`, then
   `scp visitorpro.apk ubuntu@<server>:visitor-pro-official/visitorpro-design/deploy/downloads/`.
3. The first time, set `ANDROID_APK_URL=/download/visitorpro.apk` in `.env` and run
   `docker compose up -d --build marketing`. A newer file needs only step 2.

**When the app is on Google Play:** set `GOOGLE_PLAY_URL`, empty `ANDROID_APK_URL`, rebuild `marketing` as
above and delete the file from `downloads/`. The test app is a separate app on the phone ("VisitorPro
(preview)"), so testers can install the one from Google Play next to it and then remove the test app.

## Updates

```sh
cd visitor-pro-official && git pull
cd visitorpro-design/deploy && docker compose up -d --build
```

`db-init` applies new migrations before the API starts.

## Backups

The `backup` service writes a compressed dump at 02:30 server time and keeps the last 14, in the
`visitorpro_backups` volume. A backup on the same disk does not survive losing the server, so copy them
off it regularly, for example from your own computer:

```sh
scp ubuntu@<server>:'/var/lib/docker/volumes/visitorpro_backups/_data/*.sql.gz' ./visitorpro-backups/
```

(The volume folder is root's: copy the files to the home folder with `sudo cp` first, or run `scp`
with an account that can read it.) Uploaded ID images and photos are in the `visitorpro_s3data` volume
and are deleted after each organization's retention period.

**Restore** into an empty stack:

```sh
docker compose up -d postgres
docker compose run --rm db-init npm run db:setup     # the database and its roles, no tables yet
gunzip -c visitorpro-YYYYMMDD-HHMM.sql.gz | docker compose exec -T postgres psql -U postgres -d visitorpro -v ON_ERROR_STOP=1
docker compose up -d                                 # migrations newer than the dump run now
```

## Checks after a change

- `https://visitorpro.halyxtechnologies.com` shows the marketing site, and its "Console sign in" leads to the
  sign-in page, both with a valid certificate.
- Signing in, a check-in from the phone and the live count on the dashboard all work.
- `docker compose logs -f api worker` shows no errors.
