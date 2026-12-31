// The only code that runs for a visitor of a site on Cloudflare, and only for its sound and film files: a browser that
// asks for a piece of one gets that piece (206). Cloudflare's own file serving answers with the whole file, which an
// iPhone may refuse to play and no browser can jump about in. Everything else is served as a file, without this.
export default {
  async fetch(request, env) {
    const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
    const whole = new Headers(request.headers);
    whole.delete("Range");
    const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: whole }));
    const headers = new Headers(file.headers);
    if (file.ok) headers.set("Accept-Ranges", "bytes");
    const other = request.headers.get("If-Range");
    if (request.method !== "GET" || file.status !== 200 || !asked || (!asked[1] && !asked[2]) || (other && other !== file.headers.get("ETag"))) return new Response(file.body, { status: file.status, headers });
    const bytes = await file.arrayBuffer(), size = bytes.byteLength;
    const from = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
    const to = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
    headers.delete("Content-Length");
    if (from > to || from >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    headers.set("Content-Range", `bytes ${from}-${to}/${size}`);
    return new Response(bytes.slice(from, to + 1), { status: 206, headers });
  },
};
