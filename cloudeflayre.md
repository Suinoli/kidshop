Ran terminal command:  for h in fancyfawn.in [www.fancyfawn.in](http://www.fancyfawn.in) app.fancyfawn.in; do echo "=== $h ==="; dig +short "$h" A; dig +short "$h" AAAA; dig +short "$h" CNAME; done; echo '=== NS ==='; dig +short fancyfawn.in NS; echo '=== CAA ==='; dig +short fancyfawn.in CAA

Ran terminal command:  curl -sSI --max-time 20 https://fancyfawn.in | head -30; echo '---- app ----'; curl -sSI --max-time 20 https://app.fancyfawn.in | head -30

Ran terminal command:  cd /Users/devnegi/Documents/www/shopkid && cat vercel.json && cat render.yaml && grep -R "fancyfawn\|railway\|CNAME\|godaddy\|domain" -n README.md DEPLOYMENT.md docs 2>/dev/null | head -80



Fetched https://docs.railway.com/networking/domains/working-with-domains

Ran terminal command:  curl -sSI --max-time 20 https://www.fancyfawn.in | head -25; echo '--- railway target www ---'; curl -sSI --max-time 20 https://and522wq.up.railway.app | head -20; echo '--- railway target app ---'; curl -sSI --max-time 20 https://x9wmbe6f.up.railway.app | head -20

Ran terminal command:  python3 - <<'PY'
import socket
for h in ['fancyfawn.in','[www.fancyfawn.in&#39;,&#39;app.fancyfawn.in&#39;,&#39;216.198.79.1&#39;,&#39;and522wq.up.railway.app&#39;]](http://www.fancyfawn.in','app.fancyfawn.in','216.198.79.1','and522wq.up.railway.app']):
    try: print(h, socket.gethostbyname_ex(h))
    except Exception as e: print(h, e)
PY

Ran terminal command:  for h in fancyfawn.in [www.fancyfawn.in](http://www.fancyfawn.in) app.fancyfawn.in _railway-verify.fancyfawn.in _railway-verify.[www.fancyfawn.in](http://www.fancyfawn.in) _railway-verify.app.fancyfawn.in _railway.fancyfawn.in; do echo "=== TXT $h ==="; dig +short "$h" TXT; done; echo '=== SOA ==='; dig +short fancyfawn.in SOA; echo '=== CNAME chain ==='; dig [www.fancyfawn.in](http://www.fancyfawn.in) CNAME +noall +answer; dig app.fancyfawn.in CNAME +noall +answer

Ran terminal command:  echo '--- www cert ---'; echo | openssl s_client -connect [www.fancyfawn.in:443](http://www.fancyfawn.in:443) -servername [www.fancyfawn.in](http://www.fancyfawn.in) 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName 2>/dev/null; echo '--- apex cert ---'; echo | openssl s_client -connect fancyfawn.in:443 -servername fancyfawn.in 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName 2>/dev/null; echo '--- app cert ---'; echo | openssl s_client -connect app.fancyfawn.in:443 -servername app.fancyfawn.in 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName 2>/dev/null

Ran terminal command:  curl -sS --max-time 20 -o /dev/null -w 'apex: %{http_code} %{remote_ip} %{ssl_verify_result}\n' https://fancyfawn.in; curl -skS --max-time 20 -o /dev/null -w 'www-insecure: %{http_code} %{remote_ip}\n' https://www.fancyfawn.in; curl -sS --max-time 20 -o /dev/null -w 'app: %{http_code} %{remote_ip}\n' https://app.fancyfawn.in

Ran terminal command:  echo | openssl s_client -connect [www.fancyfawn.in:443](http://www.fancyfawn.in:443) -servername [www.fancyfawn.in](http://www.fancyfawn.in) 2>&1 | head -40

The issue is DNS routing, not GoDaddy itself.

I checked your live DNS and found:

| Hostname | Current DNS | Result |
|---|---|---|
| `fancyfawn.in` | `A 216.198.79.1` | Still pointing to **Vercel**, not Railway |
| `www.fancyfawn.in` | `CNAME and522wq.up.railway.app` | Points to Railway, but SSL certificate is `*.up.railway.app` — invalid for `www.fancyfawn.in` |
| `app.fancyfawn.in` | `CNAME x9wmbe6f.up.railway.app` | Already on Railway and working |

### Why the storefront is not migrating

1. **The root domain `fancyfawn.in` still has an old Vercel A record.**
   - GoDaddy does not support root CNAME flattening / ALIAS at the apex.
   - Railway requires a CNAME-style setup for root domains.
   - So `fancyfawn.in` cannot point directly to Railway while DNS stays on GoDaddy with a normal A record.

2. **`www.fancyfawn.in` has the CNAME but no Railway verification TXT record.**
   - Railway has a verification TXT for `fancyfawn.in` and `app.fancyfawn.in`.
   - The `_railway-verify.www.fancyfawn.in` TXT record is missing.
   - Because of that, Railway has not issued a certificate for `www.fancyfawn.in`.

### Recommended fix: move DNS to Cloudflare

Cloudflare supports root CNAME flattening, which Railway requires.

1. Add `fancyfawn.in` to Cloudflare.
2. Copy all existing records, especially:
   - Zoho mail records: `MX`, SPF TXT, Zoho verification TXT
   - `app` CNAME and its `_railway-verify.app` TXT
3. In Railway storefront service, add custom domains:
   - `fancyfawn.in`
   - `www.fancyfawn.in`
4. In Cloudflare create:
   - `@` CNAME → `and522wq.up.railway.app`
   - `www` CNAME → `and522wq.up.railway.app`
   - Both Railway verification TXT records
5. Change nameservers in GoDaddy to Cloudflare’s nameservers.
6. Remove/ignore the old Vercel A record `216.198.79.1`.

### If you want to stay on GoDaddy

You can only work around the root-domain limitation by forwarding:

1. In Railway, add `www.fancyfawn.in` as a custom domain and add its verification TXT record in GoDaddy.
2. In GoDaddy, set `@` forwarding to `https://www.fancyfawn.in`.
3. Delete the old `A 216.198.79.1` Vercel record.

That makes `fancyfawn.in` redirect to `www.fancyfawn.in`, which then serves Railway. Cloudflare is the cleaner long-term solution.

Also check Railway’s custom-domain limit: Trial plans allow only one custom domain, so if you are on Trial you may need at least the Hobby plan to have both root and `www`.
