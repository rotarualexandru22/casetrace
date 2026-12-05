// Starts the API and the web app together; stopping either one stops both.
import { spawn, spawnSync } from "node:child_process";

const npm = process.env.npm_execpath;
if (!npm) throw new Error("Start this with `npm run dev`.");

const windows = process.platform === "win32";

// Each server runs through its workspace's own dev script.
const servers = ["@casetrace/api", "@casetrace/web"].map((workspace) =>
  spawn(process.execPath, [npm, "run", "dev", "-w", workspace], {
    stdio: ["ignore", "inherit", "inherit"],
    // Outside Windows each server leads a process group, so the whole group can be signalled.
    detached: !windows,
  }),
);

let stopping = false;

// Ends both servers and every process they started.
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const { pid, exitCode } of servers) {
    if (!pid || exitCode !== null) continue;
    if (windows) spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore" });
    else process.kill(-pid, "SIGTERM");
  }
}

for (const server of servers) server.on("exit", (code) => stop(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
