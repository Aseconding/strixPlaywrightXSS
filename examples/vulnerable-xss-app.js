import http from "node:http";
import { URL } from "node:url";

const host = process.env.HOST || "127.0.0.1";
const port = Number.parseInt(process.env.PORT || "3007", 10);

function renderPage(currentUrl) {
  const url = new URL(currentUrl, `http://${host}:${port}`);
  const q = url.searchParams.get("q") || "";
  const note = url.searchParams.get("note") || "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Vulnerable XSS Demo</title>
  </head>
  <body>
    <h1>Vulnerable XSS Demo</h1>
    <p>This page intentionally contains reflected and DOM XSS sinks.</p>

    <form method="get" action="/">
      <label>
        Search
        <input type="text" name="q" value="${q}" />
      </label>
      <label>
        Note
        <textarea name="note">${note}</textarea>
      </label>
      <button type="submit">Submit</button>
    </form>

    <h2>Reflected Query</h2>
    <div id="query-result"></div>

    <h2>Reflected Note</h2>
    <div id="note-result"></div>

    <h2>Hash Sink</h2>
    <div id="hash-result"></div>

    <script>
      const query = new URLSearchParams(location.search).get("q") || "";
      const noteValue = new URLSearchParams(location.search).get("note") || "";
      document.getElementById("query-result").innerHTML = query;
      document.getElementById("note-result").innerHTML = noteValue;
      document.getElementById("hash-result").innerHTML = decodeURIComponent(location.hash.slice(1));
    </script>
  </body>
</html>`;
}

const server = http.createServer((request, response) => {
  const currentUrl = request.url || "/";
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(renderPage(currentUrl));
});

server.listen(port, host, () => {
  console.log(`Demo app listening at http://${host}:${port}`);
});
