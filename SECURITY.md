# Security policy

## Supported versions

Security fixes go into the newest release. Please update before reporting, and check whether the problem is still there.

| Version | Supported |
| --- | --- |
| 0.1.x (latest release) | Yes |
| Anything older | No |

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Use GitHub's private reporting instead: on the repository's **Security** tab, choose **Report a vulnerability**. Include what you found, the steps to reproduce it, the version and platform, and what an attacker could do with it.

You can expect an acknowledgement within a week. We will keep you informed while it is fixed and credit you in the release notes, unless you would rather not be named.

## What counts

FormAvatar runs on your own computer, so what matters most are the ways something outside it could get in:

- **The engine** binds to 127.0.0.1 (port 8420 from source) and asks every request that changes something for the window's key. Anything that makes it reachable from another computer, or lets a web page you visit call it, is a vulnerability.
- **Agents**: the MCP server (`./formavatar mcp`) and the command line (`./formavatar cli`) doing anything a command's description and its read-only mark do not allow.
- **The agent dock**: its terminal and agent tabs. A tab's key reaching anything but the MCP server, a key outliving its tab, or the window's own key reaching a program's environment or command line.
- **Files**: reading the engine's saved notes in a way that crashes the engine, exhausts memory or writes outside its data folder.

Bugs that need someone to already control your computer, or to run a modified build, are ordinary bugs: please open an issue for those.

## What FormAvatar sends over the network

Nothing. FormAvatar has no account, no telemetry and no update check. When an agent program in the dock is missing, the dock shows the line that installs it; FormAvatar never runs that line. A program you start in a tab talks to its own service as it does anywhere. The one exception is the Assistant: once you turn it on in Preferences, Providers, it sends what you ask it and the names of FormAvatar's menu commands to the language model provider you chose there, with that provider's key, and to no other address. Keys are kept in the system's keychain; only where none answers are they kept encrypted in the data folder, with the key that opens them in the system's config folder (on Android, wrapped by the Android Keystore), readable only by you, and are never sent over plain http except to this computer. Any other request from FormAvatar itself to an address but 127.0.0.1, or a key reaching any address but its own provider's, is a vulnerability.
