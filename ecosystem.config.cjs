// PM2 process file for one Ticketing server (docs/deploy.md).
// It holds no secret: each app reads its own .env file (apps/api/.env, apps/web/.env).
// TICKETING_ENV (staging or production) goes into the app names, so both can run on one host.
// `deploy.sh` sets TICKETING_ENV from the branch.
const path = require("node:path");

const ENVIRONMENTS = ["staging", "production"];
const environment = process.env.TICKETING_ENV;

if (!ENVIRONMENTS.includes(environment)) {
    throw new Error(`TICKETING_ENV must be one of ${ENVIRONMENTS.join(", ")}; got "${environment ?? ""}"`);
}

// `interpreter: "none"` makes PM2 start the `script` as a binary, so `bun` runs the file itself.
const bun = (name, cwd, args) => ({
    name: `ticketing-${name}-${environment}`,
    cwd: path.join(__dirname, cwd),
    script: "bun",
    args,
    interpreter: "none",
    autorestart: true,
    max_restarts: 10,
    min_uptime: "10s",
    kill_timeout: 10000,
    time: true,
});

module.exports = {
    apps: [
        bun("api", "apps/api", "src/server.ts"),
        bun("worker", "apps/api", "src/worker.ts"),
        // `vite build` writes the server to .output/server/index.mjs (Nitro node-server preset).
        bun("web", "apps/web", ".output/server/index.mjs"),
    ],
};
