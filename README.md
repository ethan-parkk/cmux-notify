# cmux-notify

A minimal, dependency-free [OpenCode](https://opencode.ai) plugin that sends
native [cmux](https://github.com/manaflow-ai/cmux) notifications.

## Notifications

- Parent session completed and is ready for review
- Parent session encountered an error
- OpenCode is waiting for permission
- OpenCode is waiting for an answer

Duplicate notifications are suppressed for a short window. Notification
failures never interrupt the OpenCode session.

## Requirements

- OpenCode
- cmux
- Bun, provided by the OpenCode plugin runtime

The plugin only sends notifications while OpenCode is running inside cmux.

## Install

Copy the plugin into OpenCode's local plugin directory:

```sh
mkdir -p ~/.config/opencode/plugins
cp cmux-notify.js ~/.config/opencode/plugins/cmux-notify.js
```

Restart OpenCode after installing the plugin.

## Uninstall

Remove the copied plugin file:

```sh
rm ~/.config/opencode/plugins/cmux-notify.js
```
