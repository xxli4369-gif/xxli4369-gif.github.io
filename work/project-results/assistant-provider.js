const root = document.getElementById("studio-workbench");

async function askDeepSeek(payload) {
  const response = await fetch("/api/assistant/chat",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(64_000),
  });
  if (!response.ok) throw new Error("DeepSeek unavailable");
  return response.json();
}

try {
  const response = await fetch("/api/assistant/status",{signal:AbortSignal.timeout(3000)});
  if (root && response.ok && (await response.json()).enabled) {
    root.dispatchEvent(new CustomEvent("workbench-assistant-provider",{detail:askDeepSeek}));
  }
} catch {
  // The workbench still has its local assistant.
}
