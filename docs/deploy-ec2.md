# Running the archive on AWS EC2 (the writable copy)

The Vercel deployment is a read-only mirror (Vercel Functions cannot write to disk). This EC2
instance is the **writable** copy: it keeps the archive in `data/` on a real disk, so adding,
editing and deleting lyrics all work, with version history and daily backups.

| | |
| --- | --- |
| Instance | `i-06f4fc607771e6cce` · `t3.small` · `ap-south-1a` · Ubuntu 24.04 LTS · 24 GB gp3 (encrypted) |
| Public URL | **http://13.127.173.176/** |
| Security group | `sg-0478ddf26ed794bea` — SSH from one address, HTTP from anywhere; the app port is never public |
| SSH | `ssh -i <path to lyrics-key.pem> ubuntu@13.127.173.176` |
| All resources carry the tag | `project = lyrics-archive` |

> The instance has **no Elastic IP**, so stopping and starting it changes the public address.
> To keep a stable address, allocate an Elastic IP in the EC2 console and associate it with the
> instance (the deploy credentials could not do this: they were granted create-only permissions
> and no address permissions).
>
> After associating the Elastic IP: update the address here and in `README.md`, and set
> `LYRICS_CANONICAL_URL` on the Vercel project so the read-only mirror points at this host.

## Making this the canonical address

1. **EC2 → Elastic IPs → Allocate Elastic IP address** (ap-south-1), then **Actions → Associate**
   with `i-06f4fc607771e6cce`. The instance keeps running; only its public address changes.
2. Point everything at the new address:
   - `LYRICS_CANONICAL_URL` on Vercel (Project → Settings → Environment Variables) → every page of
     the mirror then links here, and redeploy the mirror.
   - the repository homepage (`gh repo edit satyamnag/lyrics --homepage <url>`).
   - the address in `README.md` and in this file.
3. Verify: `curl -s -o /dev/null -w '%{http_code}' http://<elastic-ip>/api/years` → `200`.

Elastic IPs are billed as public IPv4 addresses whether or not they are attached, so keep exactly
one and associate it.

## What is installed

| Path | What it is |
| --- | --- |
| `/opt/lyrics` | the clone of this repository (code **and** the live `data/`) |
| `/opt/lyrics/data/lyrics/*.json` | the archive itself — this is the copy that changes |
| `/opt/lyrics/data/history/` | a snapshot taken before every edit, delete or restore (25 per lyric) |
| `/etc/lyrics/env` | `NODE_ENV`, `PORT=3000`, `LYRICS_EDIT_TOKEN` (root only, `0640`) |
| `lyrics.service` | systemd unit running `next start` as the `lyrics` user, restarts on failure |
| `lyrics-backup.timer` | daily `tar` of `data/` into `/var/backups/lyrics`, last 7 kept (03:17 UTC) |
| nginx | reverse proxy on :80 → `127.0.0.1:3000`, `client_max_body_size 16m` for large sheets |
| ufw | allows 22 and 80 only |
| unattended-upgrades | daily security patches |

## Editing

Editing is protected by an edit key, because the site is on the public internet. The key is stored
locally in `.lyrics-edit-token.txt` (outside this repository) and on the server only in
`/etc/lyrics/env`.

1. Open `http://13.127.173.176/about` → **Edit key** → paste it → *Unlock editing* (30-day cookie).
2. Then *Add lyric* / *Edit lyric* / *Delete* work; every save writes to `data/` and snapshots the
   previous version, restorable from the lyric page's **Version history**.

## Updating the code without touching the lyrics

`data/` on this server is the source of truth and will differ from the repository, so pull only the
code paths:

```bash
sudo /usr/local/bin/lyrics-backup                 # a snapshot first
cd /opt/lyrics
sudo git fetch origin main
sudo git checkout origin/main -- src scripts docs public \
     package.json package-lock.json next.config.ts tsconfig.json eslint.config.mjs README.md
sudo -u lyrics bash -c 'cd /opt/lyrics && npm ci && npm run build'
sudo systemctl restart lyrics
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/years
```

`npm ci` is used because a lockfile is committed. The build needs the 2 GB swap that is configured
on the box.

## Backups and restore

```bash
sudo /usr/local/bin/lyrics-backup                 # on demand
ls -1t /var/backups/lyrics | head                 # what exists
sudo systemctl list-timers lyrics-backup.timer    # the daily schedule

# restore one file from a snapshot
sudo tar -xzOf /var/backups/lyrics/data-<stamp>.tar.gz data/lyrics/2026.json > /tmp/2026.json
sudo install -o lyrics -g lyrics -m 0644 /tmp/2026.json /opt/lyrics/data/lyrics/2026.json
sudo systemctl restart lyrics
```

To copy the whole archive to another machine:

```bash
ssh -i lyrics-key.pem ubuntu@13.127.173.176 'sudo tar -C /opt/lyrics -czf - data' > archive-backup.tar.gz
```

## Logs

```bash
sudo journalctl -u lyrics -n 100 --no-follow     # app
sudo tail -f /var/log/nginx/lyrics.error.log     # proxy
```

## Keeping the Vercel mirror in step

Vercel builds from GitHub, so its copy only changes when a commit is pushed. The two copies drift
as soon as someone edits a lyric on EC2. Options: treat EC2 as the only editing surface and push
`data/` to GitHub when you want the mirror refreshed, or point everyone at EC2 and use Vercel for
what it is good at — an always-available read-only copy of the last publish.

## Teardown

Everything created for this deployment is tagged `project=lyrics-archive`. In the EC2 console:
terminate the instance (its volume is deleted with it), then delete the security group and the key
pair `lyrics-key`.
