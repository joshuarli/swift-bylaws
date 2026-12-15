Prefix: BYL
Next: 3

# TODO

### BYL-1 · P3 · SwiftPM 6.4 and later can orphan build tools on cancellation

- **Area:** SwiftPM cancellation
- **Where:** Tests/ProcessTests/SwiftPMCancellationProcessTests.swift
- **Problem:** On macOS 27.2 with Swift 6.4.2, SwiftPM exits on SIGINT without forwarding it to a build tool in its own process group. The tool becomes an orphan. The cancellation test retains its assertion as a known issue on Swift 6.4 and later.
- **Recommendation:** Remove the known issue when SwiftPM forwards SIGINT to the tool; the test then reports an unexpected pass and identifies when the workaround is no longer needed.
- **Fix with:** none
- **Effort:** S

To reproduce independently of Bylaws, use the mock package defined in
`SwiftPMCancellationProcessTests.project()`, open its `events` FIFO for reading,
and run `swift build --disable-sandbox --target App` in the package directory.
After HoldTool reports its PID and process group to the FIFO, send SIGINT to the
`swift build` PID. On the affected toolchain, the build exits from SIGINT, the
FIFO never receives `interrupted`, and `ps -o pid,ppid,pgid -p <tool-pid>` shows
parent PID 1. Send SIGKILL to the negative tool process group to clean up.

### BYL-2 · P3 · Terminal version output omits the owned maintainer footer

- **Area:** Owned-tool CLI
- **Where:** `Sources/bylaws-cli/Commands/BylawsCommand.swift`; `Tests/CLITests/Commands/CLIHelpTests.swift`; `5bc35aeeb7db`; https://github.com/joshuarli/usr/blob/d90ae42ca55055ff4a665b861168ac77ee87feb9/dotfiles/base/.agents/standards/design-cli.md#owned-tools
- **Problem:** The provenance-verified macOS installation returned success for `bylaws --version` with stdout on a pseudoterminal. Its version response lacked the exact owned maintainer line. The redirected response also had no footer. Terminal version output is a support discovery path.
- **Recommendation:** Implement both `--version` and the `version` subcommand. Show the same maintainer footer once in both terminal responses. Preserve the existing redirected and structured version formats. Keep `-v` as an alias only where it already means version, and preserve verbose or other meanings elsewhere. Test both required forms on a PTY and under capture.
- **Fix with:** none
- **Effort:** S
