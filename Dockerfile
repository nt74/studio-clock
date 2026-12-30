FROM alpine:3.25

# No nginx modules (njs, xslt, image-filter, geoip) are installed: this app
# only serves five static files, and those modules pull in most of the image
# size and most of the CVE surface.
RUN apk upgrade --no-cache \
    && apk add --no-cache nginx \
    && rm -rf /var/cache/apk/* \
    && mkdir -p /var/lib/nginx/logs \
    && ln -sf /dev/stderr /var/lib/nginx/logs/error.log

COPY nginx.conf /etc/nginx/nginx.conf
COPY default.conf /etc/nginx/http.d/default.conf

# Copy only the site files, never the build context: anything not listed here
# can never end up in the document root.
COPY index.html styles.css clock.js logo.png dotrice.regular.otf /usr/share/nginx/html/
RUN chmod 755 /usr/share/nginx/html \
    && chmod 644 /usr/share/nginx/html/index.html \
    /usr/share/nginx/html/styles.css /usr/share/nginx/html/clock.js \
    /usr/share/nginx/html/logo.png /usr/share/nginx/html/dotrice.regular.otf

# Non-root, port 8080 only, no capabilities required.
USER 101:101
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

STOPSIGNAL SIGQUIT

LABEL org.opencontainers.image.title="Studio Clock" \
      org.opencontainers.image.description="A web-based LED studio clock for broadcasting" \
      org.opencontainers.image.source="https://github.com/nt74/studio-clock" \
      org.opencontainers.image.licenses="BSD-2-Clause"

CMD ["nginx", "-g", "daemon off;"]
