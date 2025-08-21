// server.js — Node.js HTTP server with no Express

const http = require("http");
const { URL } = require("url");

const PORT = 4000;

// In-memory data store (resets each time you restart the server)
let icecreams = [];
let nextId = 1;

// Helpers
function sendJSON(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
  });
  res.end(body);
}

function notFound(res, msg = "Not found") {
  sendJSON(res, 404, { error: msg });
}

function getRequestBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      // basic guard to avoid huge bodies
      if (data.length > 1e6) {
        req.connection.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        const json = JSON.parse(data);
        resolve(json);
      } catch (err) {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function validateIcecreamFields(obj, { requireAll = true } = {}) {
  const errors = [];

  // id is server-managed; ignore if present on create
  if (requireAll) {
    if (typeof obj.flavor !== "string" || obj.flavor.trim() === "") {
      errors.push("flavor must be a non-empty string");
    }
    if (typeof obj.size !== "string" || obj.size.trim() === "") {
      errors.push("size must be a non-empty string");
    }
    if (typeof obj.price !== "number" || Number.isNaN(obj.price)) {
      errors.push("price must be a number");
    }
  } else {
    if ("flavor" in obj && (typeof obj.flavor !== "string" || obj.flavor.trim() === "")) {
      errors.push("flavor must be a non-empty string");
    }
    if ("size" in obj && (typeof obj.size !== "string" || obj.size.trim() === "")) {
      errors.push("size must be a non-empty string");
    }
    if ("price" in obj && (typeof obj.price !== "number" || Number.isNaN(obj.price))) {
      errors.push("price must be a number");
    }
  }

  return errors;
}

// Router
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  const method = req.method.toUpperCase();

  // Basic health check
  if (path === "/health" && method === "GET") {
    return sendJSON(res, 200, { status: "ok" });
  }

  // /icecreams (collection)
  if (path === "/icecreams") {
    if (method === "GET") {
      return sendJSON(res, 200, icecreams);
    }

    if (method === "POST") {
      try {
        const body = await getRequestBody(req);
        const errors = validateIcecreamFields(body, { requireAll: true });
        if (errors.length) {
          return sendJSON(res, 400, { errors });
        }

        const item = {
          id: nextId++,                  // <-- id is generated here
          flavor: body.flavor,           // <-- put flavor here
          size: body.size,               // <-- put size here
          price: body.price,             // <-- put price here
        };

        icecreams.push(item);
        return sendJSON(res, 201, item);
      } catch (err) {
        return sendJSON(res, 400, { error: err.message });
      }
    }
  }

  // /icecreams/:id (single resource)
  const match = path.match(/^\/icecreams\/(\d+)$/);
  if (match) {
    const id = parseInt(match[1], 10);
    const index = icecreams.findIndex((i) => i.id === id);

    if (method === "GET") {
      if (index === -1) return notFound(res, "Icecream not found");
      return sendJSON(res, 200, icecreams[index]);
    }

    if (method === "PUT") {
      // Full replace (must provide all fields: flavor, size, price)
      try {
        const body = await getRequestBody(req);
        const errors = validateIcecreamFields(body, { requireAll: true });
        if (errors.length) {
          return sendJSON(res, 400, { errors });
        }
        if (index === -1) return notFound(res, "Icecream not found");

        icecreams[index] = {
          id, // keep id from URL
          flavor: body.flavor,
          size: body.size,
          price: body.price,
        };
        return sendJSON(res, 200, icecreams[index]);
      } catch (err) {
        return sendJSON(res, 400, { error: err.message });
      }
    }

    if (method === "PATCH") {
      // Partial update (any subset of flavor, size, price)
      try {
        const body = await getRequestBody(req);
        const errors = validateIcecreamFields(body, { requireAll: false });
        if (errors.length) {
          return sendJSON(res, 400, { errors });
        }
        if (index === -1) return notFound(res, "Icecream not found");

        const existing = icecreams[index];
        const updated = {
          ...existing,
          ...("flavor" in body ? { flavor: body.flavor } : {}),
          ...("size" in body ? { size: body.size } : {}),
          ...("price" in body ? { price: body.price } : {}),
        };
        icecreams[index] = updated;
        return sendJSON(res, 200, updated);
      } catch (err) {
        return sendJSON(res, 400, { error: err.message });
      }
    }

    if (method === "DELETE") {
      if (index === -1) return notFound(res, "Icecream not found");
      const removed = icecreams.splice(index, 1)[0];
      return sendJSON(res, 200, removed);
    }
  }

  // Fallback
  notFound(res);
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
