# Studio Clock

A web-based replica of an LED studio clock for broadcasting environments: a
red LED-style time display using the Dotrice font, a 60-dot seconds ring and a
custom logo. It is a static page (`index.html` + `styles.css` + `clock.js`)
served by nginx, so it runs on a TV, a monitor or inside an iframe with
nothing but a browser.

![Studio Clock Preview](https://raw.githubusercontent.com/nt74/studio-clock/main/sample.jpg)

## How it works

- **Time source:** the page reads `new Date()` in the **viewer's browser**, so
  the displayed time is the client's system time. The container does not fetch
  or synchronize time (no NTP client, no server-side clock).
- **Frame-accurate loop (PAL 625/50):** 25 frames/s (50 interlaced fields/s),
  40 ms per frame, 20 ms per field. Each tick schedules itself to the next
  40 ms boundary of the UTC epoch (`Date.now() % 40`), not a fixed 40 ms after
  the previous callback, so timer jitter never accumulates. Because 1000 ms is
  exactly 25 frames, every second flip lands on a frame boundary. The page
  reloads every 10 minutes as a backstop.
- **Seconds ring:** 60 SVG dots are generated at runtime; position 0 is the
  dual-function 60/0 dot, lit at second 0 and completing the full circle at
  second 59, matching real studio clocks.
- **Static only:** no backend, no database, no runtime configuration.

## Container image

Published on Docker Hub as [`nikost74/studio-clock`](https://hub.docker.com/r/nikost74/studio-clock).

- Base: `alpine:3.25` + `nginx` 1.30 (no nginx modules: no njs, xslt, image-filter
  or geoip).
- Runs as **uid/gid 101** (non-root), listens on **port 8080** only, never on 80.
- Works with a **read-only root filesystem**: pid file and all temp paths are
  under `/tmp`; mount an `emptyDir` or `tmpfs` at `/tmp`.
- `curl` is not installed. The image is rebuilt and pushed by GitHub Actions on
  every push to `main`, on `v*` tags, and monthly to pick up Alpine patches.

### Run locally

```bash
docker run --rm -p 8080:8080 nikost74/studio-clock:latest
```

Then open `http://localhost:8080`.

### Tags

- `v6`, `v7`, ... - immutable release tags, pin these.
- `latest` - most recent build from `main`.

Rebuilding can also be triggered by hand on the repository's Actions tab
(`workflow_dispatch`).

### Build and push from your own machine

```bash
docker buildx build --platform linux/amd64,linux/arm64 \
  -t nikost74/studio-clock:v6 -t nikost74/studio-clock:latest --push .
```

The GitHub Actions workflow uses two repository secrets:
`DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (a Docker Hub access token with
Read & Write permission).

## Configuration

Frontend files: `index.html` (markup only), `styles.css` (all CSS, no
inline styles) and `clock.js` (all JavaScript, loaded with `defer`, no inline
script). The CSP is therefore plain `default-src 'self'`. Rebuild the image
after editing any of them.

- **Frame rate:** `FPS` in `clock.js` (default 25, PAL 625/50; set 50 for
  50p) sets the frame interval. 25 fps = 40 ms/frame, 50 fields/s interlaced.
- **Reload interval:** `RELOAD_INTERVAL` in `clock.js` (default 600000 ms = 10
  minutes).
- **Logo:** replace `logo.png`. The SVG places it at `x=150 y=90` with
  `width=100 height=50`; the logo is drawn as-is.
- **Colors:** the LED red is `#f00` in `styles.css` (`fill`, `stroke`).

## Deploying on Aurora (Knative)

The image is built for Aurora's restricted pod security: no root, no
privileged ports, no capabilities, no writes outside `/tmp`.

```yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: studioclock
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/min-scale: "1"
    spec:
      containers:
        - image: docker.io/nikost74/studio-clock:v6
          ports:
            - containerPort: 8080
          securityContext:
            runAsNonRoot: true
            runAsUser: 101
            runAsGroup: 101
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          volumeMounts:
            - name: tmp
              mountPath: /tmp
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
          resources:
            requests:
              cpu: 100m
              memory: 64Mi
      volumes:
        - name: tmp
          emptyDir: {}
```

`/healthz` returns `200 ok` without logging. `X-Frame-Options` is not sent on
purpose so the clock can be embedded in an iframe; a reverse proxy or ingress
can add it back if a deployment does not want that.

Cross-origin use is allowed explicitly: responses carry
`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, HEAD,
OPTIONS` and `Cross-Origin-Resource-Policy: cross-origin`, and `OPTIONS`
preflights get `204` instead of nginx's default `405`. That covers the three
cases that matter: an iframe on another portal, a dashboard polling `/healthz`
with `fetch()`, and another page loading `dotrice.regular.otf` (fonts are
CORS-checked). Nothing served is authenticated or stateful, so `*` is safe; a
deployment that wants an origin allowlist should set it at the edge and add
`Vary: Origin`.

## License

- **Code:** BSD 2-Clause, see `LICENSE`.
- **Font:** Dotrice by Paul Flo Williams, SIL Open Font License 1.1, see
  `OFL.txt`. `dotrice.regular.otf` is the unmodified font file.
