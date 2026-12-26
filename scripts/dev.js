
const { spawn, spawnSync } = require("child_process");
const path = require("path");

const projectRoot = path.join(__dirname, "..");
const infrastructure = spawnSync("npm", ["run", "infra:up"], {
  cwd: projectRoot,
  stdio: "inherit",
});

if (infrastructure.error) throw infrastructure.error;
if (infrastructure.status !== 0) {
  process.exit(infrastructure.status || 1);
}

const services = [
  "api-gateway",
  "user-service",
  "driver-service",
  "ride-service",
  "notification-service",
];

const processes = [];

services.forEach((service) => {
  const serverPath = path.join(
    __dirname,
    "..",
    "services",
    service,
    "src",
    "server.js"
  );

  console.log(`Starting ${service}...`);

  const child = spawn("node", [serverPath], {
    cwd: projectRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      SERVICE_NAME: service,
    },
  });

  processes.push(child);

  child.on("error", (error) => {
    console.error(`${service} failed:`, error.message);
  });

  child.on("exit", (code) => {
    console.log(`${service} exited with code ${code}`);
  });
});

const webApps = ["@uber-clone/rider-web", "@uber-clone/driver-web"];
webApps.forEach((workspace) => {
  console.log(`Starting ${workspace}...`);
  const child = spawn("npm", ["run", "dev", "--workspace", workspace], {
    cwd: projectRoot,
    stdio: "inherit",
    env: process.env,
  });
  processes.push(child);
  child.on("error", (error) => {
    console.error(`${workspace} failed:`, error.message);
  });
});

// Stop all services when Ctrl+C is pressed
function shutdown() {
  console.log("\nStopping all services...");

  processes.forEach((child) => {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
