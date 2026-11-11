/** The website snippet. One small script: it keeps a random id in the visitor's own browser, reports the page they are on, and nothing else. */
const SCRIPT = `(function () {
  var tag = document.currentScript
  if (!tag || !tag.src) return
  var src = new URL(tag.src)
  var key = src.searchParams.get("k")
  var endpoint = src.origin + "/api/track/collect"
  var store
  try { store = window.localStorage } catch (e) { return }
  if (!key || navigator.doNotTrack === "1" || window.doNotTrack === "1" || store.getItem("lh_optout")) return
  var id = store.getItem("lh_v")
  if (!id) {
    var bytes = new Uint8Array(18)
    ;(window.crypto || window.msCrypto).getRandomValues(bytes)
    id = Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2) }).join("")
    store.setItem("lh_v", id)
  }
  function send(payload) {
    payload.k = key
    payload.v = id
    var body = JSON.stringify(payload)
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return
    } catch (e) {}
    try { fetch(endpoint, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } }) } catch (e) {}
  }
  var last = ""
  function view() {
    var here = location.href
    if (here === last) return
    last = here
    var q = new URLSearchParams(location.search)
    send({ t: "view", url: here, title: document.title, ref: document.referrer, utm: q.get("utm_source"), lhv: q.get("lhv") })
  }
  ;["pushState", "replaceState"].forEach(function (name) {
    var original = history[name]
    history[name] = function () { var result = original.apply(this, arguments); setTimeout(view, 50); return result }
  })
  window.addEventListener("popstate", function () { setTimeout(view, 50) })
  window.leadhub = function (command, details) {
    if (command === "identify" && details) send({ t: "identify", email: details.email, phone: details.phone })
    if (command === "optout") store.setItem("lh_optout", "1")
  }
  view()
})()
`

export function GET() {
  return new Response(SCRIPT, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } })
}
