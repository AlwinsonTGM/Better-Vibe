@echo off
rem Windows shim for the scripted fake `vibe-acp` (e2e only).
rem
rem `child_process.spawn` cannot start the extensionless shebang script beside this
rem file, so the suite routes through this shim: cmd.exe runs it, and it runs the SAME
rem script with the same argv. `AcpClient` spawns the shim via `cmd.exe /d /s /c`
rem (`src/main/acp/spawn-command.ts`), which is also how an npm-installed `vibe-acp.cmd`
rem is started in production. On POSIX (CI) the extensionless script is used directly.
node "%~dp0vibe-acp" %*
