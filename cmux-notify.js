/**
 * Minimal cmux notification plugin for OpenCode.
 *
 * - Single file
 * - No npm dependencies
 * - Uses cmux's native notification command
 * - Notifies for parent-session completion/errors, permissions, and questions
 */

const DEDUPE_WINDOW_MS = 2_000
const CMUX_TIMEOUT_MS = 1_500

export default async function CmuxNotifyPlugin({ client }) {
  const cmuxCommand = Bun.which("cmux")
  const isRunningInCmux = Boolean(
    process.env.CMUX_WORKSPACE_ID || process.env.CMUX_SURFACE_ID,
  )
  const recentNotifications = new Map()

  function shouldNotify(key) {
    const now = Date.now()

    for (const [existingKey, timestamp] of recentNotifications) {
      if (now - timestamp >= DEDUPE_WINDOW_MS) {
        recentNotifications.delete(existingKey)
      }
    }

    const lastSentAt = recentNotifications.get(key)
    if (lastSentAt !== undefined && now - lastSentAt < DEDUPE_WINDOW_MS) {
      return false
    }

    recentNotifications.set(key, now)
    return true
  }

  async function sendNotification({ title, subtitle, body }) {
    if (!isRunningInCmux || !cmuxCommand) return

    const command = [cmuxCommand, "notify", "--title", title]
    if (subtitle) {
      command.push("--subtitle", subtitle)
    }
    command.push("--body", body)

    let processHandle
    let timeoutHandle

    try {
      processHandle = Bun.spawn(command, {
        stdout: "ignore",
        stderr: "ignore",
      })

      const timeout = new Promise((resolve) => {
        timeoutHandle = setTimeout(() => resolve("timeout"), CMUX_TIMEOUT_MS)
      })
      const result = await Promise.race([processHandle.exited, timeout])

      if (result === "timeout") {
        processHandle.kill()
      }
    } catch {
      // Notifications must never interrupt the OpenCode session.
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle)
    }
  }

  async function getSession(sessionID) {
    if (!sessionID) return null

    try {
      const response = await client.session.get({
        path: { id: sessionID },
      })
      return response.data ?? null
    } catch {
      return null
    }
  }

  async function notifySessionReady(sessionID) {
    if (!sessionID || !shouldNotify(`ready:${sessionID}`)) return

    const session = await getSession(sessionID)
    if (session?.parentID) return

    const sessionTitle =
      typeof session?.title === "string" && session.title.trim()
        ? session.title.trim().slice(0, 60)
        : "OpenCode task"

    await sendNotification({
      title: "Ready for review",
      subtitle: sessionTitle,
      body: "OpenCode task is ready for review",
    })
  }

  async function notifySessionError(sessionID, error) {
    if (!sessionID || !shouldNotify(`error:${sessionID}`)) return

    const session = await getSession(sessionID)
    if (session?.parentID) return

    const message =
      typeof error === "string" && error.trim()
        ? error.trim().slice(0, 120)
        : "OpenCode session encountered an error"

    await sendNotification({
      title: "OpenCode error",
      body: message,
    })
  }

  async function notifyPermission(properties) {
    const requestID = properties?.id ?? properties?.sessionID ?? "unknown"
    if (!shouldNotify(`permission:${requestID}`)) return

    await sendNotification({
      title: "Waiting for you",
      body: "OpenCode needs permission to continue",
    })
  }

  async function notifyQuestion(sessionID, requestID) {
    const key = requestID ?? sessionID ?? "unknown"
    if (!shouldNotify(`question:${key}`)) return

    await sendNotification({
      title: "Question for you",
      body: "OpenCode needs your input",
    })
  }

  return {
    "tool.execute.before": async (input) => {
      if (input.tool === "question") {
        await notifyQuestion(input.sessionID, input.callID)
      }
    },

    event: async ({ event }) => {
      const properties = event?.properties ?? {}

      switch (event?.type) {
        case "session.idle":
          await notifySessionReady(properties.sessionID)
          break

        case "session.error":
          await notifySessionError(properties.sessionID, properties.error)
          break

        case "permission.asked":
        case "permission.updated":
          await notifyPermission(properties)
          break

        case "question.asked":
          await notifyQuestion(
            properties.sessionID,
            properties.id ?? properties.tool?.callID,
          )
          break
      }
    },
  }
}
