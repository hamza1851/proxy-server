# Caddy + DNS-challenge plugin, so certificates can be issued without ports 80/443 (DNS-01).
# To use another DNS host replace "cloudflare" (see https://github.com/caddy-dns) and the `dns` line in Caddyfile.
FROM caddy:2-builder AS build
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
